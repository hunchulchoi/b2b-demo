import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import BulkUpload from "./bulk-upload";

export const dynamic = "force-dynamic";

export default async function AdminBulkPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/login");
  return (
    <main className="wrap">
      <PageHeader title="대량 업로드 / 다운로드" />
      <BulkUpload />
    </main>
  );
}
