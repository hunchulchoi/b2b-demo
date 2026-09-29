import { scryptSync, randomBytes, timingSafeEqual, createHmac } from "node:crypto";

// ── 비밀번호 해시 (scrypt, salt 내장) ────────────────────────────────────────

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("base64url");
  const hash = scryptSync(password, salt, 32).toString("base64url");
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split(":");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const computed = scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, "base64url");
  return computed.length === expected.length && timingSafeEqual(computed, expected);
}

// ── 세션 토큰 (HMAC 서명 쿠키) ────────────────────────────────────────────────

export interface SessionPayload {
  memberId: string;
  role: string;
  accountId?: string | null;
}

const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function signSession(payload: SessionPayload, secret: string, ttlSec: number): string {
  const body = b64u(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec }));
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySession(token: string, secret: string): SessionPayload | null {
  const dot = token.lastIndexOf(".");
  if (dot < 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString());
    if (typeof parsed.exp !== "number" || parsed.exp * 1000 < Date.now()) return null;
    if (typeof parsed.memberId !== "string" || typeof parsed.role !== "string") return null;
    return { memberId: parsed.memberId, role: parsed.role, accountId: parsed.accountId ?? null };
  } catch {
    return null;
  }
}

export const SESSION_COOKIE = "b2b_session";
export const SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7일

export function sessionSecret(): string {
  return process.env.SESSION_SECRET ?? "dev-only-secret-change-me";
}
