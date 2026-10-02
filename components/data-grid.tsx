"use client";

import { isValidElement, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from "@tanstack/react-table";

export interface DataGridRow {
  key: string;
  cells: ReactNode[];
  error?: boolean;
  /** 정렬 기준값 (셀과 동일 인덱스). 없으면 셀 문자열에서 숫자 자동 추출 */
  sort?: (string | number | null | undefined)[];
}

const col = createColumnHelper<DataGridRow>();

/** 셀 전체가 숫자·금액·수량 형식일 때만 숫자 추출, 아니면 문자열 정렬 — "M8 볼트"가 8로 오정렬되는 것을 방지 */
function autoSortValue(v: ReactNode): string | number {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const t = v.trim();
    if (/^[\d,.\-]+\s*(원|EA|SET|M|BOX|개)?$/.test(t) && /[\d]/.test(t)) {
      const n = Number(t.replace(/[^0-9.-]/g, ""));
      if (!Number.isNaN(n)) return n;
    }
    return t.toLowerCase();
  }
  const text = cellText(v);
  return text ? autoSortValue(text) : "";
}

// 숫자 + 선택 단위(원/EA/KG/% 등 자유 문자열)·음수 허용 — 날짜·코드는 공백 없는 하이픈으로 거부
const NUMERIC_CELL = /^-?[\d,]+(\.\d+)?\s*[가-힣A-Za-z%]*$/;

function cellText(v: ReactNode): string {
  if (v == null || typeof v === "boolean") return "";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map(cellText).join("");
  if (isValidElement(v)) return cellText((v.props as { children?: ReactNode }).children);
  return "";
}

function containsNumberInput(v: ReactNode): boolean {
  if (v == null || typeof v === "boolean") return false;
  if (Array.isArray(v)) return v.some(containsNumberInput);
  if (!isValidElement(v)) return false;
  if (v.type === "input") return (v.props as { type?: string }).type === "number";
  return containsNumberInput((v.props as { children?: ReactNode }).children);
}

/** 숫자 컬럼 판정 투표 — null이면 빈/플레이스홀더·불투명 셀이라 제외, number input은 숫자로 본다 */
function numericVote(v: ReactNode): boolean | null {
  if (containsNumberInput(v)) return true;
  const t = cellText(v).trim();
  if (t === "" || t === "-") return null;
  return NUMERIC_CELL.test(t);
}

/** 컬럼 선언 — 문자열/null 또는 { label, num }. num으로 숫자 우측정렬을 강제/제외 (불투명 컴포넌트 셀, 순수 숫자 식별자 대응) */
export type DataGridCol = string | null | { label: string | null; num?: boolean };

/** TanStack Table 기반 데이터 그리드 — 헤더 클릭 정렬, div+ARIA grid 마크업 */

export function DataGrid({
  cols,
  rows,
  empty = "데이터가 없습니다",
  defaultSort,
  mobileCards = false,
}: {
  cols: DataGridCol[];
  rows: DataGridRow[];
  empty?: string;
  defaultSort?: { col: number; desc?: boolean };
  mobileCards?: boolean;
}) {
  const [sorting, setSorting] = useState<SortingState>(
    defaultSort ? [{ id: `c${defaultSort.col}`, desc: !!defaultSort.desc }] : [],
  );

  const colDefs = useMemo(
    () => cols.map((c) => (typeof c === "object" && c ? c : { label: c })),
    [cols],
  );

  const columns = useMemo(
    () =>
      colDefs.map(({ label }, i) =>
        col.accessor((row) => row.sort?.[i] ?? autoSortValue(row.cells[i]), {
          id: `c${i}`,
          header: () => label,
          cell: (info) => info.row.original.cells[i] ?? null,
          enableSorting: !!label,
        }),
      ),
    [colDefs],
  );

  // 모든 표시 셀이 숫자(수량·금액)일 때만 숫자 컬럼 — 코드·날짜는 좌측 유지, num 옵션으로 강제/제외
  const numericCols = useMemo(() => {
    const set = new Set<string>();
    colDefs.forEach(({ num }, ci) => {
      if (num === false) return;
      if (num === true) {
        set.add(`c${ci}`);
        return;
      }
      let seen = false;
      for (const row of rows) {
        const vote = numericVote(row.cells[ci]);
        if (vote === false) {
          seen = false;
          break;
        }
        if (vote) seen = true;
      }
      if (seen) set.add(`c${ci}`);
    });
    return set;
  }, [colDefs, rows]);

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId: (r) => r.key,
  });

  if (rows.length === 0) return <div className="empty">{empty}</div>;

  return (
    <div className={`dtgrid-wrap${mobileCards ? " dtgrid-mobile-cards" : ""}`}>
      <div
        className="dtgrid"
        role="grid"
        style={
          {
            "--dtgrid-cols": `repeat(${cols.length}, minmax(110px, 1fr))`,
          } as CSSProperties
        }
      >
        <div className="dtgrid-thead">
          {table.getHeaderGroups().map((hg) => (
            <div role="row" className="dtgrid-tr dtgrid-head" key={hg.id}>
              {hg.headers.map((h) => {
                const sorted = h.column.getIsSorted();
                return (
                  <div
                    role="columnheader"
                    key={h.id}
                    className={`dtgrid-th${numericCols.has(h.column.id) ? " dtgrid-num" : ""}`}
                    aria-sort={
                      sorted === "asc"
                        ? "ascending"
                        : sorted === "desc"
                          ? "descending"
                          : undefined
                    }
                  >
                    {h.column.getCanSort() ? (
                      <button
                        type="button"
                        className="dtgrid-sort"
                        onClick={h.column.getToggleSortingHandler()}
                      >
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        <span className="dtgrid-sort-icon" aria-hidden="true">
                          {sorted === "asc" ? "▲" : sorted === "desc" ? "▼" : "⇅"}
                        </span>
                      </button>
                    ) : (
                      flexRender(h.column.columnDef.header, h.getContext())
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="dtgrid-tbody">
          {table.getRowModel().rows.map((row, i) => (
            <div
              role="row"
              key={row.id}
              className={`dtgrid-tr${i % 2 === 1 ? " dtgrid-stripe" : ""}${row.original.error ? " row-error" : ""}`}
              aria-invalid={row.original.error || undefined}
            >
              {row.getVisibleCells().map((cell) => (
                <div
                  role="gridcell"
                  data-label={mobileCards ? colDefs[cell.column.getIndex()]?.label ?? "" : undefined}
                  className={`dtgrid-td${numericCols.has(cell.column.id) ? " dtgrid-num" : ""}`}
                  key={cell.id}
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
