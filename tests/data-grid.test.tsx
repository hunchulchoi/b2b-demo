import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { DataGrid } from "@/components/ui";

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

  it("cols가 null이면 라벨 없이 값만 렌더링한다", () => {
    const html = renderToStaticMarkup(
      <DataGrid cols={["이름", null]} rows={[{ key: "r", cells: ["볼트", "액션"] }]} />,
    );
    expect((html.match(/dgrid-label/g) ?? []).length).toBe(1);
    expect(html).toContain("액션");
  });

  it("error 행은 row-error 클래스를 갖는다", () => {
    const html = renderToStaticMarkup(
      <DataGrid cols={["SKU"]} rows={[{ key: "e", cells: ["BAD"], error: true }]} />,
    );
    expect(html).toContain("dgrid-card row-error");
  });
});

describe("테이블 → 그리드 전환", () => {
  it("app/ 내 페이지에 className=\"table\" 사용이 없다", () => {
    const offenders: string[] = [];
    for (const file of walk(appDir)) {
      const src = readFileSync(file, "utf-8");
      if (/className="table/.test(src) || /<table[\s>]/.test(src)) offenders.push(file);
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
