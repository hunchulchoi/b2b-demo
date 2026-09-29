import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { currentViewer } from "@/lib/viewer";
import { canOrder } from "@/lib/access";
import { createOrderFromCart, OrderError } from "@/lib/services/orders";

// 장바구니 → 주문 생성 (RULE-Q4 멱등키)
export async function POST(req: NextRequest) {
  const viewer = await currentViewer();
  if (!viewer.memberId) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  if (!canOrder(viewer))
    return NextResponse.json({ error: "승인된 거래처만 주문할 수 있습니다" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  if (!body.idempotencyKey)
    return NextResponse.json({ error: "idempotencyKey가 필요합니다" }, { status: 400 });
  try {
    const o = await createOrderFromCart(createDb(), viewer.memberId, viewer.accountId ?? null, {
      paymentMethod: body.paymentMethod ?? "BANK_TRANSFER",
      idempotencyKey: body.idempotencyKey,
      recipientName: body.recipientName,
      recipientPhone: body.recipientPhone,
      shippingAddress: body.shippingAddress,
      deliveryMemo: body.deliveryMemo,
    });
    return NextResponse.json({ ok: true, order: o });
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
