import type { ReactNode } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { can } from "@/lib/rbac";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

interface MenuItem {
  label: string;
  href: string;
  canView: (role: string) => boolean;
}

const ADMIN_MENUS: MenuItem[] = [
  { label: "관리 개요", href: "/admin", canView: () => true },
  { label: "가입 승인 관리", href: "/admin/members", canView: (r) => can(r, "members") },
  { label: "견적 요청 관리", href: "/admin/quotes", canView: (r) => can(r, "quotes") },
  {
    label: "주문 관리",
    href: "/admin/orders",
    canView: (r) => can(r, "orders") || can(r, "payments"),
  },
  { label: "송장 일괄 등록", href: "/admin/shipments", canView: (r) => can(r, "shipments") },
  { label: "1:1 문의 관리", href: "/admin/inquiries", canView: (r) => can(r, "inquiries") },
  { label: "대량 업로드/다운로드", href: "/admin/bulk", canView: (r) => can(r, "bulk") },
  { label: "매출·미수금 대시보드", href: "/admin/analytics", canView: (r) => can(r, "analytics") },
];

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  if (!admin) redirect("/login");

  const visibleMenus = ADMIN_MENUS.filter((m) => m.canView(admin.role));

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar" aria-label="관리자 메뉴">
        <div style={{ marginBottom: 12, padding: "0 8px" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            B2B Admin Console
          </div>
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)", marginTop: 4 }}>
            {admin.name} ({admin.role})
          </div>
        </div>
        <nav style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {visibleMenus.map((m) => (
            <Link key={m.href} href={m.href}>
              {m.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="admin-content">{children}</div>
    </div>
  );
}
