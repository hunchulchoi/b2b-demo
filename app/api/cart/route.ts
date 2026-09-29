import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { currentViewer } from "@/lib/viewer";
import { canOrder } from "@/lib/access";
import { getCartDetail, removeCartItem, updateCartItemQty, CartError } from "@/lib/services/cart";
import { QtyError } from "@/lib/validation";

export async function GET() {
  const viewer = await currentViewer();
  if (!viewer.memberId) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  if (!canOrder(viewer))
    return NextResponse.json({ error: "승인된 거래처만 이용할 수 있습니다" }, { status: 403 });
  const detail = await getCartDetail(createDb(), viewer.memberId, viewer.accountId ?? null);
  return NextResponse.json(detail);
}

export async function PATCH(req: NextRequest) {
  const viewer = await currentViewer();
  if (!viewer.memberId) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  const { itemId, qty } = await req.json();
  try {
    await updateCartItemQty(createDb(), viewer.memberId, itemId, Number(qty));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof QtyError || e instanceof CartError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

export async function DELETE(req: NextRequest) {
  const viewer = await currentViewer();
  if (!viewer.memberId) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  const { itemId } = await req.json();
  await removeCartItem(createDb(), viewer.memberId, itemId);
  return NextResponse.json({ ok: true });
}
