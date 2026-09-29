import { sql } from "drizzle-orm";

type Tx = { execute: (q: ReturnType<typeof sql>) => Promise<unknown> };

function todayCompact(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10).replace(/-/g, "");
}

/**
 * 일자별 원자 채번 (RULE-Q2: Q-/PO-YYYYMMDD-####)
 * - doc_sequences 행 upsert가 같은 트랜잭션에서 증가분 반환 — 동시 트랜잭션은 행 락으로 직렬화
 * - 일자 첫 채번 시 해당일 기존 문서의 최대 일련번호+1로 시드 (기존 데이터와 무충돌)
 */
export async function nextDocNo(tx: Tx, kind: "quote" | "order"): Promise<string> {
  const day = todayCompact();
  const table = kind === "quote" ? "quotes" : "orders";
  const col = kind === "quote" ? "quote_no" : "order_no";
  const prefix = kind === "quote" ? "Q" : "PO";
  const key = `${kind}:${day}`;
  const likePrefix = `${prefix}-${day}-%`;

  const rows = (await tx.execute(sql`
    insert into doc_sequences (key, value)
    values (
      ${key},
      coalesce((
        select max(substring(${sql.raw(col)} from '-([0-9]{4})$')::int)
        from ${sql.raw(table)}
        where ${sql.raw(col)} like ${likePrefix}
      ), 0) + 1
    )
    on conflict (key) do update set value = doc_sequences.value + 1
    returning value
  `)) as unknown as { value: number }[];

  return `${prefix}-${day}-${String(rows[0].value).padStart(4, "0")}`;
}
