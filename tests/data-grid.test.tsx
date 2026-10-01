import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { createDb } from "@/db";
import { accounts, members, orders } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { getSession } from "@/lib/session";
import { DataGrid } from "@/components/ui";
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

describe("DataGrid 컴포넌트", () => {
  it("카드 그리드 마크업(.dgrid/.dgrid-card/.dgrid-field)을 렌더링한다", () => {
    const html = renderToStaticMarkup(
      <DataGrid
        cols={["이름", "수량", "금액"]}
        rows={[
          { key: "r1", cells: ["볼트", "100 EA", "12,000원"] },
          { key: "r2", cells: ["너트", "200 EA", "9,000원"] },
        ]}
      />,
    );
    expect(html).toContain('class="dgrid"');
    expect((html.match(/dgrid-card/g) ?? []).length).toBe(2);
    expect(html).toContain("이름");
    expect(html).toContain("12,000원");
    expect((html.match(/dgrid-label/g) ?? []).length).toBe(6);
  });

  it("list/listitem 역할과 dt/dd 시맨틱 마크업을 갖는다", () => {
    const html = renderToStaticMarkup(
      <DataGrid cols={["이름"]} rows={[{ key: "r", cells: ["볼트"] }]} />,
    );
    expect(html).toContain('role="list"');
    expect(html).toContain('role="listitem"');
    expect(html).toContain('<dt class="dgrid-label">');
    expect(html).toContain('<dd class="dgrid-value">');
  });

  it("라벨·값 모두 없는 필드는 렌더링하지 않고, 라벨 있는 null 셀은 '-'를 표시한다", () => {
    const html = renderToStaticMarkup(
      <DataGrid
        cols={["이름", "비고", null]}
        rows={[{ key: "r", cells: ["볼트", null, null] }]}
      />,
    );
    // 비고 필드는 '-'로 표시, 라벨 없는 null 액션 필드는 필드 자체 미렌더
    expect((html.match(/dgrid-field/g) ?? []).length).toBe(2);
    expect(html).toContain(">-</dd>");
    expect(html).not.toContain(">-</dt>");
  });

  it("숫자 0 셀은 '-'로 치환되지 않는다", () => {
    const html = renderToStaticMarkup(
      <DataGrid cols={["수량"]} rows={[{ key: "r", cells: [0] }]} />,
    );
    expect(html).toContain(">0</dd>");
  });

  it("rows가 비어 있으면 EmptyState를 렌더링한다", () => {
    const html = renderToStaticMarkup(<DataGrid cols={["이름"]} rows={[]} />);
    expect(html).toContain('class="empty"');
    expect(html).not.toContain('class="dgrid"');
  });

  it("error 행은 row-error 클래스와 aria-invalid를 갖는다", () => {
    const html = renderToStaticMarkup(
      <DataGrid cols={["SKU"]} rows={[{ key: "e", cells: ["BAD"], error: true }]} />,
    );
    expect(html).toContain("dgrid-card row-error");
    expect(html).toContain('aria-invalid="true"');
  });

  it("min prop이 카드 최소폭 스타일에 반영된다", () => {
    const html = renderToStaticMarkup(
      <DataGrid cols={["a"]} rows={[{ key: "r", cells: ["v"] }]} min={180} />,
    );
    expect(html).toContain("180px");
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

  it("globals.css에 .dgrid 그리드 스타일이 정의되어 있다", () => {
    const css = readFileSync(join(appDir, "globals.css"), "utf-8");
    expect(css).toMatch(/\.dgrid\s*\{[^}]*display:\s*grid/);
    expect(css).toMatch(/\.dgrid-card/);
    expect(css).toMatch(/\.dgrid-label/);
  });
});

describe("전환 페이지 렌더링 회귀", () => {
  it("상품 목록은 DataGrid로 상품·단가 라벨을 렌더링한다", async () => {
    const html = renderToStaticMarkup(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (ProductsPage as any)({ searchParams: Promise.resolve({}) }),
    );
    expect(html).toContain('class="dgrid"');
    expect(html).toContain("dgrid-card");
    expect(html).toContain("단가(공급가)");
    expect(html).not.toContain("<table");
  });

  it("주문 내역은 주문 카드와 상세 링크를 보존한다", async () => {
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
    expect(html).toContain('class="dgrid"');
    expect(html).toContain(orderNo);
    expect(html).toContain(`/orders/`);
    expect(html).not.toContain("<table");
  });

  it("퀵오더 패드는 행별 수량 입력과 라벨을 보존한다", () => {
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
    expect(html).toContain('class="dgrid"');
    expect(html).toContain('aria-label="육각볼트 주문 수량"');
    expect(html).toContain("MOQ");
    expect(html).not.toContain("<table");
  });
});
