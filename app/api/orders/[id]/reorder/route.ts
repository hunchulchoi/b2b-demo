import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { currentViewer } from "@/lib/viewer";
import { canOrder } from "@/lib/access";
import { reorder, ReorderError } from "@/lib/services/reorder";

export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const viewer = await currentViewer();
  if (!viewer.memberId) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  if (!canOrder(viewer))
    return NextResponse.json({ error: "승인된 거래처만 이용할 수 있습니다" }, { status: 403 });
  const { id } = await ctx.params;
  try {
    const r = await reorder(createDb(), viewer.memberId, id);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    if (e instanceof ReorderError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
