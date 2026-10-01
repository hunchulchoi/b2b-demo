const STORAGE_KEY = "b2b-demo-notice-dismissed";

export function shouldShowDemoNotice(storage: Pick<Storage, "getItem">): boolean {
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
