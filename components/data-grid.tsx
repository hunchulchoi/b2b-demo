"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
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

/** "12,000원" → 12000, 일반 문자열은 소문자 — 정렬 기본값 자동 추출 */
function autoSortValue(v: ReactNode): string | number {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const digits = v.replace(/[^0-9.-]/g, "");
    const n = Number(digits);
    if (digits && !Number.isNaN(n)) return n;
    return v.toLowerCase();
  }
  return "";
}

/** TanStack Table 기반 데이터 그리드 — 헤더 클릭 정렬, div+ARIA grid 마크업 */
export function DataGrid({
  cols,
  rows,
  empty = "데이터가 없습니다",
  defaultSort,
}: {
  cols: (string | null)[];
  rows: DataGridRow[];
  empty?: string;
  defaultSort?: { col: number; desc?: boolean };
}) {
  const [sorting, setSorting] = useState<SortingState>(
    defaultSort ? [{ id: `c${defaultSort.col}`, desc: !!defaultSort.desc }] : [],
  );

  const columns = useMemo(
    () =>
      cols.map((label, i) =>
        col.accessor((row) => row.sort?.[i] ?? autoSortValue(row.cells[i]), {
          id: `c${i}`,
          header: () => label,
          cell: (info) => info.row.original.cells[i] ?? null,
          enableSorting: !!label,
        }),
      ),
    [cols],
  );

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
    <div className="dtgrid-wrap">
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
                    className="dtgrid-th"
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
          {table.getRowModel().rows.map((row) => (
            <div
              role="row"
              key={row.id}
              className={`dtgrid-tr${row.original.error ? " row-error" : ""}`}
              aria-invalid={row.original.error || undefined}
            >
              {row.getVisibleCells().map((cell) => (
                <div role="gridcell" className="dtgrid-td" key={cell.id}>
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
