import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { currentViewer } from "@/lib/viewer";
import { createInquiry } from "@/lib/services/support";

export async function POST(req: NextRequest) {
  const viewer = await currentViewer();
  if (!viewer.memberId || !viewer.accountId)
    return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  const body = await req.json();
  if (!body.title?.trim() || !body.body?.trim())
    return NextResponse.json({ error: "제목과 내용을 입력하세요" }, { status: 400 });
  const iq = await createInquiry(createDb(), viewer.memberId, viewer.accountId, {
    title: body.title.trim(),
    body: body.body.trim(),
    orderId: body.orderId,
  });
  return NextResponse.json({ ok: true, inquiry: iq });
}
