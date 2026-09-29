import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { requireRole } from "@/lib/rbac";
import { getPg } from "@/lib/pg";
import { cancelPayment, PaymentServiceError } from "@/lib/services/pg-payments";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireRole("refunds");
  if (!admin) return NextResponse.json({ error: "관리자 권한 필요" }, { status: 403 });
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  try {
    const r = await cancelPayment(createDb(), getPg(), id, admin.id, {
      amount: body.amount ? Number(body.amount) : undefined,
      reason: body.reason,
    });
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    if (e instanceof PaymentServiceError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
