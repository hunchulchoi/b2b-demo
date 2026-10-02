import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { createDb } from "@/db";
import { accounts, members, orders } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { getSession } from "@/lib/session";
import { DataGrid, PriceText } from "@/components/ui";
import ProductsPage from "@/app/products/page";
import OrdersPage from "@/app/orders/page";
import QuickOrderTable from "@/app/quick-order/quick-order-table";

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
const appDir = fileURLToPath(new URL("../app", import.meta.url));

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(tsx|ts)$/.test(p)) yield p;
  }
}

describe("DataGrid (TanStack 데이터 그리드)", () => {
  it("role=grid/row/columnheader/gridcell 마크업을 렌더링한다", () => {
    const html = renderToStaticMarkup(
      <DataGrid
        cols={["이름", "수량"]}
        rows={[{ key: "r1", cells: ["볼트", "100 EA"] }]}
      />,
    );
    expect(html).toContain('role="grid"');
    expect(html).toContain('role="columnheader"');
    expect(html).toContain('role="row"');
    expect(html).toContain('role="gridcell"');
    expect(html).toContain("이름");
    expect(html).toContain("볼트");
  });

  it("라벨이 있는 컬럼은 정렬 버튼을 렌더링한다", () => {
    const html = renderToStaticMarkup(
      <DataGrid
        cols={["이름", null]}
        rows={[{ key: "r", cells: ["볼트", "액션"] }]}
      />,
    );
    expect(html).toContain('class="dtgrid-sort"');
    // 라벨 없는 액션 열은 정렬 버튼 없음
    expect((html.match(/class="dtgrid-sort"/g) ?? []).length).toBe(1);
  });

  it("defaultSort로 지정한 컬럼 기준 정렬된 행 순서를 렌더링한다", () => {
    const html = renderToStaticMarkup(
      <DataGrid
        cols={["품명", "금액"]}
        defaultSort={{ col: 1, desc: true }}
        rows={[
          { key: "low", cells: ["너트", "9,000원"], sort: [null, 9000] },
          { key: "high", cells: ["볼트", "12,000원"], sort: [null, 12000] },
        ]}
      />,
    );
    expect(html.indexOf("12,000원")).toBeLessThan(html.indexOf("9,000원"));
    expect(html.indexOf("볼트")).toBeLessThan(html.indexOf("너트"));
  });

  it("sort 값이 없으면 셀 문자열의 숫자를 자동 추출해 정렬한다", () => {
    const html = renderToStaticMarkup(
      <DataGrid
        cols={["금액"]}
        defaultSort={{ col: 0, desc: true }}
        rows={[
          { key: "a", cells: ["1,000원"] },
          { key: "b", cells: ["25,000원"] },
          { key: "c", cells: ["300원"] },
        ]}
      />,
    );
    expect(html.indexOf("25,000원")).toBeLessThan(html.indexOf("1,000원"));
    expect(html.indexOf("1,000원")).toBeLessThan(html.indexOf("300원"));
  });

  it("혼합 문자열은 숫자 추출 없이 사전식 정렬한다", () => {
    const html = renderToStaticMarkup(
      <DataGrid
        cols={["SKU"]}
        defaultSort={{ col: 0 }}
        rows={[
          { key: "b", cells: ["M9 너트"] },
          { key: "a", cells: ["FST 볼트"] },
          { key: "c", cells: ["PKG 박스"] },
        ]}
      />,
    );
    // 숫자 추출 시 "M9 너트"→9가 되어 오정렬 — 사전식(FST<M9<PKG) 순서여야 함
    expect(html.indexOf("FST 볼트")).toBeLessThan(html.indexOf("M9 너트"));
    expect(html.indexOf("M9 너트")).toBeLessThan(html.indexOf("PKG 박스"));
  });

  it("라벨·값 모두 없는 셀은 빈 gridcell로 렌더링한다", () => {
    const html = renderToStaticMarkup(
      <DataGrid
        cols={["이름", null]}
        rows={[{ key: "r", cells: ["볼트", null] }]}
      />,
    );
    expect((html.match(/role="gridcell"/g) ?? []).length).toBe(2);
  });

  it("rows가 비어 있으면 EmptyState를 렌더링한다", () => {
    const html = renderToStaticMarkup(<DataGrid cols={["이름"]} rows={[]} />);
    expect(html).toContain('class="empty"');
    expect(html).not.toContain('role="grid"');
  });

  it("error 행은 row-error 클래스와 aria-invalid를 갖는다", () => {
    const html = renderToStaticMarkup(
      <DataGrid cols={["SKU"]} rows={[{ key: "e", cells: ["BAD"], error: true }]} />,
    );
    expect(html).toContain("row-error");
    expect(html).toContain('aria-invalid="true"');
  });
});

