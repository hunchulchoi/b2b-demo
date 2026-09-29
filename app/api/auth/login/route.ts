import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { members } from "@/db/schema";
import { verifyPassword } from "@/lib/auth";
import { setSessionCookie } from "@/lib/session";

export async function POST(req: NextRequest) {
  const ct = req.headers.get("content-type") ?? "";
  let email = "";
  let password = "";
  if (ct.includes("application/json")) {
    const body = await req.json();
    email = body.email ?? "";
    password = body.password ?? "";
  } else {
    const form = await req.formData();
    email = String(form.get("email") ?? "");
    password = String(form.get("password") ?? "");
  }

  const db = createDb();
  const mem = await db.query.members.findFirst({ where: eq(members.email, email) });
  if (!mem || !verifyPassword(password, mem.passwordHash))
    return NextResponse.json({ error: "이메일 또는 비밀번호가 올바르지 않습니다" }, { status: 401 });

  await setSessionCookie({ memberId: mem.id, role: mem.role, accountId: mem.accountId });
  return NextResponse.json({ ok: true, status: mem.status, role: mem.role });
}
