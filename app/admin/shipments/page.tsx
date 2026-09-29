import { redirect } from "next/navigation";
import { requireRole } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import BulkForm from "./bulk-form";

export const dynamic = "force-dynamic";

export default async function AdminShipmentsPage() {
  const admin = await requireRole("shipments");
  if (!admin) redirect("/login");
  return (
    <main className="wrap">
      <PageHeader
        title="송장 일괄 등록"
        sub="주문번호,택배사,송장번호 — 줄 단위 CSV. PAID는 PREPARING을 자동 경유합니다"
      />
      <BulkForm />
    </main>
  );
}
