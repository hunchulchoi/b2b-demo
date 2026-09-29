import { getSession } from "@/lib/session";
import type { Viewer } from "@/lib/access";

/** 현재 요청의 Viewer — 비로그인은 전부 null */
export async function currentViewer(): Promise<Viewer> {
  const me = await getSession();
  if (!me) return { memberId: null, memberStatus: null, accountStatus: null, role: null };
  return {
    memberId: me.id,
    memberStatus: me.status,
    accountId: me.accountId,
    accountStatus: me.accountStatus ?? null,
    role: me.role,
  };
}
