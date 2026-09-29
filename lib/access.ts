// RULE-P5: 미승인/비로그인 사용자에게 단가 비노출 — 폐쇄몰 접근 제어

export interface Viewer {
  memberId: string | null;
  memberStatus: string | null;
  accountStatus?: string | null;
  role: string | null;
}

const ADMIN_ROLES = new Set(["SUPER_ADMIN", "OPERATOR", "ACCOUNTANT"]);

/** 단가 열람 가능 여부 — 승인된 거래처 소속 회원 또는 관리자 */
export function canViewPrices(v: Viewer): boolean {
  if (v.role && ADMIN_ROLES.has(v.role)) return true;
  return v.memberStatus === "APPROVED" && (v.accountStatus ?? "APPROVED") === "APPROVED";
}

/** 주문·견적·장바구니 등 거래 행위 가능 여부 */
export function canOrder(v: Viewer): boolean {
  return v.memberStatus === "APPROVED" && (v.accountStatus ?? "APPROVED") === "APPROVED";
}

interface ProductLike {
  basePrice: number;
  [k: string]: unknown;
}

export function maskProduct<T extends ProductLike>(p: T): T & { basePrice: null } {
  return { ...p, basePrice: null };
}

/** 상품 응답 직렬화 — 권한 없으면 가격 null + priceHidden 플래그 */
export function serializeProduct<T extends ProductLike>(p: T, v: Viewer) {
  const visible = canViewPrices(v);
  return {
    ...p,
    basePrice: visible ? p.basePrice : null,
    price: visible ? p.basePrice : null, // M1-6에서 resolvedPrice로 교체
    priceHidden: !visible,
  };
}
