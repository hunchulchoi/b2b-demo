import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { requireRole } from "@/lib/rbac";
import { parseSpecialPriceCsv, bulkUpsertSpecialPrices } from "@/lib/services/bulk";

export async function POST(req: NextRequest) {
  const admin = await requireRole("bulk");
  if (!admin) return NextResponse.json({ error: "관리자 권한 필요" }, { status: 403 });
  const body = await req.json();
  if (typeof body.csv !== "string" || !body.csv.trim())
    return NextResponse.json({ error: "CSV 필요" }, { status: 400 });
  const { rows, errors } = parseSpecialPriceCsv(body.csv);
  const r = rows.length
    ? await bulkUpsertSpecialPrices(createDb(), admin.id, rows)
    : { inserted: 0, errors: [] };
  return NextResponse.json({ ...r, parseErrors: errors });
}
