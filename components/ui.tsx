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
