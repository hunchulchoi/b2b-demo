import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { currentViewer } from "@/lib/viewer";
import { canOrder } from "@/lib/access";
import { addToCart, CartError } from "@/lib/services/cart";
import { QtyError } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const viewer = await currentViewer();
  if (!viewer.memberId) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  if (!canOrder(viewer))
    return NextResponse.json({ error: "승인된 거래처만 주문할 수 있습니다" }, { status: 403 });

  const body = await req.json();
  try {
    const item = await addToCart(createDb(), viewer.memberId, body.productId, Number(body.qty));
    return NextResponse.json({ ok: true, item });
  } catch (e) {
    if (e instanceof QtyError || e instanceof CartError)
      return NextResponse.json({ error: e.message, code: "code" in e ? e.code : undefined }, { status: 400 });
    throw e;
  }
}
