import { and, eq, sql, not } from "drizzle-orm";
import type { Db } from "@/db";
import { accounts, orders, payments } from "@/db/schema";

export class CreditError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CreditError";
  }
}

/** 관리자 여신 정책 설정 — creditLimit NULL이면 후불 미사용 */
export async function setCreditPolicy(
  db: Db,
  accountId: string,
  opts: { creditLimit: number | null; creditTermDays: number | null },
) {
  const [r] = await db
    .update(accounts)
    .set({
      creditLimit: opts.creditLimit,
      creditTermDays: opts.creditTermDays,
      updatedAt: new Date(),
    })
    .where(eq(accounts.id, accountId))
    .returning();
  if (!r) throw new CreditError("거래처를 찾을 수 없습니다");
  return r;
}

export interface CreditStatus {
  creditLimit: number | null;
  creditTermDays: number | null;
  outstanding: number; // 미결제 후불 잔액
  available: number | null;
}

/**
 * 여신 현황 — 미수금 = NET_TERMS 주문 중 결제 미완료 건의 grandTotal 합계
 * (취소/환불 주문 제외)
 */
export async function accountCreditStatus(db: Db, accountId: string): Promise<CreditStatus> {
  const acc = await db.query.accounts.findFirst({ where: eq(accounts.id, accountId) });
  if (!acc) throw new CreditError("거래처를 찾을 수 없습니다");

  const [{ sum }] = await db
    .select({ sum: sql<number>`coalesce(sum(${orders.grandTotal}),0)::int` })
    .from(orders)
    .innerJoin(payments, eq(payments.orderId, orders.id))
    .where(
      and(
        eq(orders.accountId, accountId),
        eq(orders.paymentMethod, "NET_TERMS"),
        not(eq(orders.status, "CANCELLED")),
        not(eq(orders.status, "REFUNDED")),
        not(eq(payments.status, "PAID")),
        not(eq(payments.status, "CANCELLED")),
        not(eq(payments.status, "REFUNDED")),
      ),
    );

  const outstanding = sum ?? 0;
  return {
    creditLimit: acc.creditLimit,
    creditTermDays: acc.creditTermDays,
    outstanding,
    available: acc.creditLimit != null ? acc.creditLimit - outstanding : null,
  };
}

/** NET_TERMS 주문 가능 여부 — 여신 정책 존재 + 잔여 한도 확인. 한도 부족 시 throw */
export async function assertCreditAvailable(
  db: Db,
  accountId: string,
  orderTotal: number,
): Promise<{ termDays: number }> {
  // 트랜잭션 안에서는 계정 행 락으로 동시 NET_TERMS 주문의 한도 초과를 막는다
  await db.execute(sql`select id from accounts where id = ${accountId} for update`);
  const st = await accountCreditStatus(db, accountId);
  if (st.creditLimit == null)
    throw new CreditError("후불(월마감) 정책이 설정되지 않은 거래처입니다");
  if (st.available! < orderTotal)
    throw new CreditError(
      `여신 한도 부족 — 잔여 ${st.available!.toLocaleString("ko-KR")}원`,
    );
  return { termDays: st.creditTermDays ?? 30 };
}
