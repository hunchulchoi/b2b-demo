import { and, eq, gte, lt, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { orders, accounts, payments } from "@/db/schema";

const REVENUE_STATUSES = ["PAID", "PREPARING", "SHIPPED", "DELIVERED"] as const;
const ALIVE_STATUSES = [
  "CREATED",
  "PAYMENT_PENDING",
  "PAID",
  "PREPARING",
  "SHIPPED",
  "DELIVERED",
] as const;

interface Range {
  from?: Date;
  to?: Date;
  accountId?: string;
}

function rangeConds({ from, to, accountId }: Range) {
  const conds = [];
  if (from) conds.push(gte(orders.createdAt, from));
  if (to) conds.push(lt(orders.createdAt, to));
  if (accountId) conds.push(eq(orders.accountId, accountId));
  return conds;
}

/** 기간 매출 요약 — 매출은 결제완료 상태(PAID 이후)만 집계, 주문수는 취소/환불 제외 전체 */
export async function salesSummary(db: Db, range: Range) {
  const conds = rangeConds(range);
  const [rev] = await db
    .select({
      revenue: sql<number>`coalesce(sum(${orders.grandTotal}),0)::int`,
      orderCount: sql<number>`count(*)::int`,
    })
    .from(orders)
    .where(and(...conds, inArray(orders.status, [...REVENUE_STATUSES])));

  const [all] = await db
    .select({ orderCount: sql<number>`count(*)::int` })
    .from(orders)
    .where(and(...conds, inArray(orders.status, [...ALIVE_STATUSES])));

  return {
    revenue: rev.revenue,
    paidOrderCount: rev.orderCount,
    orderCount: all.orderCount,
  };
}

export interface AccountSalesRow {
  accountId: string;
  accountName: string;
  orderCount: number;
  revenue: number; // 결제 완료 매출
  receivable: number; // 미수금 (미결제·미취소 주문)
  lastOrderAt: string | null;
}

/** 거래처별 발주/미수금 대시보드 */
export async function accountSales(db: Db, range: Range): Promise<AccountSalesRow[]> {
  const conds = rangeConds(range);
  const rows = await db
    .select({
      accountId: accounts.id,
      accountName: accounts.name,
      orderCount: sql<number>`count(distinct ${orders.id}) filter (where ${orders.status} in ('CREATED','PAYMENT_PENDING','PAID','PREPARING','SHIPPED','DELIVERED'))::int`,
      revenue: sql<number>`coalesce(sum(${orders.grandTotal}) filter (where ${orders.status} in ('PAID','PREPARING','SHIPPED','DELIVERED')),0)::int`,
      receivable: sql<number>`coalesce(sum(${orders.grandTotal}) filter (where ${orders.status} in ('CREATED','PAYMENT_PENDING','PAID','PREPARING','SHIPPED','DELIVERED') and (${payments.status} is null or ${payments.status} not in ('PAID'))),0)::int`,
      lastOrderAt: sql<string>`max(${orders.createdAt})::text`,
    })
    .from(accounts)
    .innerJoin(orders, eq(orders.accountId, accounts.id))
    .leftJoin(payments, eq(payments.orderId, orders.id))
    .where(and(...conds))
    .groupBy(accounts.id, accounts.name)
    .orderBy(sql`coalesce(sum(${orders.grandTotal}) filter (where ${orders.status} in ('PAID','PREPARING','SHIPPED','DELIVERED')),0) desc`);
  return rows;
}
