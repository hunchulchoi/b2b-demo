import { describe, it, expect, vi, beforeAll } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { and, eq } from "drizzle-orm";
import { createDb } from "@/db";
import { accounts, faqs, inquiries, members, notices } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { getSession } from "@/lib/session";
import SupportPage from "@/app/support/page";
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

const render = async (tab?: string) =>
  renderToStaticMarkup(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (SupportPage as any)({ searchParams: Promise.resolve({ tab }) }),
  );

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

  it("?tab=faq 이면 FAQ 패널만 렌더링된다", async () => {
    const html = await render("faq");
    expect(html).toContain('id="panel-faq"');
    expect(html).not.toContain('id="panel-notice"');
    expect(html).not.toContain('id="panel-inquiry"');
  });

  it("로그인 회원은 ?tab=inquiry 에서 문의 폼과 내 문의 목록을 본다", async () => {
    vi.mocked(getSession).mockResolvedValueOnce({
      id: "00000000-0000-0000-0000-0000000000b1",
      email: "buyer@b2b.demo",
      name: "구매자",
      role: "BUYER",
      status: "APPROVED",
      accountId: "00000000-0000-0000-0000-0000000000a1",
      accountName: "(주)데모상사",
      accountStatus: "APPROVED",
    });
    const html = await render("inquiry");
    expect(html).toContain('id="panel-inquiry"');
    expect(html).toContain("문의 등록");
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

  it("재실행해도 중복되지 않는다 (멱등)", async () => {
    const before = {
      notices: await db.query.notices.findMany(),
      faqs: await db.query.faqs.findMany(),
      inquiries: await db.query.inquiries.findMany({
        where: eq(inquiries.memberId, buyerMemberId),
      }),
    };
    await seedSupportDemo(db);
    const after = {
      notices: await db.query.notices.findMany(),
      faqs: await db.query.faqs.findMany(),
      inquiries: await db.query.inquiries.findMany({
        where: eq(inquiries.memberId, buyerMemberId),
      }),
    };
    expect(after.notices.length).toBe(before.notices.length);
    expect(after.faqs.length).toBe(before.faqs.length);
    expect(after.inquiries.length).toBe(before.inquiries.length);
  });
});
