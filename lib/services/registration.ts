import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { accounts, members, approvalHistories } from "@/db/schema";
import { hashPassword } from "@/lib/auth";

export class RegistrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RegistrationError";
  }
}

export interface RegisterCompanyInput {
  companyName: string;
  businessNumber: string;
  representative: string;
  memberName: string;
  email: string;
  password: string;
  businessLicenseUrl?: string | null;
}

/** 기업 회원가입 — account+member를 PENDING으로 생성 (트랜잭션) */
export async function registerCompany(db: Db, input: RegisterCompanyInput) {
  const bizNo = input.businessNumber.replace(/-/g, "");
  if (!/^\d{10}$/.test(bizNo)) throw new RegistrationError("사업자등록번호는 10자리 숫자입니다");
  if (!input.companyName.trim()) throw new RegistrationError("기업명을 입력하세요");
  if (!input.representative.trim()) throw new RegistrationError("대표자명을 입력하세요");
  if (!input.memberName.trim()) throw new RegistrationError("담당자명을 입력하세요");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))
    throw new RegistrationError("이메일 형식이 올바르지 않습니다");
  if (input.password.length < 8)
    throw new RegistrationError("비밀번호는 8자 이상이어야 합니다");

  const dupEmail = await db.query.members.findFirst({ where: eq(members.email, input.email) });
  if (dupEmail) throw new RegistrationError("이미 사용 중인 이메일입니다");
  const dupBiz = await db.query.accounts.findFirst({
    where: eq(accounts.businessNumber, bizNo),
  });
  if (dupBiz) throw new RegistrationError("이미 등록된 사업자등록번호입니다");

  return db.transaction(async (tx) => {
    const [acc] = await tx
      .insert(accounts)
      .values({
        name: input.companyName,
        businessNumber: bizNo,
        representative: input.representative,
        businessLicenseUrl: input.businessLicenseUrl ?? null,
      })
      .returning({ id: accounts.id });
    const [mem] = await tx
      .insert(members)
      .values({
        accountId: acc.id,
        email: input.email,
        passwordHash: hashPassword(input.password),
        name: input.memberName,
        role: "BUYER",
        status: "PENDING",
      })
      .returning({ id: members.id });
    return { accountId: acc.id, memberId: mem.id };
  });
}

async function transitionMember(
  db: Db,
  memberId: string,
  actorId: string,
  action: "APPROVED" | "REJECTED",
  reason?: string,
) {
  return db.transaction(async (tx) => {
    const mem = await tx.query.members.findFirst({ where: eq(members.id, memberId) });
    if (!mem) throw new RegistrationError("회원을 찾을 수 없습니다");
    if (mem.status !== "PENDING") throw new RegistrationError("이미 처리된 회원입니다");
    if (!mem.accountId) throw new RegistrationError("거래처가 없는 회원입니다");

    await tx.update(members).set({ status: action, updatedAt: new Date() }).where(eq(members.id, memberId));
    await tx
      .update(accounts)
      .set({ status: action, updatedAt: new Date() })
      .where(eq(accounts.id, mem.accountId));
    await tx.insert(approvalHistories).values({ memberId, action, actorId, reason });
  });
}

export function approveMember(db: Db, memberId: string, actorId: string) {
  return transitionMember(db, memberId, actorId, "APPROVED");
}

export async function rejectMember(db: Db, memberId: string, actorId: string, reason: string) {
  if (!reason.trim()) throw new RegistrationError("반려 사유를 입력하세요");
  return transitionMember(db, memberId, actorId, "REJECTED", reason);
}
