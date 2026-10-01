import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
const { findMany, viewer, prices } = vi.hoisted(() => ({ findMany: vi.fn(), viewer: vi.fn(), prices: vi.fn() }));
vi.mock("@/db", () => ({ createDb: () => ({ query: { products: { findMany } } }) }));
vi.mock("@/lib/viewer", () => ({ currentViewer: viewer }));
vi.mock("@/lib/pricing-batch", () => ({ resolvePrices: prices }));
vi.mock("@/lib/search", () => ({ searchProducts: vi.fn() }));
const skus = ["FST-M8-30", "FST-NUT-M8", "ELC-CBL-25", "ELC-BRK-20A", "PKG-BOX-M", "PKG-TAPE-48", "PKG-LABEL-A7"];
describe("데모 상품 이미지", () => {
  it("7종별 이미지와 미등록 SKU 기본 이미지를 로컬에서 제공한다", async () => {
    const { getProductImage } = await import("@/lib/product-images");
    const paths = skus.map(getProductImage);
    expect(new Set(paths).size).toBe(7);
    paths.push(getProductImage("UNKNOWN"));
    expect(getProductImage("toString")).toBe(getProductImage("UNKNOWN"));
    expect(getProductImage("__proto__")).toBe(getProductImage("UNKNOWN"));
    for (const path of paths) {
      expect(path).toMatch(/^\/images\/products\/[a-z-]+\.svg$/);
      const svg = readFileSync(`public${path}`, "utf8");
      expect(svg).toContain('viewBox="0 0 240 180"');
      expect(svg).not.toMatch(/<script|<foreignObject|href=/i);
    }
  });
  it.each([false, true])("상품명과 이미지를 표시하며 단가 권한을 유지한다 (승인: %s)", async (approved) => {
    findMany.mockResolvedValue([{ id: "p1", sku: skus[0], name: "육각볼트", unit: "EA", basePrice: 120, moq: 100, orderMultiple: 50, status: "ACTIVE" }]);
    viewer.mockResolvedValue({ role: approved ? "BUYER" : null, memberStatus: approved ? "APPROVED" : null, accountStatus: approved ? "APPROVED" : null, memberId: approved ? "m1" : null, accountId: approved ? "a1" : null });
    prices.mockResolvedValue(new Map([["p1", { price: 99, source: "BASE" }]]));
    const { default: ProductsPage } = await import("@/app/products/page");
    const html = renderToStaticMarkup(await ProductsPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain('src="/images/products/bolt.svg"');
    expect(html).toContain('alt="육각볼트 데모 이미지"');
    expect(html).toContain("데모 이미지");
    expect(html.includes("99원")).toBe(approved);
    expect(html.includes("승인 후 공개")).toBe(!approved);
  });
});
