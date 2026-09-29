import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { getPg } from "@/lib/pg";
import { handlePgWebhook, PaymentServiceError } from "@/lib/services/pg-payments";

// PG 입금 콜백 — 가상계좌 입금 등 비동기 상태 통지
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const signature = req.headers.get("x-pg-signature") ?? "";
  try {
    const r = await handlePgWebhook(createDb(), getPg(), raw, signature);
    return NextResponse.json(r);
  } catch (e) {
    if (e instanceof PaymentServiceError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
