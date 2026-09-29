import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { members, products, accounts, orders } from "@/db/schema";
import { registerCompany, approveMember } from "@/lib/services/registration";
import { addToCart } from "@/lib/services/cart";
import { createOrderFromCart, OrderError } from "@/lib/services/orders";
import {
  setCreditPolicy,
  accountCreditStatus,
} from "@/lib/services/credit";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

let memberId: string;
let accountId: string;
let adminId: string;
let productA: string;

beforeAll(async () => {
  const u = uniq();
  const r = await registerCompany(db, {
    companyName: `여신사-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "대표",
    memberName: "담당",
    email: `nt-${u}@test.com`,
    password: "password123",
  });
  const [admin] = await db
    .insert(members)
    .values({
      email: `adm-nt-${u}@test.com`,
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
    .values({ sku: `NT-${u}`, name: "여신상품", basePrice: 60000, moq: 1, orderMultiple: 1 })
    .returning();
  productA = a.id;
});

describe("후불/여신 한도 (M3-6)", () => {
  it("여신 정책 미설정 거래처는 NET_TERMS 주문 불가", async () => {
    await addToCart(db, memberId, productA, 1);
    await expect(
      createOrderFromCart(db, memberId, accountId, {
        paymentMethod: "NET_TERMS",
        idempotencyKey: `nt-${uniq()}`,
      }),
    ).rejects.toThrow(OrderError);
  });

  it("여신 한도 설정 → 한도 내 NET_TERMS 주문 성공, 미수금 반영", async () => {
    await setCreditPolicy(db, accountId, { creditLimit: 200000, creditTermDays: 30 });
    const o = await createOrderFromCart(db, memberId, accountId, {
      paymentMethod: "NET_TERMS",
      idempotencyKey: `nt-${uniq()}`,
    });
    expect(o.status).toBe("CREATED"); // 후불은 입금대기 없음 — 월마감 대상
    expect(o.paymentMethod).toBe("NET_TERMS");
    expect(o.paymentDueAt).toBeTruthy(); // 결제 기한 = terms 일수

    const st = await accountCreditStatus(db, accountId);
    expect(st.outstanding).toBe(o.grandTotal); // 공급가+부가세+배송비
    expect(st.available).toBe(200000 - o.grandTotal);
  });

  it("한도 초과 주문은 거부", async () => {
    await addToCart(db, memberId, productA, 3); // 3개 합계 > 잔여 한도
    await expect(
      createOrderFromCart(db, memberId, accountId, {
        paymentMethod: "NET_TERMS",
        idempotencyKey: `nt-${uniq()}`,
      }),
    ).rejects.toThrow(/여신|한도/);
  });
});
