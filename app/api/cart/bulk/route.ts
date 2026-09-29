import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { products } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { canOrder } from "@/lib/access";
import { addToCart, CartError } from "@/lib/services/cart";
import { QtyError } from "@/lib/validation";

interface BulkItem {
  productId: string;
  qty: number;
}

// 대량 품목 일괄 담기 — 행별 검증, 유효 행만 담고 오류는 행 단위로 반환
export async function POST(req: NextRequest) {
  const viewer = await currentViewer();
  if (!viewer.memberId) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  if (!canOrder(viewer))
    return NextResponse.json({ error: "승인된 거래처만 주문할 수 있습니다" }, { status: 403 });

  const { items } = (await req.json()) as { items: BulkItem[] };
  if (!Array.isArray(items)) return NextResponse.json({ error: "items 배열 필요" }, { status: 400 });

  const db = createDb();
  const results = await Promise.all(
    items.map(async (it) => {
      try {
        await addToCart(db, viewer.memberId!, it.productId, Number(it.qty));
        return { productId: it.productId, ok: true as const };
      } catch (e) {
        if (e instanceof QtyError || e instanceof CartError)
          return { productId: it.productId, ok: false as const, error: e.message };
        throw e;
      }
    }),
  );
  const added = results.filter((r) => r.ok).length;
  return NextResponse.json({ added, errors: results.filter((r) => !r.ok) });
}
