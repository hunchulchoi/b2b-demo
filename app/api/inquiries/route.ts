import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { createDb } from "@/db";
import { orders } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { canOrder } from "@/lib/access";
import { createInquiry } from "@/lib/services/support";

export async function POST(req: NextRequest) {
  const viewer = await currentViewer();
  if (!viewer.memberId || !viewer.accountId)
    return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  if (!canOrder(viewer))
    return NextResponse.json(
      { error: "승인된 거래처만 문의할 수 있습니다" },
      { status: 403 },
    );
  const body = await req.json().catch(() => null);
  if (!body?.title?.trim() || !body?.body?.trim())
    return NextResponse.json({ error: "제목과 내용을 입력하세요" }, { status: 400 });
  const db = createDb();
  if (body.orderId) {
    const uuidRe =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const owned =
      typeof body.orderId === "string" && uuidRe.test(body.orderId)
        ? await db.query.orders.findFirst({
            where: and(eq(orders.id, body.orderId), eq(orders.accountId, viewer.accountId)),
          })
        : null;
    if (!owned)
      return NextResponse.json(
        { error: "본인 거래처의 주문만 연결할 수 있습니다" },
        { status: 400 },
      );
  }
  const iq = await createInquiry(db, viewer.memberId, viewer.accountId, {
    title: body.title.trim(),
    body: body.body.trim(),
    orderId: body.orderId,
  });
  return NextResponse.json({ ok: true, inquiry: iq });
}
