import Link from "next/link";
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

export default async function QuickOrderPage({ searchParams }: { searchParams?: Promise<{ sku?: string }> } = {}) {
  const { sku = "" } = await (searchParams ?? Promise.resolve({} as { sku?: string }));
  const viewer = await currentViewer();
  if (!viewer.memberId) redirect("/login");
  if (!canOrder(viewer)) redirect("/products");

  const db = createDb();
  const allRows = await db.query.products.findMany({
    where: (p, { eq }) => eq(p.status, "ACTIVE"),
    orderBy: [asc(products.sku)],
  });
  const rows = sku ? allRows.filter((p) => p.sku === sku) : allRows;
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
      {sku && <p className="muted">선택 품목: {sku} · <Link href="/quick-order">전체 품목 보기</Link></p>}
      <QuickOrderTable products={data} />
    </main>
  );
}
