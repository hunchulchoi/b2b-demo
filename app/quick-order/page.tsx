import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import { createDb } from "@/db";
import { products } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { canOrder } from "@/lib/access";
import { resolvePrices } from "@/lib/pricing-batch";
import { PageHeader } from "@/components/ui";
import QuickOrderTable from "./quick-order-table";
import CsvUpload from "./csv-upload";

export const dynamic = "force-dynamic";

export default async function QuickOrderPage() {
  const viewer = await currentViewer();
  if (!viewer.memberId) redirect("/login");
  if (!canOrder(viewer)) redirect("/products");

  const db = createDb();
  const rows = await db.query.products.findMany({
    where: (p, { eq }) => eq(p.status, "ACTIVE"),
    orderBy: [asc(products.sku)],
  });
  const prices = await resolvePrices(db, viewer.accountId ?? null, rows.map((p) => p.id));
  const data = rows.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    unit: p.unit,
    price: prices.get(p.id)?.price ?? p.basePrice,
    moq: p.moq,
    orderMultiple: p.orderMultiple,
  }));

  return (
    <main className="wrap wide">
      <PageHeader
        title="퀵 오더 패드"
        sub="수량 입력 후 일괄 담기 — MOQ·포장배수 자동 검증"
        actions={<CsvUpload />}
      />
      <QuickOrderTable products={data} />
    </main>
  );
}
