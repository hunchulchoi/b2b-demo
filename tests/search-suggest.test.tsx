import { readFileSync } from "node:fs";
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { createDb } from "@/db";
import { products } from "@/db/schema";
import { indexProduct } from "@/lib/search";
import { GET as suggestGet } from "@/app/api/search/suggest/route";
import { Highlight } from "@/components/ui";
import ProductsPage from "@/app/products/page";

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

describe("GET /api/search/suggest 자동완성", () => {
  it("접두어/부분 일치하는 상품명·SKU를 반환한다", async () => {
    const u = uniq();
    const [p] = await db
      .insert(products)
      .values({
        sku: `SUG-${u}`,
        name: `자동완성볼트 ${u}`,
        basePrice: 1000,
        moq: 1,
        orderMultiple: 1,
      })
      .returning();
    await indexProduct(db, {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      category: "테스트",
    });
    const res = await suggestGet(
      new NextRequest(`http://localhost/api/search/suggest?q=${encodeURIComponent(`자동완성볼트`)}`),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.suggestions.length).toBeGreaterThan(0);
    expect(data.suggestions.some((s: { name: string }) => s.name.includes("자동완성볼트"))).toBe(true);
  });

  it("빈 쿼리는 빈 배열을 반환한다", async () => {
    const res = await suggestGet(new NextRequest("http://localhost/api/search/suggest?q="));
    const data = await res.json();
    expect(data.suggestions).toEqual([]);
  });

  it("결과는 최대 8건으로 제한된다", async () => {
    const res = await suggestGet(new NextRequest("http://localhost/api/search/suggest?q=%EB%B3%BC%ED%8A%B8"));
    const data = await res.json();
    expect(data.suggestions.length).toBeLessThanOrEqual(8);
  });
});

describe("Highlight 하이라이트", () => {
  it("검색어와 일치하는 부분을 mark로 감싼다", () => {
    const html = renderToStaticMarkup(<Highlight text="스테인리스 육각볼트 M8" query="볼트" />);
    expect(html).toContain("<mark>");
    expect(html).toContain("볼트</mark>");
  });

  it("대소문자를 무시하고 매칭한다", () => {
    const html = renderToStaticMarkup(<Highlight text="CV 케이블 2.5sq" query="cv" />);
    expect(html).toContain(">CV</mark>");
  });

  it("쿼리가 없거나 불일치하면 원문을 그대로 렌더링한다", () => {
    const html = renderToStaticMarkup(<Highlight text="너트" query="" />);
    expect(html).not.toContain("<mark>");
    expect(html).toContain("너트");
  });
});

describe("상품 페이지 검색 UX", () => {
  it("검색창이 자동완성 combobox로 렌더링된다", async () => {
    const html = renderToStaticMarkup(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (ProductsPage as any)({ searchParams: Promise.resolve({}) }),
    );
    expect(html).toContain('role="combobox"');
    expect(html).toContain("search-suggest");
  });

  it("검색 입력이 자동완성 래퍼(div) 너비를 채우도록 CSS가 정의되어 있다", () => {
    // input이 flex:1 래퍼 안에 중첩되어 있어 flex 아이템이 아니므로 width:100%가 필요하다
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf-8");
    expect(css).toMatch(/\.search-bar\s+input\s*\{[^}]*width:\s*100%/);
    // 래퍼는 flex 아이템이므로 좁은 컨테이너에서 줄어들 수 있어야 한다
    expect(css).toMatch(/\.search-bar\s*>\s*div\s*\{[^}]*min-width:\s*0/);
  });

  it("검색 버튼이 입력 높이에 맞춰 늘어나도록 CSS가 정의되어 있다", () => {
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf-8");
    // stretch로 버튼이 항상 입력과 같은 높이가 되게 한다
    expect(css).toMatch(/\.product-search\s*\{[^}]*align-items:\s*stretch/);
    // .btn 기본 패딩을 덮어쓰려면 클래스 선택자가 필요하다
    expect(css).toMatch(/\.product-search\s*>\s*\.btn\s*\{[^}]*padding-inline:\s*24px/);
  });

  it("검색 버튼은 sm이 아닌 기본 btn 크기와 submit 타입이다", async () => {
    // sm(36px/13px)이면 입력(52px/15px)과 크기·폰트가 어긋난다
    const html = renderToStaticMarkup(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (ProductsPage as any)({ searchParams: Promise.resolve({}) }),
    );
    expect(html).toMatch(/<button[^>]*class="btn"/);
    expect(html).toContain('type="submit"');
  });

  it("자동완성 제안의 긴 상품명이 말줄임 처리된다", () => {
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf-8");
    const block =
      css.match(/\.search-suggest\s+li\s*>\s*span:first-child\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(block).toContain("white-space: nowrap");
    expect(block).toContain("text-overflow: ellipsis");
    expect(block).toContain("overflow: hidden");
    expect(css).toMatch(/\.search-suggest\s+li\s+\.muted\s*\{[^}]*flex-shrink:\s*0/);
  });

  it("모바일에서 검색 입력이 iOS 자동확대를 방지하는 16px 이상이다", () => {
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf-8");
    const mobile = css.slice(css.indexOf("@media (max-width: 640px)"));
    expect(mobile).toMatch(/\.product-search\s+input\s*\{[^}]*font-size:\s*16px/);
    expect(mobile).toMatch(/\.product-search\s+input\s*\{[^}]*min-height:\s*48px/);
    expect(mobile).toMatch(/\.product-search\s*>\s*\.btn\s*\{[^}]*padding-inline:\s*14px/);
  });

  it("검색 결과의 상품명에 검색어 하이라이트가 적용된다", async () => {
    const html = renderToStaticMarkup(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (ProductsPage as any)({ searchParams: Promise.resolve({ q: "볼트" }) }),
    );
    expect(html).toContain("<mark>");
    expect(html).toContain("볼트</mark>");
  });
});
