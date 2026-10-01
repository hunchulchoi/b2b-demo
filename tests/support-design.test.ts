import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf-8");

describe("고객센터 및 읽기 편한 공통 타이포그래피", () => {
  it("기본 본문과 주요 입력·버튼 글자를 15px로 제공한다", () => {
    expect(css).toMatch(/body\s*\{[^}]*font-size:\s*15px/i);
    expect(css).toMatch(/\.form input\s*\{[^}]*font-size:\s*15px/i);
    expect(css).toMatch(/\.form textarea\s*\{[^}]*font-size:\s*15px/i);
    expect(css).toMatch(/\.btn\s*\{[^}]*font-size:\s*15px/i);
  });

  it("고객센터 소개와 운영 시간, 큰 질문 제목을 위한 스타일을 제공한다", () => {
    expect(css).toMatch(/\.notice-box\s*\{[^}]*\}\s*\/\* ── 고객센터/);
    expect(css).toMatch(/\.support-intro\s*\{/);
    expect(css).toMatch(/\.support-service-hours\s*\{/);
    expect(css).toMatch(/\.support-summary-title\s*\{[^}]*font-size:\s*17px/i);
    expect(css).toMatch(/\.accordion-body\s*\{[^}]*font-size:\s*15px/i);
    expect(css).toMatch(/@media\s*\(max-width:\s*767px\)[\s\S]*?\.support-intro-title\s*\{[^}]*font-size:\s*22px/i);
  });
});
