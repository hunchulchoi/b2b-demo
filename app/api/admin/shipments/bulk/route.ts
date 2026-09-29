import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { requireRole } from "@/lib/rbac";
import { registerShipments, type ShipmentRow } from "@/lib/services/shipments";

// 송장 일괄 등록 — {csv: "주문번호,택배사,송장번호\n..."} 또는 {rows:[...]}
export async function POST(req: NextRequest) {
  const admin = await requireRole("shipments");
  if (!admin) return NextResponse.json({ error: "관리자 권한 필요" }, { status: 403 });
  const body = await req.json();

  let rows: ShipmentRow[] = body.rows ?? [];
  if (typeof body.csv === "string") {
    rows = body.csv
      .split(/\r?\n/)
      .map((l: string) => l.trim())
      .filter(Boolean)
      .map((l: string) => {
        const [orderNo, courier, trackingNo] = l.split(",").map((s: string) => s.trim());
        return { orderNo, courier, trackingNo };
      });
  }
  const r = await registerShipments(createDb(), admin.id, rows);
  return NextResponse.json(r);
}
