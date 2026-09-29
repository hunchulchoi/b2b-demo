import { NextResponse } from "next/server";
import { createDb } from "@/db";
import { sweepExpiredPayments } from "@/lib/services/payments";
import { requireRole } from "@/lib/rbac";

// 데모: 관리자 수동 sweep. 운영은 cron에서 주기 호출 (scripts/sweep.ts)
export async function POST() {
  const admin = await requireRole("sweep");
  if (!admin) return NextResponse.json({ error: "관리자 권한 필요" }, { status: 403 });
  const n = await sweepExpiredPayments(createDb());
  return NextResponse.json({ cancelled: n });
}
