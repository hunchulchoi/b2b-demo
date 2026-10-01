import type { ReactNode } from "react";

// 디자인 토큰 기반 공용 컴포넌트 (docs/design-system.md §4)

const STATUS_CLASS: Record<string, string> = {
  // warn
  REQUESTED: "st-PENDING",
  CREATED: "st-PENDING",
  PAYMENT_PENDING: "st-PENDING",
  PENDING: "st-PENDING",
  // accent
  ISSUED: "st-INFO",
  PAID: "st-INFO",
  PREPARING: "st-INFO",
  SHIPPED: "st-INFO",
  CONVERTED: "st-INFO",
  // ok
  DELIVERED: "st-APPROVED",
  APPROVED: "st-APPROVED",
  ANSWERED: "st-APPROVED",
  // danger
  CANCELLED: "st-REJECTED",
  REJECTED: "st-REJECTED",
  EXPIRED: "st-REJECTED",
  RETURNED: "st-REJECTED",
  FAILED: "st-REJECTED",
  // neutral
  OPEN: "st-SUSPENDED",
  SUSPENDED: "st-SUSPENDED",
  CLOSED: "st-SUSPENDED",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <span className={`badge ${STATUS_CLASS[status] ?? "st-SUSPENDED"}`}>{label ?? status}</span>;
}

export function PageHeader({
  title,
  sub,
  actions,
}: {
  title: string;
  sub?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="card stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <div className="empty">{message}</div>;
}

export interface DataGridRow {
  key: string;
  cells: ReactNode[];
  error?: boolean;
}

/** 테이블 대체 카드 그리드 — 각 행을 라벨:값(dt/dd) 필드 카드로 렌더링 */
export function DataGrid({
  cols,
  rows,
  min = 300,
  empty = "데이터가 없습니다",
}: {
  cols: (string | null)[];
  rows: DataGridRow[];
  min?: number;
  empty?: string;
}) {
  if (rows.length === 0) return <EmptyState message={empty} />;
  return (
    <div
      className="dgrid"
      role="list"
      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${min}px), 1fr))` }}
    >
      {rows.map((r) => (
        <dl
          key={r.key}
          className={`dgrid-card${r.error ? " row-error" : ""}`}
          role="listitem"
          aria-invalid={r.error || undefined}
        >
          {r.cells.map((cell, j) => {
            if (cell == null && !cols[j]) return null;
            return (
              <div className="dgrid-field" key={cols[j] ?? j}>
                {cols[j] ? <dt className="dgrid-label">{cols[j]}</dt> : null}
                <dd className="dgrid-value">{cell ?? "-"}</dd>
              </div>
            );
          })}
        </dl>
      ))}
    </div>
  );
}

export function PriceText({
  amount,
  hidden,
  suffix = "원",
}: {
  amount: number | null;
  hidden?: boolean;
  suffix?: string;
}) {
  if (hidden || amount == null)
    return <span className="badge st-PENDING">승인 후 공개</span>;
  return (
    <span className="num">
      {amount.toLocaleString("ko-KR")}
      {suffix}
    </span>
  );
}
