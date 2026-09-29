import { describe, it, expect, beforeAll } from "vitest";
import { createDb } from "@/db";
import { accounts, members, approvalHistories } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  registerCompany,
  approveMember,
  rejectMember,
  RegistrationError,
} from "@/lib/services/registration";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 10);

function signupInput(over: Record<string, string> = {}) {
  const u = uniq();
  return {
    companyName: `테스트상사-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "홍길동",
    memberName: "김담당",
    email: `buyer-${u}@test.com`,
    password: "password123!",
    ...over,
  };
}

describe("기업 회원가입 (M1-1)", () => {
  it("가입 시 account·member가 PENDING으로 생성된다", async () => {
    const r = await registerCompany(db, signupInput());
    const acc = await db.query.accounts.findFirst({ where: eq(accounts.id, r.accountId) });
    const mem = await db.query.members.findFirst({ where: eq(members.id, r.memberId) });
    expect(acc?.status).toBe("PENDING");
    expect(mem?.status).toBe("PENDING");
    expect(mem?.role).toBe("BUYER");
    expect(mem?.accountId).toBe(acc?.id);
    // 비밀번호는 해시 저장
    expect(mem?.passwordHash).toMatch(/^scrypt:/);
  });

  it("사업자등록번호 10자리 숫자가 아니면 거부", async () => {
    await expect(registerCompany(db, signupInput({ businessNumber: "123" }))).rejects.toThrow(
      RegistrationError,
    );
  });

  it("중복 이메일 거부", async () => {
    const input = signupInput();
    await registerCompany(db, input);
    await expect(
      registerCompany(db, signupInput({ email: input.email })),
    ).rejects.toThrow(RegistrationError);
  });

  it("중복 사업자등록번호 거부", async () => {
    const input = signupInput();
    await registerCompany(db, input);
    await expect(
      registerCompany(db, signupInput({ businessNumber: input.businessNumber })),
    ).rejects.toThrow(RegistrationError);
  });
});

describe("승인/반려 워크플로우 (M1-1)", () => {
  let adminId: string;

  beforeAll(async () => {
    const [admin] = await db
      .insert(members)
      .values({
        email: `admin-${uniq()}@test.com`,
        passwordHash: hashPassword("admin123!"),
        name: "관리자",
        role: "SUPER_ADMIN",
        status: "APPROVED",
      })
      .returning();
    adminId = admin.id;
  });

  it("승인 시 member·account 모두 APPROVED + 이력 기록", async () => {
    const r = await registerCompany(db, signupInput());
    await approveMember(db, r.memberId, adminId);

    const mem = await db.query.members.findFirst({ where: eq(members.id, r.memberId) });
    const acc = await db.query.accounts.findFirst({ where: eq(accounts.id, r.accountId) });
    expect(mem?.status).toBe("APPROVED");
    expect(acc?.status).toBe("APPROVED");

    const hist = await db.query.approvalHistories.findFirst({
      where: eq(approvalHistories.memberId, r.memberId),
    });
    expect(hist?.action).toBe("APPROVED");
    expect(hist?.actorId).toBe(adminId);
  });

  it("반려 시 REJECTED + 사유 필수 이력", async () => {
    const r = await registerCompany(db, signupInput());
    await rejectMember(db, r.memberId, adminId, "서류 미비");

    const mem = await db.query.members.findFirst({ where: eq(members.id, r.memberId) });
    const acc = await db.query.accounts.findFirst({ where: eq(accounts.id, r.accountId) });
    expect(mem?.status).toBe("REJECTED");
    expect(acc?.status).toBe("REJECTED");

    const hist = await db.query.approvalHistories.findFirst({
      where: eq(approvalHistories.memberId, r.memberId),
    });
    expect(hist?.action).toBe("REJECTED");
    expect(hist?.reason).toBe("서류 미비");
  });

  it("반려 사유 없이 반려 불가", async () => {
    const r = await registerCompany(db, signupInput());
    await expect(rejectMember(db, r.memberId, adminId, "")).rejects.toThrow(RegistrationError);
  });

  it("이미 처리된 회원 재처리 불가", async () => {
    const r = await registerCompany(db, signupInput());
    await approveMember(db, r.memberId, adminId);
    await expect(approveMember(db, r.memberId, adminId)).rejects.toThrow(RegistrationError);
  });
});
