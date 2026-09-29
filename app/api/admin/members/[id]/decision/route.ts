import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { approveMember, rejectMember, RegistrationError } from "@/lib/services/registration";
import { requireRole } from "@/lib/rbac";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireRole("members");
  if (!admin) return NextResponse.json({ error: "관리자 권한 필요" }, { status: 403 });

  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const action = body.action as string;
  const reason = String(body.reason ?? "");

  try {
    if (action === "approve") await approveMember(createDb(), id, admin.id);
    else if (action === "reject") await rejectMember(createDb(), id, admin.id, reason);
    else return NextResponse.json({ error: "action은 approve|reject" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof RegistrationError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
