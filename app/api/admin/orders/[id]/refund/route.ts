import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { requireRole } from "@/lib/rbac";
import { manualRefund, SupportError } from "@/lib/services/support";

// 수동 환불 — RETURNED/유료 CANCELLED 주문의 오프라인 환불 확정
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireRole("refunds");
  if (!admin) return NextResponse.json({ error: "관리자 권한 필요" }, { status: 403 });
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  try {
    const r = await manualRefund(createDb(), id, admin.id, {
      reason: body.reason ?? "관리자 수동환불",
    });
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    if (e instanceof SupportError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
