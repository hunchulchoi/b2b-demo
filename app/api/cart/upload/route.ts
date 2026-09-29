import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { currentViewer } from "@/lib/viewer";
import { canOrder } from "@/lib/access";
import { parseOrderCsv, validateOrderRows } from "@/lib/csv";
import { addToCartMany, CartError } from "@/lib/services/cart";
import { QtyError } from "@/lib/validation";

// CSV 대량 발주 업로드 — RULE-M4: 오류 행이 있으면 전체 거부, 행번호+사유 리포트 반환
export async function POST(req: NextRequest) {
  const viewer = await currentViewer();
  if (!viewer.memberId) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  if (!canOrder(viewer))
    return NextResponse.json({ error: "승인된 거래처만 주문할 수 있습니다" }, { status: 403 });

  let text: string;
  const ct = req.headers.get("content-type") ?? "";
  if (ct.includes("multipart/form-data")) {
    const file = (await req.formData()).get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "file 필드 필요" }, { status: 400 });
    text = await file.text();
  } else {
    const body = await req.json().catch(() => ({}));
    text = String(body.csv ?? "");
  }

  const rows = parseOrderCsv(text);
  if (rows.length === 0)
    return NextResponse.json({ error: "유효한 행이 없습니다 (sku,qty 형식)" }, { status: 400 });

  const db = createDb();
  const { items, errors } = await validateOrderRows(db, rows);
  if (errors.length > 0)
    return NextResponse.json({ error: `${errors.length}개 행 오류 — 전체 거부`, errors }, { status: 400 });

  // RULE-M4: 단일 트랜잭션 적용 — 중간 실패 시 전부 롤백
  try {
    await addToCartMany(db, viewer.memberId, items.map((i) => ({ productId: i.productId, qty: i.qty })));
  } catch (e) {
    const msg = e instanceof QtyError || e instanceof CartError ? e.message : "적용 실패";
    return NextResponse.json({ error: `${msg} — 전체 거부` }, { status: 400 });
  }
  return NextResponse.json({ ok: true, added: items.length });
}
