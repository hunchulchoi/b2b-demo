import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PriceText, StatusBadge, EmptyState } from "@/components/ui";

vi.mock("@/lib/session", () => ({
  getSession: vi.fn(async () => null),
  isAdmin: vi.fn(() => false),
  requireAdmin: vi.fn(async () => ({ id: "admin-1", role: "SUPER_ADMIN", name: "관리자" })),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf-8");

describe("Design.md 및 B2B 벤치마킹 디자인 시스템 검증", () => {
  const css = read("app/globals.css");

  describe("1. 컬러 토큰 (Design.md §3)", () => {
    it("지정된 정밀 색상 토큰을 보유해야 한다", () => {
      expect(css).toMatch(/--bg:\s*#f6f5f0/i);
      expect(css).toMatch(/--card:\s*#ffffff/i);
      expect(css).toMatch(/--ink:\s*#202522/i);
      expect(css).toMatch(/--ink-2:\s*#59615d/i);
      expect(css).toMatch(/--ink-3:\s*#68716b/i);
      expect(css).toMatch(/--line:\s*#dde1da/i);
      expect(css).toMatch(/--accent:\s*#2457e6/i);
      expect(css).toMatch(/--accent-hover:\s*#1c46bc/i);
      expect(css).toMatch(/--accent-soft:\s*#edf2ff/i);
      expect(css).toMatch(/--ok:\s*#187046/i);
      expect(css).toMatch(/--ok-soft:\s*#eaf6ee/i);
      expect(css).toMatch(/--warn:\s*#925e0d/i);
      expect(css).toMatch(/--warn-soft:\s*#fff4dc/i);
      expect(css).toMatch(/--danger:\s*#b42332/i);
      expect(css).toMatch(/--danger-soft:\s*#fdeef0/i);
    });
  });

  describe("2. 타이포그래피와 접근성 (Design.md §4, §6)", () => {
    it("폰트 패밀리 최우선으로 Pretendard 및 tabular-nums를 포함한다", () => {
      expect(css).toMatch(/font-family:\s*Pretendard/i);
      expect(css).toMatch(/tabular-nums/i);
    });

    it("키보드 포커스는 2px Accent 외곽선과 3px 간격을 준수한다", () => {
      expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px\s+solid/i);
      expect(css).toMatch(/outline-offset:\s*3px/i);
    });

    it("모션 감소 미디어 쿼리를 지원한다", () => {
      expect(css).toMatch(/prefers-reduced-motion:\s*reduce/i);
    });

    it("기본 버튼 및 인풋 최소 높이는 44px 이상이다", () => {
      expect(css).toMatch(/\.btn\s*\{[^}]*min-height:\s*44px/i);
      expect(css).toMatch(/\.form input\s*\{[^}]*min-height:\s*44px/i);
    });
  });

  describe("3. 컨테이너 및 관리자 레이아웃 (Design.md §5, §6)", () => {
    it("데스크톱 와이드 컨테이너는 최대 1280px와 32px 패딩을 지원한다", () => {
      expect(css).toMatch(/\.wrap\.wide\s*\{[^}]*max-width:\s*1280px/i);
      expect(css).toMatch(/padding:\s*40px\s+32px/i);
    });

    it("관리자 224px 사이드 내비게이션 레이아웃 클래스를 정의한다", () => {
      expect(css).toMatch(/\.admin-layout/i);
      expect(css).toMatch(/224px/i);
      expect(css).toMatch(/\.admin-sidebar/i);
    });
  });

  describe("4. B2B 벤치마킹 UI 컴포넌트", () => {
    it("미승인 사용자의 단가는 '승인 후 공개'로 마스킹된다 (신상마켓/마켓봄)", () => {
      const htmlHidden = renderToStaticMarkup(<PriceText amount={50000} hidden={true} />);
      expect(htmlHidden).toContain("승인 후 공개");
      expect(htmlHidden).toContain("badge");

      const htmlNull = renderToStaticMarkup(<PriceText amount={null} />);
      expect(htmlNull).toContain("승인 후 공개");

      const htmlVisible = renderToStaticMarkup(<PriceText amount={50000} hidden={false} />);
      expect(htmlVisible).toContain("50,000원");
      expect(htmlVisible).not.toContain("승인 후 공개");
    });

    it("상태 배지가 디자인 토큰 클래스와 연계된다", () => {
      const pendingHtml = renderToStaticMarkup(<StatusBadge status="PENDING" label="대기" />);
      expect(pendingHtml).toContain("st-PENDING");

      const approvedHtml = renderToStaticMarkup(<StatusBadge status="APPROVED" label="승인" />);
      expect(approvedHtml).toContain("st-APPROVED");

      const rejectedHtml = renderToStaticMarkup(<StatusBadge status="CANCELLED" label="취소" />);
      expect(rejectedHtml).toContain("st-REJECTED");
    });

    it("빈 상태는 명확한 안내 문구를 제공한다", () => {
      const emptyHtml = renderToStaticMarkup(<EmptyState message="내역이 없습니다" />);
      expect(emptyHtml).toContain("내역이 없습니다");
      expect(emptyHtml).toContain("empty");
    });
  });

  describe("5. 화면별 B2B UX 흐름 검증 (SparkLayer, 마켓봄, 신상마켓, 미스미)", () => {
    it("홈 화면은 상품 탐색·견적·주문 3단계 업무 안내를 제공한다 (Design.md §5)", async () => {
      const { default: Home } = await import("@/app/page");
      const html = renderToStaticMarkup(await Home());
      expect(html).toContain("기업 전용 주문·견적 플랫폼");
      expect(html).toContain("상품 탐색");
      expect(html).toContain("견적 요청");
      expect(html).toContain("발주");
      expect(html).toContain("b2b-step-card");
    });

    it("관리자 공통 레이아웃은 224px 사이드 내비게이션을 렌더링한다", async () => {
      const { default: AdminLayout } = await import("@/app/admin/layout");
      const html = renderToStaticMarkup(
        await AdminLayout({ children: <div id="test-child">관리자 콘텐츠</div> })
      );
      expect(html).toContain("admin-layout");
      expect(html).toContain("admin-sidebar");
      expect(html).toContain("admin-content");
      expect(html).toContain("가입 승인 관리");
      expect(html).toContain("견적 요청 관리");
      expect(html).toContain("주문 관리");
      expect(html).toContain("송장 일괄 등록");
      expect(html).toContain("1:1 문의");
      expect(html).toContain("대량 업로드");
      expect(html).toContain("매출·미수금");
      expect(html).toContain("관리자 콘텐츠");
    });

    it("관리자 사이드바는 RBAC 역할에 따라 메뉴를 필터링한다 (회계담당자)", async () => {
      const { requireAdmin } = await import("@/lib/session");
      vi.mocked(requireAdmin).mockResolvedValueOnce({
        id: "admin-acct",
        email: "acct@example.com",
        status: "ACTIVE",
        role: "ACCOUNTANT",
        name: "정산담당",
        accountId: "acc-1",
      });
      const { default: AdminLayout } = await import("@/app/admin/layout");
      const html = renderToStaticMarkup(
        await AdminLayout({ children: <div>정산 대시보드</div> })
      );
      // ACCOUNTANT has access to analytics, orders/payments, but NOT members or quotes
      expect(html).toContain("매출·미수금");
      expect(html).toContain("주문 관리");
      expect(html).not.toContain("가입 승인 관리");
      expect(html).not.toContain("견적 요청 관리");
    });

    it("입력 필드 테두리는 Design.md §3 기준에 맞춰 ink-3 대비를 만족한다", () => {
      expect(css).toMatch(/\.form input\s*\{[^}]*border:\s*1px\s+solid\s+var\(--ink-3\)/i);
      expect(css).toMatch(/\.table input\[type="number"\]\s*\{[^}]*border:\s*1px\s+solid\s+var\(--ink-3\)/i);
    });

    it("모바일 hero 제목(32px)은 기본 hero 제목(48px)의 캐스케이드 오버라이드를 방지한다", () => {
      const hero48Index = css.indexOf(".hero h1 { font-size: 48px;");
      const hero32Index = css.indexOf(".hero h1 { font-size: 32px;");
      expect(hero48Index).toBeGreaterThan(-1);
      expect(hero32Index).toBeGreaterThan(-1);
      // 32px (mobile) must appear after 48px (desktop default) so it takes effect in media query
      expect(hero32Index).toBeGreaterThan(hero48Index);
    });

    it("모바일 반응형 기준은 Design.md §6 기준(767px 이하)을 준수한다", () => {
      expect(css).toMatch(/@media\s*\(\s*max-width:\s*767px\s*\)/i);
    });

    it("회원가입 양식은 사업자등록증 첨부를 필수로 요구한다 (신상마켓/위시켓 공고)", async () => {
      const { default: SignupPage } = await import("@/app/signup/page");
      const html = renderToStaticMarkup(<SignupPage />);
      expect(html).toMatch(/<input[^>]*required[^>]*name="businessLicense"|<input[^>]*name="businessLicense"[^>]*required/);
    });

    it("한국 표준시(KST) 포맷터는 UTC 기준 시간 왜곡을 방지한다", async () => {
      const { formatKSTDateTime, formatKSTDate } = await import("@/lib/format-date");
      // UTC 2026-09-30 00:30 is KST 2026-09-30 09:30
      const utcDate = new Date("2026-09-30T00:30:00Z");
      expect(formatKSTDateTime(utcDate)).toContain("2026-09-30");
      expect(formatKSTDateTime(utcDate)).toContain("09:30");
      expect(formatKSTDate(utcDate)).toBe("2026-09-30");
    });

    it("테이블 래퍼(.table-wrap)는 가로 스크롤을 보장한다", () => {
      expect(css).toMatch(/\.table-wrap\s*\{[^}]*overflow-x:\s*auto/i);
      expect(css).toMatch(/\.table-wrap\s*\{[^}]*width:\s*100%/i);
    });
  });
});
