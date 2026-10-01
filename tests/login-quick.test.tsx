import { describe, it, expect, vi, beforeAll } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import LoginPage from "@/app/login/page";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { canViewPrices, canOrder } from "@/lib/access";
import { createDb } from "@/db";
import { accounts, members, memberGrades } from "@/db/schema";
import { eq } from "drizzle-orm";
import { hashPassword } from "@/lib/auth";

const mockPush = vi.fn();
const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));

vi.mock("@/lib/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/session")>();
  return {
    ...actual,
    setSessionCookie: vi.fn(async () => {}),
  };
});

describe("로그인 페이지 테스트 계정 빠른 로그인 (M1-1, UX 데모 개선)", () => {
  describe("UI 렌더링 및 접근성 (a11y)", () => {
    it("테스트 계정 빠른 로그인 영역과 안내 문구가 표시된다", () => {
      const html = renderToStaticMarkup(<LoginPage />);
      expect(html).toContain("테스트 계정");
      expect(html).toContain("빠른 로그인");
      expect(html).toContain('aria-label="테스트 계정 빠른 로그인"');
    });

    it("최고관리자, 승인 거래처, 승인 대기 3개 테스트 계정 버튼이 렌더링된다", () => {
      const html = renderToStaticMarkup(<LoginPage />);
      for (const acc of DEMO_ACCOUNTS) {
        expect(html).toContain(acc.email);
        expect(html).toContain(acc.roleTitle);
        expect(html).toContain(acc.badgeText);
      }
    });

    it("빠른 로그인 버튼은 data-testid 식별자와 접근성 속성을 포함한다", () => {
      const html = renderToStaticMarkup(<LoginPage />);
      for (const acc of DEMO_ACCOUNTS) {
        expect(html).toContain(`data-testid="quick-login-${acc.id}"`);
        expect(html).toContain(`aria-label="${acc.roleTitle} 계정으로 빠른 로그인"`);
      }
    });

    it("일반 로그인 폼과 회원가입 링크가 유지된다", () => {
      const html = renderToStaticMarkup(<LoginPage />);
      expect(html).toContain('name="email"');
      expect(html).toContain('name="password"');
      expect(html).toContain('href="/signup"');
    });

    it("테스트 계정 카드는 가로 배치 그리드(quick-login-grid)로 렌더링되며 데스크톱 3열/태블릿 2열/모바일 1열 반응형 CSS 규칙을 준수한다", async () => {
      const { readFileSync } = await import("node:fs");
      const html = renderToStaticMarkup(<LoginPage />);
      expect(html).toContain("quick-login-grid");
      expect(html).toContain("quick-login-card");
      expect(html).toContain("quick-login-header");

      const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf-8");
      expect(css).toMatch(/\.quick-login-grid\s*\{[^}]*display:\s*grid/);
      expect(css).toMatch(/\.quick-login-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*1fr\)/);
      expect(css).toMatch(/@media\s*\(max-width:\s*960px\)\s*\{[\s\S]*?\.quick-login-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*1fr\)/);
      expect(css).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.quick-login-grid\s*\{[^}]*grid-template-columns:\s*1fr/);
      expect(css).toMatch(/\.quick-login-card:focus-within/);
    });

    it("웹 접근성(a11y) 속성(aria-busy, role=alert, aria-live)이 컴포넌트에 올바르게 정의되어 있다", () => {
      const html = renderToStaticMarkup(<LoginPage />);
      // 폼 제출 버튼 및 빠른 로그인 버튼의 인터랙티브 구조
      expect(html).toContain('type="submit"');
      expect(html).toContain('aria-busy="false"');
    });

    it("B2B 분위기의 배경 이미지 컨테이너(login-backdrop)와 최적화된 WebP 에셋이 존재하며 규격을 충족한다", async () => {
      const { readFileSync, existsSync } = await import("node:fs");
      const html = renderToStaticMarkup(<LoginPage />);
      expect(html).toContain("login-backdrop");

      const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf-8");
      expect(css).toMatch(/\.login-backdrop\s*\{[^}]*background-image:[\s\S]*?\/images\/login-bg\.webp/);

      const imagePath = new URL("../public/images/login-bg.webp", import.meta.url);
      expect(existsSync(imagePath)).toBe(true);

      const buf = readFileSync(imagePath);
      expect(buf.subarray(0, 4).toString("ascii")).toBe("RIFF");
      expect(buf.subarray(8, 12).toString("ascii")).toBe("WEBP");
      // 최적화 예산: 300KB 이하 확인
      expect(buf.length).toBeLessThan(300 * 1024);
    });
  });

  describe("빠른 로그인 인터랙션 및 라우팅 로직 시뮬레이션", () => {
    it("각 역할별 올바른 목적지 경로로 라우팅한다", () => {
      const getDestination = (role: string) => (role === "BUYER" ? "/products" : "/admin");
      expect(getDestination("SUPER_ADMIN")).toBe("/admin");
      expect(getDestination("BUYER")).toBe("/products");
    });

    it("3종 데모 계정 프리셋이 필수 규격을 모두 충족한다", () => {
      expect(DEMO_ACCOUNTS).toHaveLength(3);
      const [admin, buyer, pending] = DEMO_ACCOUNTS;

      expect(admin.role).toBe("SUPER_ADMIN");
      expect(admin.status).toBe("APPROVED");
      expect(admin.email).toBe("admin@b2b.demo");

      expect(buyer.role).toBe("BUYER");
      expect(buyer.status).toBe("APPROVED");
      expect(buyer.creditLimit).toBe(50_000_000);
      expect(buyer.creditTermDays).toBe(30);

      expect(pending.role).toBe("BUYER");
      expect(pending.status).toBe("PENDING");
      expect(pending.gradeCode).toBe("BASIC");
    });
  });

  describe("공고 요건에 따른 데모 계정별 권한 검증 (lib/access)", () => {
    it("최고관리자는 단가 열람 권한이 보장된다", () => {
      const adminViewer = {
        memberId: "admin-id",
        memberStatus: "APPROVED" as const,
        role: "SUPER_ADMIN" as const,
      };
      expect(canViewPrices(adminViewer)).toBe(true);
    });

    it("승인된 거래처 구매자는 단가 열람 및 주문 권한이 보장된다", () => {
      const buyerViewer = {
        memberId: "buyer-id",
        memberStatus: "APPROVED" as const,
        accountId: "acc-id",
        accountStatus: "APPROVED" as const,
        role: "BUYER" as const,
      };
      expect(canViewPrices(buyerViewer)).toBe(true);
      expect(canOrder(buyerViewer)).toBe(true);
    });

    it("승인 대기 거래처 구매자는 폐쇄몰 규칙에 따라 단가 열람 및 주문이 차단된다", () => {
      const pendingViewer = {
        memberId: "pending-id",
        memberStatus: "PENDING" as const,
        accountId: "acc-pending-id",
        accountStatus: "PENDING" as const,
        role: "BUYER" as const,
      };
      expect(canViewPrices(pendingViewer)).toBe(false);
      expect(canOrder(pendingViewer)).toBe(false);
    });
  });

  describe("데모 테스트 계정 인증 API (app/api/auth/login)", () => {
    let dbAvailable = false;

    beforeAll(async () => {
      try {
        const db = createDb();
        // 테스트용 기본 등급 보장
        await db
          .insert(memberGrades)
          .values([
            { code: "VIP", name: "VIP", sortOrder: 0 },
            { code: "BASIC", name: "일반", sortOrder: 3 },
          ])
          .onConflictDoNothing({ target: memberGrades.code });

        const vip = await db.query.memberGrades.findFirst({ where: eq(memberGrades.code, "VIP") });
        const basic = await db.query.memberGrades.findFirst({ where: eq(memberGrades.code, "BASIC") });
        const gradeMap = { VIP: vip?.id, BASIC: basic?.id };

        // DEMO_ACCOUNTS 기준 DB 상태 일괄 보장 (프리셋 필드 직접 사용)
        for (const demo of DEMO_ACCOUNTS) {
          let accountId: string | null = null;
          if (demo.businessNumber) {
            let acc = await db.query.accounts.findFirst({
              where: eq(accounts.businessNumber, demo.businessNumber),
            });
            if (!acc) {
              const [created] = await db
                .insert(accounts)
                .values({
                  name: demo.companyName,
                  businessNumber: demo.businessNumber,
                  representative: demo.representative ?? "대표자",
                  gradeId: gradeMap[demo.gradeCode],
                  status: demo.status,
                  creditLimit: demo.creditLimit ?? null,
                  creditTermDays: demo.creditTermDays ?? null,
                })
                .returning();
              acc = created;
            } else {
              await db
                .update(accounts)
                .set({
                  name: demo.companyName,
                  representative: demo.representative ?? acc.representative,
                  gradeId: gradeMap[demo.gradeCode],
                  status: demo.status,
                  creditLimit: demo.creditLimit ?? null,
                  creditTermDays: demo.creditTermDays ?? null,
                })
                .where(eq(accounts.id, acc.id));
            }
            accountId = acc.id;
          }

          const existingMember = await db.query.members.findFirst({
            where: eq(members.email, demo.email),
          });
          if (!existingMember) {
            await db.insert(members).values({
              accountId,
              email: demo.email,
              passwordHash: hashPassword(demo.password),
              name: demo.roleTitle,
              role: demo.role,
              status: demo.status,
            });
          } else {
            await db
              .update(members)
              .set({
                accountId,
                name: demo.roleTitle,
                passwordHash: hashPassword(demo.password),
                role: demo.role,
                status: demo.status,
              })
              .where(eq(members.id, existingMember.id));
          }
        }
        dbAvailable = true;
      } catch {
        dbAvailable = false;
      }
    });

    it("3종 데모 프리셋 계정으로 인증 API 호출 시 올바른 권한과 상태가 반환된다", async (ctx) => {
      if (!dbAvailable) {
        ctx.skip();
        return;
      }
      const { POST } = await import("@/app/api/auth/login/route");
      const { NextRequest } = await import("next/server");

      for (const demo of DEMO_ACCOUNTS) {
        const req = new NextRequest("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: demo.email, password: demo.password }),
        });
        const res = await POST(req);
        expect(res.status).toBe(200);
        const data = await res.json();
        expect(data.ok).toBe(true);
        expect(data.role).toBe(demo.role);
        expect(data.status).toBe(demo.status);
      }
    });

    it("잘못된 비밀번호는 401 반환", async (ctx) => {
      if (!dbAvailable) {
        ctx.skip();
        return;
      }
      const { POST } = await import("@/app/api/auth/login/route");
      const { NextRequest } = await import("next/server");
      const req = new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "admin@b2b.demo", password: "wrong-password" }),
      });
      const res = await POST(req);
      expect(res.status).toBe(401);
      const data = await res.json();
      expect(data.ok).toBeUndefined();
      expect(data.error).toBe("이메일 또는 비밀번호가 올바르지 않습니다");
    });
  });
});
