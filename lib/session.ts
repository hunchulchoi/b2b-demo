import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { members, accounts } from "@/db/schema";
import {
  verifySession,
  SESSION_COOKIE,
  SESSION_TTL_SEC,
  sessionSecret,
  signSession,
  type SessionPayload,
} from "@/lib/auth";

export interface CurrentMember {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  accountId: string | null;
  accountName?: string | null;
  accountStatus?: string | null;
}

export async function getSession(): Promise<CurrentMember | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = verifySession(token, sessionSecret());
  if (!payload) return null;

  const db = createDb();
  const mem = await db.query.members.findFirst({ where: eq(members.id, payload.memberId) });
  if (!mem) return null;
  let accountName: string | null = null;
  let accountStatus: string | null = null;
  if (mem.accountId) {
    const acc = await db.query.accounts.findFirst({ where: eq(accounts.id, mem.accountId) });
    accountName = acc?.name ?? null;
    accountStatus = acc?.status ?? null;
  }
  return {
    id: mem.id,
    email: mem.email,
    name: mem.name,
    role: mem.role,
    status: mem.status,
    accountId: mem.accountId,
    accountName,
    accountStatus,
  };
}

export async function setSessionCookie(payload: SessionPayload) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, signSession(payload, sessionSecret(), SESSION_TTL_SEC), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SEC,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export function isAdmin(role: string) {
  return role === "SUPER_ADMIN" || role === "OPERATOR" || role === "ACCOUNTANT";
}

export async function requireAdmin(): Promise<CurrentMember | null> {
  const me = await getSession();
  return me && isAdmin(me.role) ? me : null;
}
