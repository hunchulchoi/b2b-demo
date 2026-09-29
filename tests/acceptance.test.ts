import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { members, products, orders, quotes, quoteItems as quoteItemsCol } from "@/db/schema";
import { registerCompany, approveMember } from "@/lib/services/registration";
import { addToCart } from "@/lib/services/cart";
import { createOrderFromCart, createOrderFromQuote, OrderError } from "@/lib/services/orders";
import { submitQuoteFromCart, issueQuote } from "@/lib/services/quotes";
import { QtyError } from "@/lib/validation";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

let memberId: string;
let accountId: string;
let member2Id: string;
let account2Id: string;
let adminId: string;
let productId: string; // moq=10, multiple=5

async function makeCompany(tag: string) {
  const u = uniq();
  const r = await registerCompany(db, {
    companyName: `AC-${tag}-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "대표",
    memberName: "담당",
    email: `ac-${tag}-${u}@test.com`,
    password: "password123",
  });
  await approveMember(db, r.memberId, adminId);
  return r;
}

beforeAll(async () => {
  const u = uniq();
  const [admin] = await db
    .insert(members)
    .values({
      email: `adm-ac-${u}@test.com`,
      passwordHash: hashPassword("admin1234"),
      name: "관리자",
      role: "SUPER_ADMIN",
      status: "APPROVED",
    })
    .returning();
  adminId = admin.id;
  const r1 = await makeCompany("A");
  memberId = r1.memberId;
  accountId = r1.accountId;
  const r2 = await makeCompany("B");
  member2Id = r2.memberId;
  account2Id = r2.accountId;
  const [p] = await db
    .insert(products)
    .values({ sku: `AC-${u}`, name: "경계상품", basePrice: 1000, moq: 10, orderMultiple: 5, stockQty: 9999 })
    .returning();
  productId = p.id;
});

describe("MOQ·포장단위 경계값 (M4-4, AC-16)", () => {
  it.each([
    { qty: 10, ok: true }, // moq 경계값 정확히
    { qty: 9, ok: false }, // moq-1
    { qty: 15, ok: true }, // 배수 경계
    { qty: 16, ok: false }, // 배수+1
    { qty: 11, ok: false }, // moq 초과·배수 위반
  ])("qty=$qty → $ok", async ({ qty, ok }) => {
    if (ok) {
      const line = await addToCart(db, memberId, productId, qty);
      expect(line.qty).toBeGreaterThanOrEqual(10); // 누적 합산, 유효 조합 수용
      expect(line.qty % 5).toBe(0);
    } else {
      await expect(addToCart(db, memberId, productId, qty)).rejects.toThrow(QtyError);
    }
  });
});

describe("거래처 데이터 격리 (M4-4, AC-20)", () => {
  it("타 거래처 주문/견적 조회·전환 불가", async () => {
    // 거래처A 주문·견적 생성
    await addToCart(db, memberId, productId, 10);
    const o = await createOrderFromCart(db, memberId, accountId, {
      paymentMethod: "BANK_TRANSFER",
      idempotencyKey: `ac-${uniq()}`,
    });
    await addToCart(db, memberId, productId, 10);
    const q = await submitQuoteFromCart(db, memberId, accountId);
    const qItems = await db.query.quoteItems.findMany({ where: eq(quoteItemsCol.quoteId, q.id) });
    await issueQuote(db, q.id, adminId, {
      lines: [{ quoteItemId: qItems[0].id, unitPrice: 900 }],
    });

    // B 회원이 A의 견적으로 전환 시도 → 거부
    await expect(createOrderFromQuote(db, q.id, member2Id, {})).rejects.toThrow(OrderError);
    // B 회원의 주문 목록에 A 주문이 없음(서비스 레벨 격리)
    const bOrders = await db.query.orders.findMany({ where: eq(orders.accountId, account2Id) });
    expect(bOrders.some((x) => x.id === o.id)).toBe(false);
    const aOrders = await db.query.orders.findMany({ where: eq(orders.accountId, accountId) });
    expect(aOrders.some((x) => x.id === o.id)).toBe(true);
  });
});

describe("동시 주문 단가 불변성 + 견적 동시전환 (M4-4, AC-19)", () => {
  it("동일 멱등키 동시 주문 → 하나만 생성", async () => {
    await addToCart(db, memberId, productId, 10);
    const key = `conc-${uniq()}`;
    const [a, b] = await Promise.allSettled([
      createOrderFromCart(db, memberId, accountId, { paymentMethod: "CARD", idempotencyKey: key }),
      createOrderFromCart(db, memberId, accountId, { paymentMethod: "CARD", idempotencyKey: key }),
    ]);
    const oks = [a, b].filter((r) => r.status === "fulfilled") as PromiseFulfilledResult<typeof orders.$inferSelect>[];
    const ids = new Set(oks.map((r) => r.value.id));
    expect(ids.size).toBe(1); // 같은 주문 반환 or 한쪽만 성공
    const rows = await db.query.orders.findMany({ where: eq(orders.idempotencyKey, key) });
    expect(rows.length).toBe(1); // DB에 1건만
  });

  it("ISSUED 견적 동시 전환 → 한쪽만 성공 (SM-C6)", async () => {
    await addToCart(db, memberId, productId, 10);
    const q = await submitQuoteFromCart(db, memberId, accountId);
    const qItems = await db.query.quoteItems.findMany({ where: eq(quoteItemsCol.quoteId, q.id) });
    await issueQuote(db, q.id, adminId, {
      lines: [{ quoteItemId: qItems[0].id, unitPrice: 900 }],
    });
    const rs = await Promise.allSettled([
      createOrderFromQuote(db, q.id, memberId, {}),
      createOrderFromQuote(db, q.id, memberId, {}),
    ]);
    // 조건부 UPDATE(SM-C6)로 한 건만 생성 — 나머지는 거절
    const after = await db.query.quotes.findFirst({ where: eq(quotes.id, q.id) });
    expect(after?.status).toBe("CONVERTED");
    const linked = await db.query.orders.findMany({ where: eq(orders.quoteId, q.id) });
    expect(linked.length).toBe(1);
  });
});
