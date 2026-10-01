import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

describe("데모 팝업 생명주기", () => {
  it("최초 진입에 열고 숨김을 선택한 탭에서는 열지 않는다", async () => {
    const { shouldShowDemoNotice, rememberDemoNotice } = await import("@/lib/demo-notice");
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    expect(shouldShowDemoNotice(storage)).toBe(true);
    rememberDemoNotice(storage);
    expect(shouldShowDemoNotice(storage)).toBe(false);
    expect(shouldShowDemoNotice({ getItem: () => null })).toBe(true);
  });

  it("메인(/) 경로에서만 표시되고 검색/상품 등 기타 경로에서는 팝업이 노출되지 않는다", async () => {
    const { shouldShowDemoNotice } = await import("@/lib/demo-notice");
    const storage = { getItem: () => null };

    // 메인 홈('/')에서는 표시
    expect(shouldShowDemoNotice(storage, "/")).toBe(true);

    // 검색 및 타 페이지에서는 미표시
    expect(shouldShowDemoNotice(storage, "/products")).toBe(false);
    expect(shouldShowDemoNotice(storage, "/products?q=bolt")).toBe(false);
    expect(shouldShowDemoNotice(storage, "/search")).toBe(false);
    expect(shouldShowDemoNotice(storage, "/support")).toBe(false);
  });

  it("저장소가 차단되어도 안내와 닫기 동작을 막지 않는다", async () => {
    const { shouldShowDemoNotice, rememberDemoNotice } = await import("@/lib/demo-notice");
    expect(shouldShowDemoNotice({ getItem: () => { throw Error("blocked"); } })).toBe(true);
    expect(() => rememberDemoNotice({ setItem: () => { throw Error("blocked"); } })).not.toThrow();
  });
});

