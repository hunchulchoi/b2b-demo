const STORAGE_KEY = "b2b-demo-notice-dismissed";

export function shouldShowDemoNotice(
  storage: Pick<Storage, "getItem">,
  pathname?: string | null,
): boolean {
  // 메인 페이지('/')에서만 데모 안내 팝업 노출 (검색 및 타 상세 페이지 노출 차단)
  if (pathname !== undefined && pathname !== null) {
    const cleanPath = pathname.split("?")[0];
    if (cleanPath !== "/") return false;
  }
  try {
    return storage.getItem(STORAGE_KEY) !== "1";
  } catch {
    return true;
  }
}

export function rememberDemoNotice(storage: Pick<Storage, "setItem">): void {
  try {
    storage.setItem(STORAGE_KEY, "1");
  } catch {
    // 저장소 사용이 불가능해도 팝업 닫기는 계속 동작한다.
  }
}

