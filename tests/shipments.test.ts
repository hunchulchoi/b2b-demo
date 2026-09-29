import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { members, products, orders, shipments } from "@/db/schema";
import { registerCompany, approveMember } from "@/lib/services/registration";
import { addToCart } from "@/lib/services/cart";
import { createOrderFromCart } from "@/lib/services/orders";
import { confirmBankTransfer } from "@/lib/services/payments";
import { registerShipments, trackingUrlFor } from "@/lib/services/shipments";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

let memberId: string;
let accountId: string;
let adminId: string;
let productA: string;

async function makePaidOrder() {
  await addToCart(db, memberId, productA, 1);
  const o = await createOrderFromCart(db, memberId, accountId, {
    paymentMethod: "BANK_TRANSFER",
    idempotencyKey: `sh-${uniq()}`,
  });
  await confirmBankTransfer(db, o.id, adminId, {});
  return o;
}

beforeAll(async () => {
  const u = uniq();
  const r = await registerCompany(db, {
    companyName: `배송사-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "대표",
    memberName: "담당",
    email: `sh-${u}@test.com`,
    password: "password123",
  });
  const [admin] = await db
    .insert(members)
    .values({
      email: `adm-sh-${u}@test.com`,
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
    .values({ sku: `SH-${u}`, name: "배송상품", basePrice: 10000, moq: 1, orderMultiple: 1 })
    .returning();
  productA = a.id;
});

describe("송장 일괄 등록 (M3-3)", () => {
  it("PAID 주문 → PREPARING 경유 → SHIPPED + 송장·추적링크", async () => {
    const o = await makePaidOrder();
    const r = await registerShipments(db, adminId, [
      { orderNo: o.orderNo, courier: "CJ대한통운", trackingNo: "1234567890" },
    ]);
    expect(r.ok.length).toBe(1);
    expect(r.errors).toEqual([]);

    const after = await db.query.orders.findFirst({ where: eq(orders.id, o.id) });
    expect(after?.status).toBe("SHIPPED");
    const sh = await db.query.shipments.findFirst({ where: eq(shipments.orderId, o.id) });
    expect(sh?.trackingNo).toBe("1234567890");
    expect(sh?.trackingUrl).toContain("1234567890");
    expect(sh?.status).toBe("SHIPPED");
  });

  it("존재하지 않는 주문번호·잘못된 상태는 행 오류", async () => {
    const pending = await (async () => {
      await addToCart(db, memberId, productA, 1);
      return createOrderFromCart(db, memberId, accountId, {
        paymentMethod: "BANK_TRANSFER",
        idempotencyKey: `sh-${uniq()}`,
      });
    })();
    const r = await registerShipments(db, adminId, [
      { orderNo: "PO-99999999-9999", courier: "CJ대한통운", trackingNo: "111" },
      { orderNo: pending.orderNo, courier: "한진택배", trackingNo: "222" },
    ]);
    expect(r.errors.length).toBe(2);
    expect(r.errors[0].reason).toContain("주문");
    expect(r.errors[1].reason).toContain("상태");
  });

  it("택배사 추적 링크 생성", () => {
    expect(trackingUrlFor("CJ대한통운", "123")).toContain("123");
    expect(trackingUrlFor("한진택배", "456")).toContain("456");
    expect(trackingUrlFor("미등록택배", "789")).toBeNull();
  });
});
