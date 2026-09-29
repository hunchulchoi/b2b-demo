import { describe, it, expect, beforeAll } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDb } from "@/db";
import { members, products, orders } from "@/db/schema";
import { registerCompany, approveMember } from "@/lib/services/registration";
import { addToCart } from "@/lib/services/cart";
import { createOrderFromCart } from "@/lib/services/orders";
import { confirmBankTransfer } from "@/lib/services/payments";
import { setCreditPolicy } from "@/lib/services/credit";
import { salesSummary, accountSales } from "@/lib/services/analytics";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

let memberId: string;
let accountId: string;
let adminId: string;
let productA: string;
let paidTotal: number;
let pendingTotal: number;

beforeAll(async () => {
  const u = uniq();
  const r = await registerCompany(db, {
    companyName: `통계사-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "대표",
    memberName: "담당",
    email: `an-${u}@test.com`,
    password: "password123",
  });
  const [admin] = await db
    .insert(members)
    .values({
      email: `adm-an-${u}@test.com`,
      passwordHash: hashPassword("admin1234"),
      name: "관리자",
      role: "SUPER_ADMIN",
      status: "APPROVED",
    })
    .returning();
  adminId = admin.id;
  await approveMember(db, r.memberId, adminId);
  memberId = r.memberId;
  accountId = r.accountId;
  const [a] = await db
    .insert(products)
    .values({ sku: `AN-${u}`, name: "통계상품", basePrice: 10000, moq: 1, orderMultiple: 1 })
    .returning();
  productA = a.id;

  // 결제완료 주문 1건
  await addToCart(db, memberId, productA, 2);
  const o1 = await createOrderFromCart(db, memberId, accountId, {
    paymentMethod: "BANK_TRANSFER",
    idempotencyKey: `an-${uniq()}`,
  });
  await confirmBankTransfer(db, o1.id, adminId, {});
  paidTotal = o1.grandTotal;

  // 미결제 후불 주문 1건 (미수금)
  await setCreditPolicy(db, accountId, { creditLimit: 1000000, creditTermDays: 30 });
  await addToCart(db, memberId, productA, 1);
  const o2 = await createOrderFromCart(db, memberId, accountId, {
    paymentMethod: "NET_TERMS",
    idempotencyKey: `an-${uniq()}`,
  });
  pendingTotal = o2.grandTotal;
});

describe("매출·미수금 통계 (M4-2)", () => {
  it("기간 매출 = 결제 완료 주문 합계만 집계", async () => {
    const s = await salesSummary(db, { accountId });
    expect(s.orderCount).toBe(2);
    expect(s.revenue).toBe(paidTotal); // 미결제 제외
  });

  it("거래처별 발주·미수금", async () => {
    const rows = await accountSales(db, {});
    const mine = rows.find((r) => r.accountId === accountId);
    expect(mine).toBeTruthy();
    expect(mine!.orderCount).toBe(2);
    expect(mine!.revenue).toBe(paidTotal);
    expect(mine!.receivable).toBe(pendingTotal); // 후불 미수금
  });
});
