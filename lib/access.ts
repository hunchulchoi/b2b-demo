// RULE-P5: 미승인/비로그인 사용자에게 단가 비노출 — 폐쇄몰 접근 제어

export interface Viewer {
  memberId: string | null;
  memberStatus: string | null;
  accountId?: string | null;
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

export function maskProduct<T extends ProductLike>(p: T): Omit<T, "basePrice"> & { basePrice: null } {
  return { ...p, basePrice: null };
}

/** 상품 응답 직렬화 — 권한 없으면 가격 null + priceHidden 플래그. resolvedPrice는 M1-6 엔진 결과 */
export function serializeProduct<T extends ProductLike>(
  p: T,
  v: Viewer,
  resolvedPrice?: number | null,
) {
  const visible = canViewPrices(v);
  const price = visible ? (resolvedPrice ?? p.basePrice) : null;
  return {
    ...p,
    basePrice: visible ? p.basePrice : null,
    price,
    priceSource: visible ? (resolvedPrice != null ? "RESOLVED" : "BASE") : null,
    priceHidden: !visible,
  };
}
