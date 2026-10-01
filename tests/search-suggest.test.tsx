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

  it("검색 결과의 상품명에 검색어 하이라이트가 적용된다", async () => {
    const html = renderToStaticMarkup(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (ProductsPage as any)({ searchParams: Promise.resolve({ q: "볼트" }) }),
    );
    expect(html).toContain("<mark>");
    expect(html).toContain("볼트</mark>");
  });
});
