import { createHmac, timingSafeEqual } from "node:crypto";

const secret = () => process.env.PG_WEBHOOK_SECRET ?? "dev-webhook-secret";

export function signWebhook(rawBody: string, s = secret()): string {
  return createHmac("sha256", s).update(rawBody).digest("hex");
}

export function verifyWebhook(rawBody: string, signature: string): boolean {
  const expected = signWebhook(rawBody);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
