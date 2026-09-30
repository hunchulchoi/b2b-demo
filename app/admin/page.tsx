import { redirect } from "next/navigation";
import { count, eq } from "drizzle-orm";
import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { can } from "@/lib/rbac";
import { createDb } from "@/db";
import { members, quotes, orders, inquiries } from "@/db/schema";
import { PageHeader, StatCard } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const admin = await requireAdmin();
  if (!admin) redirect("/login");

  const db = createDb();

  // RBAC 권한별 쿼리 및 카드 노출 통제
  const canMembers = can(admin.role, "members");
  const canQuotes = can(admin.role, "quotes");
  const canOrders = can(admin.role, "orders") || can(admin.role, "payments");
  const canInquiries = can(admin.role, "inquiries");
  const canShipments = can(admin.role, "shipments");
  const canBulk = can(admin.role, "bulk");
  const canAnalytics = can(admin.role, "analytics");

  const [pendingMembers] = canMembers
    ? await db.select({ value: count() }).from(members).where(eq(members.status, "PENDING"))
    : [{ value: 0 }];

  const [requestedQuotes] = canQuotes
    ? await db.select({ value: count() }).from(quotes).where(eq(quotes.status, "REQUESTED"))
    : [{ value: 0 }];

  const [pendingOrders] = canOrders
    ? await db.select({ value: count() }).from(orders).where(eq(orders.status, "PAYMENT_PENDING"))
    : [{ value: 0 }];

  const [openInquiries] = canInquiries
    ? await db.select({ value: count() }).from(inquiries).where(eq(inquiries.status, "OPEN"))
    : [{ value: 0 }];

  return (
    <main className="wrap wide">
      <PageHeader
        title="운영 관리 대시보드"
        sub="담당자 역할에 배정된 우선 처리 업무 및 운영 현황입니다."
        actions={
          <span className="badge st-INFO">
            {admin.name} ({admin.role})
          </span>
        }
      />

      <div style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 12px" }}>우선 처리 필요 업무</h2>
        <div className="stat-grid">
          {canMembers && (
            <Link href="/admin/members" style={{ textDecoration: "none", color: "inherit" }}>
              <StatCard
                label="가입 승인 대기"
                value={`${pendingMembers?.value ?? 0}건`}
                hint="사업자등록증 심사 및 단가표 매핑"
              />
            </Link>
          )}
          {canQuotes && (
            <Link href="/admin/quotes" style={{ textDecoration: "none", color: "inherit" }}>
              <StatCard
                label="견적 요청 접수 (RFQ)"
                value={`${requestedQuotes?.value ?? 0}건`}
                hint="공급단가 협의 및 유효기간 지정"
              />
            </Link>
          )}
          {canOrders && (
            <Link href="/admin/orders" style={{ textDecoration: "none", color: "inherit" }}>
              <StatCard
                label="무통장 입금 대기"
                value={`${pendingOrders?.value ?? 0}건`}
                hint="48시간 이내 입금 확인 처리"
              />
            </Link>
          )}
          {canInquiries && (
            <Link href="/admin/inquiries" style={{ textDecoration: "none", color: "inherit" }}>
              <StatCard
                label="1:1 문의 미답변"
                value={`${openInquiries?.value ?? 0}건`}
                hint="거래처 지원 문의 응답"
              />
            </Link>
          )}
        </div>
      </div>

      <div>
        <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 12px" }}>담당 권한 운영 바로가기</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
          {canShipments && (
            <div className="card">
              <h3 style={{ fontSize: 15, fontWeight: 600, margin: "0 0 6px" }}>배송 및 물류</h3>
              <p className="muted" style={{ margin: "0 0 12px" }}>
                운송장 번호 일괄 등록 및 택배사 배송추적 연동
              </p>
              <Link href="/admin/shipments" className="btn sm ghost">
                송장 일괄 등록 이동 →
              </Link>
            </div>
          )}
          {canBulk && (
            <div className="card">
              <h3 style={{ fontSize: 15, fontWeight: 600, margin: "0 0 6px" }}>데이터 대량 관리</h3>
              <p className="muted" style={{ margin: "0 0 12px" }}>
                상품 마스터, 거래처 특단가, 대량 주문 CSV 업로드/다운로드
              </p>
              <Link href="/admin/bulk" className="btn sm ghost">
                대량 업로드/다운로드 →
              </Link>
            </div>
          )}
          {canAnalytics && (
            <div className="card">
              <h3 style={{ fontSize: 15, fontWeight: 600, margin: "0 0 6px" }}>통계 및 여신</h3>
              <p className="muted" style={{ margin: "0 0 12px" }}>
                거래처별 매출 집계, 미수금 현황, 여신한도 모니터링
              </p>
              <Link href="/admin/analytics" className="btn sm ghost">
                매출·미수금 대시보드 →
              </Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
