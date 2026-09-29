import { describe, it, expect, beforeAll } from "vitest";
import { eq, isNull, sql } from "drizzle-orm";
import { createDb } from "@/db";
import { members, products, orders, emailOutbox } from "@/db/schema";
import { registerCompany, approveMember } from "@/lib/services/registration";
import { addToCart } from "@/lib/services/cart";
import { createOrderFromCart } from "@/lib/services/orders";
import { submitQuoteFromCart, issueQuote } from "@/lib/services/quotes";
import { confirmBankTransfer } from "@/lib/services/payments";
import { drainEmails } from "@/lib/services/notify";
import { ConsoleMailer } from "@/lib/mailer";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

let memberId: string;
let accountId: string;
let adminId: string;
let productA: string;
let memberEmail: string;

async function emailsOf(eventType: string) {
  return db.query.emailOutbox.findMany({ where: eq(emailOutbox.eventType, eventType) });
}

beforeAll(async () => {
  const u = uniq();
  const r = await registerCompany(db, {
    companyName: `알림사-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "대표",
    memberName: "담당",
    email: `ntf-${u}@test.com`, // memberEmail에 저장됨
    password: "password123",
  });
  const [admin] = await db
    .insert(members)
    .values({
      email: `adm-ntf-${u}@test.com`,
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
  memberEmail = `ntf-${u}@test.com`;
  const [a] = await db
    .insert(products)
    .values({ sku: `NTF-${u}`, name: "알림상품", basePrice: 10000, moq: 1, orderMultiple: 1 })
    .returning();
  productA = a.id;
});

describe("상태 변경 이메일 파이프라인 (M3-4)", () => {
  it("주문 생성 시 ORDER_CREATED, 입금확인 시 ORDER_PAID 이벤트가 같은 트랜잭션으로 적재", async () => {
    await addToCart(db, memberId, productA, 1);
    const o = await createOrderFromCart(db, memberId, accountId, {
      paymentMethod: "BANK_TRANSFER",
      idempotencyKey: `ntf-${uniq()}`,
    });
    const created = (await emailsOf("ORDER_CREATED")).filter((e) => e.refId === o.id);
    expect(created.length).toBe(1);
    expect(created[0].sentAt).toBeNull();

    await confirmBankTransfer(db, o.id, adminId, {});
    const paid = (await emailsOf("ORDER_PAID")).filter((e) => e.refId === o.id);
    expect(paid.length).toBe(1);
  });

  it("견적 발행 시 QUOTE_ISSUED 이벤트", async () => {
    await addToCart(db, memberId, productA, 2);
    const q = await submitQuoteFromCart(db, memberId, accountId);
    const items = await db.query.quoteItems.findMany({ where: eq(quotesCol.quoteId, q.id) });
    await issueQuote(db, q.id, adminId, {
      lines: [{ quoteItemId: items[0].id, unitPrice: 9000 }],
    });
    const ev = (await emailsOf("QUOTE_ISSUED")).filter((e) => e.refId === q.id);
    expect(ev.length).toBe(1);
  });

  it("drainEmails가 미발송을 발송하고 sent_at 마킹 (멱등)", async () => {
    const mailer = new ConsoleMailer();
    const n = await drainEmails(db, mailer, 1000);
    expect(n).toBeGreaterThan(0);
    expect(mailer.sent.length).toBe(n);
    // 병렬 테스트가 같은 테이블에 적재할 수 있으므로 자기 계정 이벤트만 검증
    const myUnsent = await db.execute(
      sql`select count(*)::int as c from email_outbox where sent_at is null and to_email = ${memberEmail}`,
    );
    expect((myUnsent as unknown as { c: number }[])[0].c).toBe(0);
  });
});
import { quoteItems as quotesCol } from "@/db/schema";
