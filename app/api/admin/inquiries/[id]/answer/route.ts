import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { requireRole } from "@/lib/rbac";
import { answerInquiry, SupportError } from "@/lib/services/support";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireRole("inquiries");
  if (!admin) return NextResponse.json({ error: "관리자 권한 필요" }, { status: 403 });
  const { id } = await ctx.params;
  const body = await req.json();
  if (!body.answer?.trim())
    return NextResponse.json({ error: "답변을 입력하세요" }, { status: 400 });
  try {
    const r = await answerInquiry(createDb(), id, admin.id, body.answer.trim());
    return NextResponse.json({ ok: true, inquiry: r });
  } catch (e) {
    if (e instanceof SupportError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
