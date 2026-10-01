import { describe, it, expect, vi, beforeAll } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { createDb } from "@/db";
import { accounts, faqs, inquiries, members, notices, orders } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { getSession } from "@/lib/session";
import SupportPage from "@/app/support/page";
import { POST as postInquiry } from "@/app/api/inquiries/route";
import {
  seedSupportDemo,
  SUPPORT_NOTICES,
  SUPPORT_FAQS,
  SUPPORT_INQUIRIES,
} from "@/lib/demo-support";

vi.mock("@/lib/session", () => ({
  getSession: vi.fn(async () => null),
  isAdmin: vi.fn(() => false),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

const render = async (tab?: string) =>
  renderToStaticMarkup(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (SupportPage as any)({ searchParams: Promise.resolve({ tab }) }),
  );

function sessionOf(member: {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  accountId: string | null;
}) {
  return {
    id: member.id,
    email: member.email,
    name: member.name,
    role: member.role,
    status: member.status,
    accountId: member.accountId,
    accountName: "테스트상사",
    accountStatus: "APPROVED",
  };
}

async function makeMember(status: "APPROVED" | "PENDING" = "APPROVED") {
  const u = uniq();
  const [acc] = await db
    .insert(accounts)
    .values({
      name: `탭테스트사-${u}`,
      businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
      representative: "대표",
      status: "APPROVED",
    })
    .returning();
  const [mem] = await db
    .insert(members)
    .values({
      accountId: acc.id,
      email: `tab-${u}@test.com`,
      passwordHash: hashPassword("password123"),
      name: "담당",
      role: "BUYER",
      status,
    })
    .returning();
  return { acc, mem };
}

describe("고객센터 탭 UI", () => {
  it("공지사항/자주 묻는 질문/1:1 문의 3개 탭이 tablist로 렌더링된다", async () => {
    const html = await render();
    expect(html).toContain('role="tablist"');
    for (const [key, label] of [
      ["notice", "공지사항"],
      ["faq", "자주 묻는 질문"],
      ["inquiry", "1:1 문의"],
    ]) {
      expect(html).toContain(`href="/support?tab=${key}"`);
      expect(html).toContain(label);
    }
  });

  it("기본 진입 시 공지사항 탭이 선택되고 공지 패널만 렌더링된다", async () => {
    const html = await render();
    expect(html).toContain('id="panel-notice"');
    expect(html).not.toContain('id="panel-faq"');
    expect(html).not.toContain('id="panel-inquiry"');
    expect((html.match(/aria-selected="true"/g) ?? []).length).toBe(1);
  });

  it("공지사항 탭은 제목과 본문을 함께 보여준다", async () => {
    const u = uniq();
    await db
      .insert(notices)
      .values({ title: `탭공지-${u}`, body: `본문마커-${u}`, isPinned: true });
    const html = await render("notice");
    expect(html).toContain(`탭공지-${u}`);
    expect(html).toContain(`본문마커-${u}`);
  });

  it("?tab=faq 이면 FAQ 패널에 질문과 답변이 렌더링된다", async () => {
    const u = uniq();
    await db.insert(faqs).values({
      category: "테스트",
      question: `탭질문-${u}?`,
      answer: `답변마커-${u}`,
    });
    const html = await render("faq");
    expect(html).toContain('id="panel-faq"');
    expect(html).not.toContain('id="panel-notice"');
    expect(html).not.toContain('id="panel-inquiry"');
    expect(html).toContain(`탭질문-${u}?`);
    expect(html).toContain(`답변마커-${u}`);
  });

  it("로그인 회원은 ?tab=inquiry 에서 문의 폼과 본인 문의 목록만 본다", async () => {
    const { acc, mem } = await makeMember();
    const { acc: otherAcc, mem: otherMem } = await makeMember();
    const u = uniq();
    await db.insert(inquiries).values([
      {
        accountId: acc.id,
        memberId: mem.id,
        title: `내문의-${u}`,
        body: `내본문-${u}`,
      },
      {
        accountId: otherAcc.id,
        memberId: otherMem.id,
        title: `타사문의-${u}`,
        body: `타사본문-${u}`,
      },
    ]);
    vi.mocked(getSession).mockResolvedValueOnce(sessionOf(mem));
    const html = await render("inquiry");
    expect(html).toContain('id="panel-inquiry"');
    expect(html).toContain("문의 등록");
    expect(html).toContain(`내문의-${u}`);
    expect(html).toContain(`내본문-${u}`);
    expect(html).not.toContain(`타사문의-${u}`);
  });

  it("미승인(PENDING) 회원의 1:1 문의 탭은 승인 대기 안내를 보여준다", async () => {
    const { mem } = await makeMember("PENDING");
    vi.mocked(getSession).mockResolvedValueOnce(sessionOf(mem));
    const html = await render("inquiry");
    expect(html).toContain('id="panel-inquiry"');
    expect(html).toContain("승인 심사");
    expect(html).not.toContain("문의 등록");
    expect(html).not.toContain('href="/login"');
  });

  it("비로그인 사용자의 1:1 문의 탭은 로그인 안내를 보여준다", async () => {
    const html = await render("inquiry");
    expect(html).toContain('id="panel-inquiry"');
    expect(html).toContain("/login");
    expect(html).not.toContain("문의 등록");
  });

  it("알 수 없는 tab 값은 공지사항으로 폴백한다", async () => {
    const html = await render("bogus");
    expect(html).toContain('id="panel-notice"');
  });
});

describe("POST /api/inquiries 가드", () => {
  const post = (payload: unknown) =>
    postInquiry(
      new NextRequest("http://localhost/api/inquiries", {
        method: "POST",
        body: typeof payload === "string" ? payload : JSON.stringify(payload),
      }),
    );

  it("비로그인은 401", async () => {
    const res = await post({ title: "문의", body: "내용" });
    expect(res.status).toBe(401);
  });

  it("미승인 회원의 문의 등록은 403", async () => {
    const { mem } = await makeMember("PENDING");
    vi.mocked(getSession).mockResolvedValueOnce(sessionOf(mem));
    const res = await post({ title: "문의", body: "내용" });
    expect(res.status).toBe(403);
  });

  it("제목/본문 누락 및 깨진 JSON은 400", async () => {
    const { mem } = await makeMember();
    vi.mocked(getSession).mockResolvedValue(sessionOf(mem));
    expect((await post({ title: "", body: "내용" })).status).toBe(400);
    expect((await post("not-json{{{")).status).toBe(400);
  });

  it("유효하지 않거나 타 거래처의 orderId는 400", async () => {
    const { mem } = await makeMember();
    vi.mocked(getSession).mockResolvedValueOnce(sessionOf(mem));
    expect((await post({ title: "문의", body: "내용", orderId: "not-a-uuid" })).status).toBe(400);

    const { acc: otherAcc, mem: otherMem } = await makeMember();
    const u = uniq();
    const [otherOrder] = await db
      .insert(orders)
      .values({
        accountId: otherAcc.id,
        memberId: otherMem.id,
        orderNo: `PO-TEST-${u}`,
        status: "PAYMENT_PENDING",
        supplyTotal: 1000,
        vatTotal: 0,
        shippingFee: 0,
        grandTotal: 1000,
        paymentMethod: "BANK_TRANSFER",
        idempotencyKey: `iq-${u}`,
      })
      .returning();
    vi.mocked(getSession).mockResolvedValueOnce(sessionOf(mem));
    const res = await post({ title: "문의", body: "내용", orderId: otherOrder.id });
    expect(res.status).toBe(400);
  });

  it("승인 회원의 정상 등록은 200 + DB 삽입", async () => {
    const { mem } = await makeMember();
    vi.mocked(getSession).mockResolvedValueOnce(sessionOf(mem));
    const u = uniq();
    const res = await post({ title: `api문의-${u}`, body: "내용" });
    expect(res.status).toBe(200);
    const row = await db.query.inquiries.findFirst({
      where: and(eq(inquiries.memberId, mem.id), eq(inquiries.title, `api문의-${u}`)),
    });
    expect(row).toBeTruthy();
    expect(row!.status).toBe("OPEN");
  });
});

describe("고객센터 데모 시드 (seedSupportDemo)", () => {
  const buyer = DEMO_ACCOUNTS.find((a) => a.id === "buyer")!;
  let buyerMemberId: string;

  beforeAll(async () => {
    let mem = await db.query.members.findFirst({ where: eq(members.email, buyer.email) });
    if (!mem) {
      let acc = await db.query.accounts.findFirst({
        where: eq(accounts.businessNumber, buyer.businessNumber!),
      });
      if (!acc) {
        [acc] = await db
          .insert(accounts)
          .values({
            name: buyer.companyName,
            businessNumber: buyer.businessNumber!,
            representative: buyer.representative ?? "대표자",
            status: "APPROVED",
          })
          .returning();
      }
      [mem] = await db
        .insert(members)
        .values({
          accountId: acc.id,
          email: buyer.email,
          passwordHash: hashPassword(buyer.password),
          name: buyer.roleTitle,
          role: "BUYER",
          status: "APPROVED",
        })
        .returning();
    }
    buyerMemberId = mem.id;
  });

  it("공지사항·FAQ·1:1 문의 데모 데이터를 시드한다", async () => {
    await seedSupportDemo(db);

    for (const n of SUPPORT_NOTICES) {
      const row = await db.query.notices.findFirst({ where: eq(notices.title, n.title) });
      expect(row, `공지 누락: ${n.title}`).toBeTruthy();
      expect(row!.isPinned).toBe(n.isPinned ?? false);
    }
    for (const f of SUPPORT_FAQS) {
      const row = await db.query.faqs.findFirst({ where: eq(faqs.question, f.question) });
      expect(row, `FAQ 누락: ${f.question}`).toBeTruthy();
    }
    for (const q of SUPPORT_INQUIRIES) {
      const row = await db.query.inquiries.findFirst({
        where: and(eq(inquiries.memberId, buyerMemberId), eq(inquiries.title, q.title)),
      });
      expect(row, `문의 누락: ${q.title}`).toBeTruthy();
      expect(row!.status).toBe(q.status);
      if (q.status === "ANSWERED") expect(row!.answer).toBe(q.answer);
    }
    // 최소 1건의 답변 완료 + 1건의 접수 상태 문의가 존재해야 데모 시연 가능
    const statuses = SUPPORT_INQUIRIES.map((q) => q.status);
    expect(statuses).toContain("ANSWERED");
    expect(statuses).toContain("OPEN");
  });

  it("답변 저장 전 중단된 시드를 재실행하면 ANSWERED로 복구된다", async () => {
    const target = SUPPORT_INQUIRIES.find((q) => q.status === "ANSWERED")!;
    const broken = await db
      .update(inquiries)
      .set({ status: "OPEN", answer: null, answeredAt: null, answeredBy: null })
      .where(
        and(eq(inquiries.memberId, buyerMemberId), eq(inquiries.title, target.title)),
      )
      .returning();
    expect(broken.length).toBe(1);

    await seedSupportDemo(db);

    const healed = await db.query.inquiries.findFirst({
      where: and(eq(inquiries.memberId, buyerMemberId), eq(inquiries.title, target.title)),
    });
    expect(healed!.status).toBe("ANSWERED");
    expect(healed!.answer).toBe(target.answer);
  });

  it("재실행해도 중복되지 않는다 (멱등)", async () => {
    // 병렬 테스트 파일이 같은 테이블에 삽입할 수 있으므로 데모 타이틀 범위만 검증
    const demoNotices = () =>
      db.query.notices.findMany({
        where: inArray(
          notices.title,
          SUPPORT_NOTICES.map((n) => n.title),
        ),
      });
    const demoFaqs = () =>
      db.query.faqs.findMany({
        where: inArray(
          faqs.question,
          SUPPORT_FAQS.map((f) => f.question),
        ),
      });
    const demoInquiries = () =>
      db.query.inquiries.findMany({
        where: and(
          eq(inquiries.memberId, buyerMemberId),
          inArray(
            inquiries.title,
            SUPPORT_INQUIRIES.map((q) => q.title),
          ),
        ),
      });
    const before = { n: await demoNotices(), f: await demoFaqs(), i: await demoInquiries() };
    await seedSupportDemo(db);
    const after = { n: await demoNotices(), f: await demoFaqs(), i: await demoInquiries() };
    expect(after.n.length).toBe(before.n.length);
    expect(after.f.length).toBe(before.f.length);
    expect(after.i.length).toBe(before.i.length);
  });
});
