import { NextResponse } from "next/server";
import { createDb } from "@/db";
import { drainOutbox } from "@/lib/outbox";
import { requireAdmin } from "@/lib/session";

// 데모: 관리자 수동 drain. 운영에서는 cron/워커로 주기 호출.
export async function POST() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "관리자 권한 필요" }, { status: 403 });
  const n = await drainOutbox(createDb());
  return NextResponse.json({ published: n });
}
