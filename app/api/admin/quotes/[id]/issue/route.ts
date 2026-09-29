import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { requireRole } from "@/lib/rbac";
import { issueQuote, QuoteError } from "@/lib/services/quotes";

// 관리자 견적 발행
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireRole("quotes");
  if (!admin) return NextResponse.json({ error: "관리자 권한 필요" }, { status: 403 });
  const { id } = await ctx.params;
  const body = await req.json();
  try {
    const q = await issueQuote(createDb(), id, admin.id, {
      lines: body.lines ?? [],
      shippingFee: body.shippingFee ?? null,
      shippingFeeReason: body.shippingFeeReason,
      validDays: body.validDays,
      adminNote: body.adminNote,
    });
    return NextResponse.json({ ok: true, quote: q });
  } catch (e) {
    if (e instanceof QuoteError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
