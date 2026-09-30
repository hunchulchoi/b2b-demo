import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { getSession, isAdmin } from "@/lib/session";

vi.mock("@/lib/session", () => ({
  getSession: vi.fn(async () => null),
  isAdmin: vi.fn(() => false),
  clearSessionCookie: vi.fn(),
}));

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url));

describe("브랜드 자산", () => {
  it("확대 가능한 로고와 파비콘은 외부 리소스 없이 표시된다", () => {
    for (const path of ["public/brand/logo.svg", "public/brand/logo-inverse.svg", "app/icon.svg"]) {
      const svg = read(path).toString();
      expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(svg).toMatch(/viewBox="0 0 \d+ \d+"/);
      expect(svg).not.toMatch(/<script|<foreignObject|<image|<text|href=/i);
    }
  });

  it("파비콘은 16px와 32px PNG 폴백을 포함한다", async () => {
    const ico = read("app/favicon.ico");
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBe(2);
    for (const [index, size] of [16, 32].entries()) {
      const entry = 6 + index * 16;
      expect(ico[entry]).toBe(size);
      expect(ico[entry + 1]).toBe(size);
      const length = ico.readUInt32LE(entry + 8);
      const offset = ico.readUInt32LE(entry + 12);
      expect(ico.subarray(offset, offset + 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect(offset + length).toBeLessThanOrEqual(ico.length);
      const { data, info } = await sharp(ico.subarray(offset, offset + length)).raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height]).toEqual([size, size]);
      expect(data.length).toBe(size * size * info.channels);
    }
  });

  it("터치 아이콘은 180px 정사각형이다", async () => {
    const { data, info } = await sharp(read("app/apple-icon.png")).raw().toBuffer({ resolveWithObject: true });
    expect(info.width).toBe(180);
    expect(info.height).toBe(180);
    expect(data.length).toBe(180 * 180 * info.channels);
  });

  it("헤더 로고 링크는 홈 이동과 접근 가능한 이름을 제공한다", async () => {
    vi.mocked(getSession).mockResolvedValueOnce(null);
    const { default: Nav } = await import("@/components/nav");
    const html = renderToStaticMarkup(await Nav());
    expect(html).toMatch(/<a[^>]*aria-label="B2B-DEMO 홈"[^>]*>/);
    expect(html).toContain('href="/"');
    expect(html).toContain('src="/brand/logo.svg"');
    expect(html).toMatch(/<img[^>]*alt=""/);
    expect(html).toContain('href="/products"');
    expect(html).toContain('href="/support"');
    expect(html).toContain('href="/login"');
  });

  it.each([false, true])("로그인 사용자 메뉴와 관리자 권한을 보존한다 (관리자: %s)", async (admin) => {
    vi.mocked(getSession).mockResolvedValueOnce({
      id: "test", email: "brand@example.test", name: "담당자",
      role: admin ? "SUPER_ADMIN" : "BUYER", status: "APPROVED", accountId: "test-account",
    });
    vi.mocked(isAdmin).mockReturnValueOnce(admin);
    const { default: Nav } = await import("@/components/nav");
    const html = renderToStaticMarkup(await Nav());
    for (const route of ["/quick-order", "/cart", "/orders", "/quotes"]) {
      expect(html).toContain(`href="${route}"`);
    }
    expect(html.includes('href="/admin"')).toBe(admin);
    expect(html).toContain("로그아웃");
    expect(html).not.toContain('href="/login"');
  });

  it("좁은 화면에서는 헤더 줄바꿈과 메뉴 내부 스크롤을 허용한다", () => {
    const css = read("app/globals.css").toString();
    const mobile = css.slice(css.indexOf("@media (max-width: 720px)"), css.indexOf("/* ── Hero"));
    expect(mobile).toMatch(/\.gnb-inner\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(mobile).toMatch(/\.gnb-inner\s*\{[^}]*height:\s*auto/);
    expect(mobile).toMatch(/\.gnb-nav\s*\{[^}]*overflow-x:\s*auto/);
    expect(mobile).toMatch(/\.gnb-nav\s*\{[^}]*flex-basis:\s*100%/);
    expect(css).toMatch(/\.logo\s*\{[^}]*min-height:\s*44px/);
  });
});
