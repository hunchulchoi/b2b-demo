import { describe, expect, it } from "vitest";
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
  it("저장소가 차단되어도 안내와 닫기 동작을 막지 않는다", async () => {
    const { shouldShowDemoNotice, rememberDemoNotice } = await import("@/lib/demo-notice");
    expect(shouldShowDemoNotice({ getItem: () => { throw Error("blocked"); } })).toBe(true);
    expect(() => rememberDemoNotice({ setItem: () => { throw Error("blocked"); } })).not.toThrow();
  });
});
