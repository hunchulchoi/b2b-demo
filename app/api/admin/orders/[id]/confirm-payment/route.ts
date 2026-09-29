import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { requireRole } from "@/lib/rbac";
import { confirmBankTransfer, PaymentServiceError } from "@/lib/services/payments";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireRole("payments");
  if (!admin) return NextResponse.json({ error: "관리자 권한 필요" }, { status: 403 });
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  try {
    const o = await confirmBankTransfer(createDb(), id, admin.id, {
      depositorName: body.depositorName,
    });
    return NextResponse.json({ ok: true, order: o });
  } catch (e) {
    if (e instanceof PaymentServiceError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