describe("테이블 → 그리드 전환", () => {
  it("app/ 내 페이지에 table 요소/클래스 사용이 없다", () => {
    const offenders: string[] = [];
    const tablePattern = /className\s*=\s*[{"'`]\s*["'`]?table\b|<table[\s>]/;
    for (const file of walk(appDir)) {
      const src = readFileSync(file, "utf-8");
      if (tablePattern.test(src)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  it("숫자 컬럼만 우측 정렬 클래스를 받는다", () => {
    const html = renderToStaticMarkup(
      <DataGrid
        cols={["SKU", "MOQ", "입력"]}
        rows={[
          { key: "r1", cells: ["AC-0001", <span key="a" className="num">10</span>, <input key="b" type="number" />] },
          { key: "r2", cells: ["AC-0002", <span key="c" className="num">20</span>, <input key="d" type="number" />] },
        ]}
      />,
    );
    const thead = html.slice(html.indexOf("dtgrid-thead"), html.indexOf("dtgrid-tbody"));
    const ths = thead.split('role="columnheader"').slice(1);
    expect(ths[0]).not.toContain("dtgrid-num");
    expect(ths[1]).toContain("dtgrid-num");
    expect(ths[2]).toContain("dtgrid-num");
  });

  it("금액·수량 텍스트는 숫자 컬럼으로, 날짜·코드는 아니다", () => {
    const html = renderToStaticMarkup(
      <DataGrid
        cols={["합계", "수량", "주문일", "사업자번호"]}
        rows={[
          { key: "r1", cells: ["12,000원", "10 EA", "2026-10-02", "123-45-67890"] },
          { key: "r2", cells: [<span key="p" className="num">3,400원</span>, "-", "2026-10-01", "123-45-67891"] },
        ]}
      />,
    );
    const thead = html.slice(html.indexOf("dtgrid-thead"), html.indexOf("dtgrid-tbody"));
    const ths = thead.split('role="columnheader"').slice(1);
    expect(ths[0]).toContain("dtgrid-num");
    expect(ths[1]).toContain("dtgrid-num");
    expect(ths[2]).not.toContain("dtgrid-num");
    expect(ths[3]).not.toContain("dtgrid-num");
  });

  it("자유 단위·음수·래퍼 안 number input도 숫자로 판정한다", () => {
    const html = renderToStaticMarkup(
      <DataGrid
        cols={["중량", "할인율", "수량입력"]}
        rows={[
          { key: "r1", cells: ["3 KG", "-10%", <div key="w"><input type="number" /></div>] },
          { key: "r2", cells: ["5 BOX", "-5%", <div key="x"><input type="number" /></div>] },
        ]}
      />,
    );
    const thead = html.slice(html.indexOf("dtgrid-thead"), html.indexOf("dtgrid-tbody"));
    const ths = thead.split('role="columnheader"').slice(1);
    expect(ths[0]).toContain("dtgrid-num");
    expect(ths[1]).toContain("dtgrid-num");
    expect(ths[2]).toContain("dtgrid-num");
  });

  it("num 옵션으로 감지를 명시한다 — 불투명 셀 강제, 순수 숫자 식별자 제외", () => {
    const html = renderToStaticMarkup(
      <DataGrid
        cols={[{ label: "단가", num: true }, { label: "사업자번호", num: false }, "수량"]}
        rows={[
          { key: "r", cells: [<PriceText key="p" amount={12000} />, "1234567890", "5"] },
        ]}
      />,
    );
    const thead = html.slice(html.indexOf("dtgrid-thead"), html.indexOf("dtgrid-tbody"));
    const ths = thead.split('role="columnheader"').slice(1);
    expect(ths[0]).toContain("dtgrid-num");
    expect(ths[1]).not.toContain("dtgrid-num");
    expect(ths[2]).toContain("dtgrid-num");
    // 본문 셀도 동일하게 정렬 클래스를 받는다
    expect(html).toContain('class="dtgrid-td dtgrid-num"');
  });

  it("숫자 셀 우측 정렬 CSS가 정의되어 있다", () => {
    const css = readFileSync(join(appDir, "globals.css"), "utf-8");
    expect(css).toMatch(/\.dtgrid-td\.dtgrid-num\s*\{[^}]*justify-content:\s*flex-end/);
    expect(css).toMatch(/\.dtgrid-th\.dtgrid-num/);
  });

  it("globals.css에 .dtgrid 그리드 스타일이 정의되어 있다", () => {
    const css = readFileSync(join(appDir, "globals.css"), "utf-8");
    expect(css).toMatch(/\.dtgrid\s*\{/);
    expect(css).toMatch(/\.dtgrid-th/);
    expect(css).toMatch(/\.dtgrid-td/);
  });

  it("짝수 표시 행에 dtgrid-stripe 클래스가 붙는다", () => {
    // nth-child 대신 표시 인덱스 클래스 — 정렬·비행 요소 섞임에도 교대 유지
    const html = renderToStaticMarkup(
      <DataGrid
        cols={["이름", "수량"]}
        rows={[1, 2, 3, 4].map((n) => ({ key: `r${n}`, cells: [`상품${n}`, `${n} EA`] }))}
      />,
    );
    expect(html.match(/dtgrid-stripe/g)?.length).toBe(2);
    const rows = html.split('role="row"').slice(2); // thead 제외
    expect(rows[0]).not.toContain("dtgrid-stripe");
    expect(rows[1]).toContain("dtgrid-stripe");
  });

  it("스트라이프가 적용되고 hover·error 행이 스트라이프를 덮어쓴다", () => {
    const css = readFileSync(join(appDir, "globals.css"), "utf-8");
    // 행 상태 색상은 디자인 토큰으로 정의한다
    expect(css).toMatch(/--row-stripe:\s*#[0-9a-fA-F]{6}/);
    expect(css).toMatch(/--row-hover:\s*#[0-9a-fA-F]{6}/);
    expect(css).toMatch(/--row-error-hover:\s*#[0-9a-fA-F]{6}/);
    expect(css).toMatch(
      /\.dtgrid-tbody\s+\.dtgrid-tr\.dtgrid-stripe\s+\.dtgrid-td\s*\{[^}]*background:\s*var\(--row-stripe\)/,
    );
    // 모두 (0,4,0)로 동일하므로 선언 순서가 cascade를 결정: stripe < hover < error
    const stripeIdx = css.indexOf(".dtgrid-tr.dtgrid-stripe .dtgrid-td");
    const hoverIdx = css.indexOf(".dtgrid-tr:hover .dtgrid-td");
    const errorIdx = css.indexOf(".dtgrid-tbody .dtgrid-tr.row-error .dtgrid-td");
    expect(stripeIdx).toBeGreaterThan(-1);
    expect(hoverIdx).toBeGreaterThan(stripeIdx);
    expect(errorIdx).toBeGreaterThan(hoverIdx);
    // error 행도 hover 피드백이 있어야 한다 (5클래스로 항상 우선)
    expect(css).toMatch(
      /\.dtgrid-tbody\s+\.dtgrid-tr\.row-error:hover\s+\.dtgrid-td\s*\{[^}]*background:\s*var\(--row-error-hover\)/,
    );
  });
});

describe("전환 페이지 렌더링 회귀", () => {
  it("상품 목록은 데이터 그리드로 상품·단가 헤더를 렌더링한다", async () => {
    const html = renderToStaticMarkup(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (ProductsPage as any)({ searchParams: Promise.resolve({}) }),
    );
    expect(html).toContain('role="grid"');
    expect(html).toContain("단가(공급가)");
    expect(html).not.toContain("<table");
  });

  it("주문 내역은 주문 행과 상세 링크를 보존한다", async () => {
    const u = uniq();
    const [acc] = await db
      .insert(accounts)
      .values({
        name: `그리드사-${u}`,
        businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
        representative: "대표",
        status: "APPROVED",
      })
      .returning();
    const [mem] = await db
      .insert(members)
      .values({
        accountId: acc.id,
        email: `grid-${u}@test.com`,
        passwordHash: hashPassword("password123"),
        name: "담당",
        role: "BUYER",
        status: "APPROVED",
      })
      .returning();
    const orderNo = `PO-GRID-${u}`;
    await db.insert(orders).values({
      accountId: acc.id,
      memberId: mem.id,
      orderNo,
      status: "PAID",
      paymentMethod: "BANK_TRANSFER",
      grandTotal: 123456,
    });
    vi.mocked(getSession).mockResolvedValueOnce({
      id: mem.id,
      email: mem.email,
      name: mem.name,
      role: "BUYER",
      status: "APPROVED",
      accountId: acc.id,
      accountName: acc.name,
      accountStatus: "APPROVED",
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const html = renderToStaticMarkup(await (OrdersPage as any)());
    expect(html).toContain('role="grid"');
    expect(html).toContain(orderNo);
    expect(html).toContain(`/orders/`);
    expect(html).not.toContain("<table");
  });

  it("퀵오더 패드는 행별 수량 입력과 헤더를 보존한다", () => {
    const html = renderToStaticMarkup(
      <QuickOrderTable
        products={[
          {
            id: "p1",
            sku: "FST-M8-30",
            name: "육각볼트",
            unit: "EA",
            price: 120,
            moq: 100,
            orderMultiple: 50,
          },
        ]}
      />,
    );
    expect(html).toContain('role="grid"');
    expect(html).toContain('aria-label="육각볼트 주문 수량"');
    expect(html).toContain("MOQ");
    expect(html).not.toContain("<table");
  });
});
