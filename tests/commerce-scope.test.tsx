import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Home from "@/app/page";
import Login from "@/app/login/page";
import CsvUpload from "@/app/quick-order/csv-upload";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { getSession } from "@/lib/session";

vi.mock("@/lib/session", () => ({ getSession: vi.fn(async () => null) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

const csvNotice = "구매자 CSV 발주는 데모 확장 기능입니다. MVP 포함 여부는 별도 합의가 필요합니다.";
const creditNotice = "후불·월마감(Net 30)은 미확정·별도 견적 대상이며 현재 주문 화면에서는 선택할 수 없습니다.";

describe("공고와 데모 기능 범위 안내", () => {
  it("비로그인 홈에서 CSV 발주를 계약 확정 기능처럼 안내하지 않는다", async () => {
    const html = renderToStaticMarkup(await Home());
    expect(html).toContain(csvNotice);
    expect(html).toContain("로그인 후 퀵오더 이용");
  });

  it("로그인 홈에서도 CSV 확장 범위를 알리고 기존 진입점을 유지한다", async () => {
    vi.mocked(getSession).mockResolvedValueOnce({ id: "m", role: "BUYER" } as Awaited<ReturnType<typeof getSession>>);
    const html = renderToStaticMarkup(await Home());
    expect(html).toContain(csvNotice);
    const card = html.split('<li class="b2b-step-card step-2">')[1].split('</li>')[0];
    expect(card).toMatch(/<a[^>]*href="\/quick-order"[^>]*>대량 퀵오더 \/ CSV 데모 →<\/a>/);
    expect(card).toContain("장바구니에 담은 뒤 견적 요청 또는 무통장 발주");
  });

  it("CSV 파일 선택 버튼 옆에 데모 범위를 직접 안내한다", () => {
    const html = renderToStaticMarkup(<CsvUpload />);
    expect(html).toContain(csvNotice);
    expect(html).toContain("CSV 업로드 (데모)");
    expect(html).toContain('accept=".csv,text/csv"');
  });

  it("로그인은 후불을 사용 가능한 주문 기능으로 소개하지 않는다", () => {
    const html = renderToStaticMarkup(<Login />);
    expect(html).toContain(creditNotice);
    expect(DEMO_ACCOUNTS.find(a => a.id === "buyer")!.description).not.toContain("후불");
    expect(DEMO_ACCOUNTS.find(a => a.id === "buyer")!.description).toContain("무통장 발주");
    expect(html).toContain('data-testid="quick-login-buyer"');
  });
});
