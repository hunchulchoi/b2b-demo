import { NextResponse } from "next/server";
import { createDb } from "@/db";
import { requireRole } from "@/lib/rbac";
import { exportSpecialPriceMatrix } from "@/lib/services/bulk";

export async function GET() {
  const admin = await requireRole("bulk");
  if (!admin) return NextResponse.json({ error: "관리자 권한 필요" }, { status: 403 });
  const csv = await exportSpecialPriceMatrix(createDb());
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="special-prices.csv"',
    },
  });
}
