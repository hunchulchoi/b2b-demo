import { sql } from "drizzle-orm";
import type { Db } from "@/db";
import { indexProduct, removeFromIndex } from "@/lib/search";

export interface OutboxEvent {
  aggregateType: "PRODUCT";
  aggregateId: string;
  eventType: "UPSERT" | "DELETE";
  payload: Record<string, unknown>;
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** 엔티티 변경과 같은 트랜잭션에서 호출 — outbox_events에 미발행 이벤트 적재 */
export async function enqueueOutbox(tx: Tx, ev: OutboxEvent) {
  await tx.execute(sql`
    insert into outbox_events (aggregate_type, aggregate_id, event_type, payload)
    values (${ev.aggregateType}, ${ev.aggregateId}::uuid, ${ev.eventType}, ${JSON.stringify(ev.payload)}::jsonb)
  `);
}

interface Row {
  id: number;
  aggregate_type: string;
  aggregate_id: string;
  event_type: string;
  payload: { sku?: string; name?: string; category?: string | null };
}

/** 미발행 이벤트를 검색 인덱스에 반영하고 published_at 마킹. 처리 건수 반환. */
export async function drainOutbox(db: Db, batch = 200): Promise<number> {
  const rows = (await db.execute(sql`
    select id, aggregate_type, aggregate_id, event_type, payload
    from outbox_events
    where published_at is null
    order by id
    for update skip locked
    limit ${batch}
  `)) as unknown as Row[];
  if (rows.length === 0) return 0;

  for (const r of rows) {
    if (r.aggregate_type === "PRODUCT") {
      if (r.event_type === "DELETE") {
        await removeFromIndex(db, r.aggregate_id);
      } else {
        await indexProduct(db, {
          productId: r.aggregate_id,
          sku: r.payload.sku ?? "",
          name: r.payload.name ?? "",
          category: r.payload.category ?? null,
        });
      }
    }
    await db.execute(sql`update outbox_events set published_at = now() where id = ${r.id}`);
  }
  return rows.length;
}
