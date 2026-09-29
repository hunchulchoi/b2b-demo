import { createHmac, timingSafeEqual } from "node:crypto";

const secret = () => {
  const s = process.env.PG_WEBHOOK_SECRET;
  // 운영에서 시크릿 미설정 시 fail-open 금지 — 위조 콜백으로 미입금 PAID 전이 위험
  if (!s && process.env.NODE_ENV === "production")
    throw new Error("PG_WEBHOOK_SECRET 미설정 — 운영에서는 필수");
  return s ?? "dev-webhook-secret";
};

export function signWebhook(rawBody: string, s = secret()): string {
  return createHmac("sha256", s).update(rawBody).digest("hex");
}

export function verifyWebhook(rawBody: string, signature: string): boolean {
  const expected = signWebhook(rawBody);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
