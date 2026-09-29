import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import {
  accounts,
  members,
  memberGrades,
  products,
  gradePrices,
  specialPrices,
  priceChangeLogs,
} from "@/db/schema";
import {
  resolvePrice,
  calcVat,
  calcLineAmounts,
  calcShippingFee,
  setGradePrice,
  setSpecialPrice,
  PriceError,
} from "@/lib/pricing";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);
const HOUR = 3600_000;

let gradeId: string;
let accountId: string;
let productId: string;

async function makeAccount() {
  const u = uniq();
  const [acc] = await db
    .insert(accounts)
    .values({
      name: `테스트-${u}`,
      businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
      representative: "대표",
      status: "APPROVED",
      gradeId,
    })
    .returning();
  return acc.id;
}

async function makeProduct(basePrice = 10000) {
  const [p] = await db
    .insert(products)
    .values({ sku: `PRC-${uniq()}`, name: `단가테스트 ${uniq()}`, basePrice })
    .returning();
  return p.id;
}

beforeAll(async () => {
  const [g] = await db
    .insert(memberGrades)
    .values({ code: `G${uniq().toUpperCase()}`, name: "테스트등급" })
    .returning();
  gradeId = g.id;
});

describe("단가 우선순위 (RULE-P1~P4)", () => {
  it("AC-01 특단가 > 등급단가 > 기준가", async () => {
    const accId = await makeAccount();
    const pid = await makeProduct(10000);
    await setGradePrice(db, gradeId, pid, 9000);
    await setSpecialPrice(db, accId, pid, 8000, new Date(Date.now() - HOUR), new Date(Date.now() + HOUR));
    const r = await resolvePrice(db, accId, pid);
    expect(r.price).toBe(8000);
    expect(r.source).toBe("SPECIAL");
  });

  it("AC-02 특단가 만료 시 등급단가 폴백", async () => {
    const accId = await makeAccount();
    const pid = await makeProduct(10000);
    await setGradePrice(db, gradeId, pid, 9000);
    await setSpecialPrice(db, accId, pid, 8000, new Date(Date.now() - 2 * HOUR), new Date(Date.now() - HOUR));
    const r = await resolvePrice(db, accId, pid);
    expect(r.price).toBe(9000);
    expect(r.source).toBe("GRADE");
  });

  it("AC-03 유효 특단가 복수 시 valid_from 최신 건", async () => {
    const accId = await makeAccount();
    const pid = await makeProduct(10000);
    const now = Date.now();
    await setSpecialPrice(db, accId, pid, 8000, new Date(now - 2 * HOUR), new Date(now + HOUR));
    await setSpecialPrice(db, accId, pid, 7500, new Date(now - HOUR), new Date(now + HOUR));
    const r = await resolvePrice(db, accId, pid);
    expect(r.price).toBe(7500);
    expect(r.source).toBe("SPECIAL");
  });

  it("AC-04 특단가·등급단가 없으면 기준가", async () => {
    const accId = await makeAccount();
    const pid = await makeProduct(12345);
    const r = await resolvePrice(db, accId, pid);
    expect(r.price).toBe(12345);
    expect(r.source).toBe("BASE");
  });

  it("등급 미배정 거래처는 기준가", async () => {
    const u = uniq();
    const [acc] = await db
      .insert(accounts)
      .values({ name: `무등급-${u}`, businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9), representative: "대표" })
      .returning();
    const pid = await makeProduct(7777);
    const r = await resolvePrice(db, acc.id, pid);
    expect(r.price).toBe(7777);
    expect(r.source).toBe("BASE");
  });
});

describe("부가세 (RULE-V)", () => {
  it("AC-07 라인 부가세 = round(공급가×0.1)", () => {
    expect(calcVat(10500, "TAXABLE")).toBe(1050);
    expect(calcVat(10500, "EXEMPT")).toBe(0);
    expect(calcVat(1055, "TAXABLE")).toBe(106); // 반올림
  });

  it("AC-08 혼합 주문 라인별 계산", () => {
    const lines = calcLineAmounts([
      { unitPrice: 10000, qty: 2, taxType: "TAXABLE" },
      { unitPrice: 5000, qty: 1, taxType: "EXEMPT" },
    ]);
    expect(lines[0]).toMatchObject({ supplyAmount: 20000, vatAmount: 2000 });
    expect(lines[1]).toMatchObject({ supplyAmount: 5000, vatAmount: 0 });
  });
});

describe("배송비 (RULE-S)", () => {
  it("AC-09 공급가 99,999원 → 배송비 부과", async () => {
    const accId = await makeAccount();
    expect(await calcShippingFee(db, accId, 99999)).toBe(3000);
  });

  it("AC-10 공급가 100,000원 → 무료", async () => {
    const accId = await makeAccount();
    expect(await calcShippingFee(db, accId, 100000)).toBe(0);
  });

  it("AC-11 거래처 override 적용", async () => {
    const u = uniq();
    const [acc] = await db
      .insert(accounts)
      .values({
        name: `우대-${u}`,
        businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
        representative: "대표",
        shippingFee: 2500,
        freeShippingThreshold: 50000,
      })
      .returning();
    expect(await calcShippingFee(db, acc.id, 49999)).toBe(2500);
    expect(await calcShippingFee(db, acc.id, 60000)).toBe(0);
  });
});

describe("단가 변경 이력 (RULE-P8)", () => {
  it("등급단가·특단가 변경 시 before/after 로그", async () => {
    const accId = await makeAccount();
    const pid = await makeProduct(10000);
    await setGradePrice(db, gradeId, pid, 9000, { reason: "최초 설정" });
    await setGradePrice(db, gradeId, pid, 8500, { reason: "조정" });
    await setSpecialPrice(db, accId, pid, 8000, new Date(Date.now() - HOUR), new Date(Date.now() + HOUR), { reason: "계약" });

    const logs = await db.query.priceChangeLogs.findMany({
      where: eq(priceChangeLogs.productId, pid),
    });
    const grade = logs.filter((l) => l.scope === "GRADE");
    const special = logs.filter((l) => l.scope === "SPECIAL");
    expect(grade.length).toBe(2);
    expect(grade[0].beforePrice).toBeNull();
    expect(grade[1].beforePrice).toBe(9000);
    expect(grade[1].afterPrice).toBe(8500);
    expect(special.length).toBe(1);
    expect(special[0].reason).toBe("계약");
  });
});
