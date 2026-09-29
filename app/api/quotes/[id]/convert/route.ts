import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { currentViewer } from "@/lib/viewer";
import { canOrder } from "@/lib/access";
import { createOrderFromQuote, OrderError } from "@/lib/services/orders";
import { randomUUID } from "node:crypto";

// 견적 → 주문 전환
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const viewer = await currentViewer();
  if (!viewer.memberId) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  if (!canOrder(viewer))
    return NextResponse.json({ error: "승인된 거래처만 이용할 수 있습니다" }, { status: 403 });
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  try {
    const o = await createOrderFromQuote(createDb(), id, viewer.memberId, {
      idempotencyKey: body.idempotencyKey ?? `q-${id}-${viewer.memberId}`,
    });
    return NextResponse.json({ ok: true, order: o });
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
