import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DataGrid } from "@/components/ui";
import QuickOrderTable from "@/app/quick-order/quick-order-table";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

describe("모바일 상품·퀵오더 카드", () => {
  it("래퍼 안 SKU·금액도 셀 표시값으로 정렬한다", () => {
    const rows = [
      { key: "a", cells: [<span>AC-001</span>, <span>900원</span>] },
      { key: "z", cells: [<span>ZZ-002</span>, <span>12,000원</span>] },
    ];
    for (const col of [0, 1]) {
      const html = renderToStaticMarkup(<DataGrid mobileCards cols={["SKU", "금액"]} rows={rows} defaultSort={{ col, desc: true }} />);
      expect(html.indexOf("ZZ-002")).toBeLessThan(html.indexOf("AC-001"));
    }
  });
  it("옵트인 그리드에 각 셀 라벨을 제공하고 정렬·에러를 보존한다", () => {
    const html = renderToStaticMarkup(<DataGrid mobileCards cols={["품명", { label: "수량", num: true }, null]} rows={[{ key: "p", cells: ["볼트", <input type="number" aria-label="볼트 주문 수량" />, "MOQ 100"], error: true }]} />);
    expect(html).toContain("dtgrid-mobile-cards");
    expect(html).toContain('data-label="품명"');
    expect(html).toContain('data-label="수량"');
    expect(html).toContain('data-label=""');
    expect(html).toContain("dtgrid-sort");
    expect(html).toContain("row-error");
    expect((html.match(/type="number"/g) ?? []).length).toBe(1);
  });

  it("기존 그리드는 카드 전환 대상에서 제외한다", () => {
    const html = renderToStaticMarkup(<DataGrid cols={["품명"]} rows={[{ key: "p", cells: ["볼트"] }]} />);
    expect(html).not.toContain("dtgrid-mobile-cards");
  });

  it("퀵오더는 수량·금액을 같은 카드에 한 번씩 렌더링한다", () => {
    const html = renderToStaticMarkup(<QuickOrderTable products={[{ id: "p", sku: "BOLT", name: "육각볼트", unit: "EA", price: 120, moq: 100, orderMultiple: 50 }]} />);
    expect(html).toContain("dtgrid-mobile-cards");
    expect(html).toContain('data-label="수량"');
    expect(html).toContain('data-label="금액"');
    expect(html).toContain('aria-label="육각볼트 주문 수량"');
    expect((html.match(/type="number"/g) ?? []).length).toBe(1);
    expect(html).toContain("선택 품목 일괄 담기");
    expect(html).toContain('<span class="commerce-product-name">육각볼트</span>');
  });
});
