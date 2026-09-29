import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { requireRole } from "@/lib/rbac";
import { parseProductCsv, bulkUpsertProducts } from "@/lib/services/bulk";

export async function POST(req: NextRequest) {
  const admin = await requireRole("bulk");
  if (!admin) return NextResponse.json({ error: "관리자 권한 필요" }, { status: 403 });
  const body = await req.json();
  if (typeof body.csv !== "string" || !body.csv.trim())
    return NextResponse.json({ error: "CSV 필요" }, { status: 400 });
  const { rows, errors } = parseProductCsv(body.csv);
  const r = rows.length ? await bulkUpsertProducts(createDb(), admin.id, rows) : { upserted: 0 };
  return NextResponse.json({ ...r, parseErrors: errors });
}
