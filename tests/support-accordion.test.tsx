import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createDb } from "@/db";
import { notices, faqs, inquiries, accounts, members } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import SupportPage from "@/app/support/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/support",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/session", () => ({
  getSession: vi.fn(),
  isAdmin: vi.fn(() => false),
}));

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

describe("고객센터 아코디언 디자인 고도화", () => {
  it("고객센터는 읽기 쉬운 소개 영역과 운영 안내를 제공한다", async () => {
    const html = renderToStaticMarkup(
      await (SupportPage as any)({ searchParams: Promise.resolve({ tab: "notice" }) }),
    );

    expect(html).toContain("support-intro");
    expect(html).toContain("support-intro-title");
    expect(html).toContain("support-service-hours");
    expect(html).toContain("평일 09:00 ~ 18:00");
  });

  it("공지사항 탭은 .support-accordion 및 .accordion-chevron 아이콘 구조로 렌더링된다", async () => {
    const u = uniq();
    await db.insert(notices).values({
      title: `아코디언공지-${u}`,
      body: `공지본문-${u}`,
      isPinned: true,
    });

    const html = renderToStaticMarkup(
      await (SupportPage as any)({ searchParams: Promise.resolve({ tab: "notice" }) }),
    );

    expect(html).toContain("support-accordion");
    expect(html).toContain("support-accordion-item");
    expect(html).toContain("accordion-chevron");
    expect(html).toContain(`아코디언공지-${u}`);
    expect(html).toContain(`공지본문-${u}`);
  });

  it("자주 묻는 질문(FAQ) 탭은 Q. 질문과 A. 답변 카드 구조로 렌더링된다", async () => {
    const u = uniq();
    await db.insert(faqs).values({
      category: "주문/결제",
      question: `FAQ질문-${u}?`,
      answer: `FAQ답변-${u}`,
      sortOrder: 1,
    });

    const html = renderToStaticMarkup(
      await (SupportPage as any)({ searchParams: Promise.resolve({ tab: "faq" }) }),
    );

    expect(html).toContain("support-accordion");
    expect(html).toContain("accordion-chevron");
    expect(html).toContain("FAQ질문-" + u);
    expect(html).toContain("FAQ답변-" + u);
    expect(html).toContain("주문/결제");
  });

  it("1:1 문의 탭은 문의 상세와 운영팀 답변 카드를 포함한 아코디언으로 렌더링된다", async () => {
    const { getSession } = await import("@/lib/session");
    const u = uniq();
    const [acc] = await db
      .insert(accounts)
      .values({
        name: `아코디언사-${u}`,
        businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
        representative: "대표",
        status: "APPROVED",
      })
      .returning();
    const [mem] = await db
      .insert(members)
      .values({
        accountId: acc.id,
        email: `inq-${u}@demo.com`,
        passwordHash: hashPassword("pass"),
        name: "담당자",
        role: "BUYER",
        status: "APPROVED",
      })
      .returning();

    await db.insert(inquiries).values({
      accountId: acc.id,
      memberId: mem.id,
      title: `내문의제목-${u}`,
      body: `내문의내용-${u}`,
      status: "ANSWERED",
      answer: `운영자답변내용-${u}`,
    });

    vi.mocked(getSession).mockResolvedValueOnce({
      id: mem.id,
      email: mem.email,
      name: mem.name,
      role: mem.role,
      status: mem.status,
      accountId: acc.id,
      accountName: acc.name,
      accountStatus: "APPROVED",
    } as any);

    const html = renderToStaticMarkup(
      await (SupportPage as any)({ searchParams: Promise.resolve({ tab: "inquiry" }) }),
    );

    expect(html).toContain("support-accordion");
    expect(html).toContain(`내문의제목-${u}`);
    expect(html).toContain(`내문의내용-${u}`);
    expect(html).toContain(`운영자답변내용-${u}`);
    expect(html).toContain("답변완료");
  });
});
