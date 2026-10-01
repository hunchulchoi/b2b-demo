import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Home from "@/app/page";

vi.mock("@/lib/session", () => ({
  getSession: vi.fn(async () => null),
  isAdmin: vi.fn(() => false),
}));

describe("B2B 표준 업무 흐름 인포그래픽 (홈 화면 UX 고도화)", () => {
  it("B2B 업무 흐름 안내 영역에 인포그래픽 컨테이너 및 시맨틱 레이아웃(ol/li, h3)이 렌더링된다", async () => {
    const html = renderToStaticMarkup(await Home());
    expect(html).toContain("b2b-infographic-wrap");
    expect(html).toContain('id="b2b-workflow-heading"');
    expect(html).toContain('aria-labelledby="b2b-workflow-heading"');
    expect(html).toContain("<ol");
    expect(html).toContain("<li class=\"b2b-step-card");
    expect(html).toContain("<h3 class=\"b2b-step-title\"");
    expect(html).toContain("B2B 표준 업무 흐름 안내");
  });

  it("각 단계별 인포그래픽 시각 아이콘(b2b-step-icon)과 프로세스 커넥터(b2b-step-connector)가 렌더링된다", async () => {
    const html = renderToStaticMarkup(await Home());
    expect(html).toContain("b2b-step-icon accent");
    expect(html).toContain("b2b-step-icon warn");
    expect(html).toContain("b2b-step-icon ok");
    expect(html).toContain('class="b2b-step-connector" aria-hidden="true"');
  });

  it("각 단계에 B2B 엔터프라이즈 업무 규칙 칩(b2b-step-chips)이 포함된다", async () => {
    const html = renderToStaticMarkup(await Home());
    expect(html).toContain("b2b-step-chips");
    expect(html).toContain("1:1 계약 특단가");
    expect(html).toContain("MOQ/배수 자동검증");
    expect(html).toContain("불변 단가 스냅샷");
    expect(html).toContain("택배사 송장 배송조회");
  });

  it("하단에 엔드투엔드 B2B 무역 파이프라인 리본이 올바른 순서, 일러스트 아이콘 및 a11y 속성으로 렌더링된다", async () => {
    const html = renderToStaticMarkup(await Home());
    expect(html).toContain('class="b2b-pipeline-ribbon"');
    expect(html).toContain('aria-label="B2B 거래 단계 파이프라인"');
    expect(html).toContain('class="b2b-pipeline-node-icon"');
    expect((html.match(/b2b-pipeline-node-icon/g) ?? []).length).toBe(5);

    const p1 = html.indexOf("기업 승인");
    const p2 = html.indexOf("단가 엔진");
    const p3 = html.indexOf("대량/RFQ");
    const p4 = html.indexOf("주문 결제");
    const p5 = html.indexOf("송장 추적");

    expect(p1).toBeGreaterThan(-1);
    expect(p2).toBeGreaterThan(p1);
    expect(p3).toBeGreaterThan(p2);
    expect(p4).toBeGreaterThan(p3);
    expect(p5).toBeGreaterThan(p4);
  });

  it("카드 상단 영어 설명(CLOSED MALL ACCESS 등)이 제거되고 한국어 친화적으로 렌더링된다", async () => {
    const html = renderToStaticMarkup(await Home());
    expect(html).not.toContain("CLOSED MALL ACCESS");
    expect(html).not.toContain("BULK ORDER");
    expect(html).not.toContain("IMMUTABLE CONTRACT");
    expect(html).not.toContain("B2B STANDARD WORKFLOW");
  });

  it("각 단계별 CTA가 명확한 목적지(상품목록, 퀵오더, 견적서, 주문배송조회)로 연결된다", async () => {
    const html = renderToStaticMarkup(await Home());
    expect(html).toContain('href="/products"');
    expect(html).toContain('href="/quotes"');
    expect(html).toContain('href="/orders"');
  });

  it("로그인 세션에 따라 퀵오더 및 히어로 CTA가 적절히 분기된다", async () => {
    const { getSession } = await import("@/lib/session");
    // 게스트 상태
    vi.mocked(getSession).mockResolvedValueOnce(null);
    const guestHtml = renderToStaticMarkup(await Home());
    expect(guestHtml).toContain('href="/login"');

    // 로그인 상태
    vi.mocked(getSession).mockResolvedValueOnce({
      memberId: "m1",
      email: "buyer@demo.com",
      role: "BUYER",
      status: "APPROVED",
      accountId: "acc1",
      accountStatus: "APPROVED",
      accountName: "데모상사",
    } as any);
    const authHtml = renderToStaticMarkup(await Home());
    expect(authHtml).toContain('href="/quick-order"');
  });
});

