import { getSession, type CurrentMember } from "@/lib/session";

/**
 * M4-3 역할 기반 권한 분리
 * - SUPER_ADMIN: 전 권한
 * - OPERATOR: 운영 — 가입승인/견적/주문/송장/문의/상품·특단가 대량작업/공지
 * - ACCOUNTANT: 정산 — 입금확인/결제취소·수동환불/매출·미수금/여신·자동취소 배치
 */
export type AdminAction =
  | "members"
  | "quotes"
  | "orders"
  | "shipments"
  | "inquiries"
  | "content" // 공지/FAQ
  | "bulk"
  | "payments" // 입금확인
  | "refunds" // 결제취소/수동환불
  | "analytics"
  | "credit"
  | "sweep";

const PERMS: Record<AdminAction, readonly string[]> = {
  members: ["SUPER_ADMIN", "OPERATOR"],
  quotes: ["SUPER_ADMIN", "OPERATOR"],
  orders: ["SUPER_ADMIN", "OPERATOR"],
  shipments: ["SUPER_ADMIN", "OPERATOR"],
  inquiries: ["SUPER_ADMIN", "OPERATOR"],
  content: ["SUPER_ADMIN", "OPERATOR"],
  bulk: ["SUPER_ADMIN", "OPERATOR"],
  payments: ["SUPER_ADMIN", "ACCOUNTANT"],
  refunds: ["SUPER_ADMIN", "ACCOUNTANT"],
  analytics: ["SUPER_ADMIN", "ACCOUNTANT"],
  credit: ["SUPER_ADMIN", "ACCOUNTANT"],
  sweep: ["SUPER_ADMIN", "ACCOUNTANT"],
};

export function can(role: string, action: AdminAction): boolean {
  return PERMS[action].includes(role);
}

/** 세션 + 액션 권한 확인 — 권한 없으면 null */
export async function requireRole(action: AdminAction): Promise<CurrentMember | null> {
  const me = await getSession();
  if (!me || !can(me.role, action)) return null;
  return me;
}
