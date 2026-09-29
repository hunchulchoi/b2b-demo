import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { currentViewer } from "@/lib/viewer";
import { canOrder } from "@/lib/access";
import { submitQuoteFromCart, QuoteError } from "@/lib/services/quotes";

// 장바구니 → 견적 요청(RFQ)
export async function POST(req: NextRequest) {
  const viewer = await currentViewer();
  if (!viewer.memberId) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  if (!canOrder(viewer))
    return NextResponse.json({ error: "승인된 거래처만 이용할 수 있습니다" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  try {
    const q = await submitQuoteFromCart(
      createDb(),
      viewer.memberId,
      viewer.accountId ?? null,
      body.note,
    );
    return NextResponse.json({ ok: true, quote: q });
  } catch (e) {
    if (e instanceof QuoteError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
