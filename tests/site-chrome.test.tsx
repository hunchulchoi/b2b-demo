import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
vi.mock("@/lib/session", () => ({ getSession: vi.fn(async () => null), isAdmin: vi.fn(() => false), clearSessionCookie: vi.fn() }));
describe("공통 헤더·푸터·데모 안내", () => {
  it("헤더는 데모 표시와 이름 있는 주요 내비게이션을 제공한다", async () => {
    const { default: Nav } = await import("@/components/nav");
    const html = renderToStaticMarkup(await Nav());
    expect(html).toContain('aria-label="주요 메뉴"');
    expect(html).toContain("DEMO");
    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/signup"');
  });
  it("푸터에 브랜드, 주요 링크, 개발용 데모 안내가 표시된다", async () => {
    const { default: Footer } = await import("@/components/footer");
    const html = renderToStaticMarkup(<Footer />);
    expect(html).toContain("<footer");
    // docs/site-chrome.md: 옅은 파란 푸터 배경에는 기본 로고를 사용한다.
    expect(html).toContain('src="/brand/logo.svg"');
    expect(html).toContain("개발용 데모 페이지입니다");
    for (const route of ["/", "/products", "/support", "/login"]) expect(html).toContain(`href="${route}"`);
    expect(html).not.toContain('href="#"');
  });
  it("안내 팝업은 제목·설명·닫기 및 이 탭에서 숨기기 동작을 제공한다", async () => {
    const { default: DemoNotice } = await import("@/components/demo-notice");
    const html = renderToStaticMarkup(<DemoNotice />);
    expect(html).toContain("<dialog");
    expect(html).toContain('aria-labelledby="demo-notice-title"');
    expect(html).toContain('aria-describedby="demo-notice-description"');
    expect(html).toContain("개발용 데모 페이지입니다");
    expect(html).toContain('aria-label="데모 안내 닫기"');
    expect(html).toContain("이 탭에서 다시 보지 않기");
    expect(html).toContain('method="dialog"');
    expect(html).not.toMatch(/<dialog[^>]* open/);
  });
  it("루트 레이아웃에 헤더·본문·푸터·팝업이 함께 연결된다", () => {
    const src = readFileSync("app/layout.tsx", "utf8");
    expect(src).toContain("<Footer />");
    expect(src).toContain("<DemoNotice />");
    expect(src).toContain('className="site-content"');
  });
});
