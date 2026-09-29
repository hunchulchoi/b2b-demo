import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { currentViewer } from "@/lib/viewer";
import { requestCancel, SupportError } from "@/lib/services/support";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const viewer = await currentViewer();
  if (!viewer.memberId) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  try {
    const o = await requestCancel(createDb(), id, viewer.memberId, body.reason);
    return NextResponse.json({ ok: true, order: o });
  } catch (e) {
    if (e instanceof SupportError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
