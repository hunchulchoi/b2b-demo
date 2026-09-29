import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/session";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const admin = await requireAdmin();
  if (!admin) redirect("/login");
  return (
    <main className="wrap wide">
      <div className="topbar">
        <span className="logo">ADMIN</span>
        <span className="badge">{admin.name}</span>
      </div>
      <h1>관리자</h1>
      <ul>
        <li>
          <Link href="/admin/members">가입 승인 관리</Link>
        </li>
        <li>
          <Link href="/admin/quotes">견적 요청 관리</Link>
        </li>
        <li>
          <Link href="/admin/orders">주문 관리</Link>
        </li>
        <li>
          <Link href="/admin/shipments">송장 일괄 등록</Link>
        </li>
        <li>
          <Link href="/admin/inquiries">1:1 문의 관리</Link>
        </li>
        <li>
          <Link href="/admin/bulk">대량 업로드/다운로드</Link>
        </li>
        <li>
          <Link href="/admin/analytics">매출·미수금 대시보드</Link>
        </li>
      </ul>
    </main>
  );
}
