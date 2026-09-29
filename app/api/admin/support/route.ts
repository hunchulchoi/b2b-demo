import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { requireRole } from "@/lib/rbac";
import { createNotice, createFaq } from "@/lib/services/support";

// POST {type: "notice"|"faq", ...} — 관리자 공지/FAQ 등록
export async function POST(req: NextRequest) {
  const admin = await requireRole("content");
  if (!admin) return NextResponse.json({ error: "관리자 권한 필요" }, { status: 403 });
  const body = await req.json();
  const db = createDb();
  if (body.type === "notice") {
    if (!body.title?.trim() || !body.body?.trim())
      return NextResponse.json({ error: "제목·내용 필수" }, { status: 400 });
    const n = await createNotice(db, admin.id, {
      title: body.title.trim(),
      body: body.body.trim(),
      isPinned: !!body.isPinned,
    });
    return NextResponse.json({ ok: true, notice: n });
  }
  if (body.type === "faq") {
    if (!body.question?.trim() || !body.answer?.trim())
      return NextResponse.json({ error: "질문·답변 필수" }, { status: 400 });
    const f = await createFaq(db, {
      category: body.category ?? "일반",
      question: body.question.trim(),
      answer: body.answer.trim(),
    });
    return NextResponse.json({ ok: true, faq: f });
  }
  return NextResponse.json({ error: "type은 notice|faq" }, { status: 400 });
}
