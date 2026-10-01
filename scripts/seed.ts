import { eq } from "drizzle-orm";
import { createDb } from "../db";
import { accounts, members, memberGrades, settings, categories, products } from "../db/schema";
import { hashPassword } from "../lib/auth";
import { DEMO_ACCOUNTS } from "../lib/demo-accounts";
import { seedSupportDemo } from "../lib/demo-support";
import { seedCommerceDemo } from "../lib/demo-commerce";
import { indexProduct } from "../lib/search";

async function main() {
  const db = createDb();

  const grades = [
    { code: "VIP", name: "VIP", sortOrder: 0 },
    { code: "GOLD", name: "골드", sortOrder: 1 },
    { code: "SILVER", name: "실버", sortOrder: 2 },
    { code: "BASIC", name: "일반", sortOrder: 3 },
  ];
  for (const g of grades)
    await db.insert(memberGrades).values(g).onConflictDoNothing({ target: memberGrades.code });

  const vipGrade = await db.query.memberGrades.findFirst({ where: eq(memberGrades.code, "VIP") });
  const basicGrade = await db.query.memberGrades.findFirst({ where: eq(memberGrades.code, "BASIC") });
  const gradeMap = { VIP: vipGrade?.id, BASIC: basicGrade?.id };

  // 1. 데모 계정 프리셋 시드 (DEMO_ACCOUNTS 기준 일괄 보장)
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
      console.log(`demo member 생성: ${demo.email}`);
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

  // 2. 환경변수로 지정된 별도 운영 관리자가 있는 경우 함께 시드
  const envAdminEmail = process.env.ADMIN_EMAIL;
  if (envAdminEmail && !DEMO_ACCOUNTS.some((a) => a.email === envAdminEmail)) {
    const envAdmin = await db.query.members.findFirst({ where: eq(members.email, envAdminEmail) });
    if (!envAdmin) {
      await db.insert(members).values({
        email: envAdminEmail,
        passwordHash: hashPassword(process.env.ADMIN_PASSWORD ?? "admin1234!"),
        name: "운영최고관리자",
        role: "SUPER_ADMIN",
        status: "APPROVED",
      });
      console.log(`env admin 생성: ${envAdminEmail}`);
    }
  }

  await db
    .insert(settings)
    .values([
      { key: "shipping.fee", value: 3000 },
      { key: "shipping.free_threshold", value: 100000 },
      { key: "quote.valid_days", value: 14 },
      { key: "payment.bank_transfer_hours", value: 48 },
    ])
    .onConflictDoNothing({ target: settings.key });

  // 샘플 카테고리·상품
  const catSeeds = ["패스너/볼트", "전기자재", "포장자재"];
  for (const [i, name] of catSeeds.entries()) {
    await db
      .insert(categories)
      .values({ name, sortOrder: i })
      .onConflictDoNothing();
  }
  const cats = await db.query.categories.findMany();
  const catId = (name: string) => cats.find((c) => c.name === name)?.id;

  const productSeeds = [
    { sku: "FST-M8-30", name: "스테인리스 육각볼트 M8×30", cat: "패스너/볼트", basePrice: 120, moq: 100, orderMultiple: 50, unit: "EA", stockQty: 50000 },
    { sku: "FST-NUT-M8", name: "스테인리스 너트 M8", cat: "패스너/볼트", basePrice: 45, moq: 200, orderMultiple: 100, unit: "EA", stockQty: 80000 },
    { sku: "ELC-CBL-25", name: "CV 케이블 2.5sq (m)", cat: "전기자재", basePrice: 1850, moq: 10, orderMultiple: 10, unit: "M", stockQty: 5000 },
    { sku: "ELC-BRK-20A", name: "차단기 20A 2P", cat: "전기자재", basePrice: 12500, moq: 10, orderMultiple: 5, unit: "EA", stockQty: 400 },
    { sku: "PKG-BOX-M", name: "골판지 박스 M (420×310×280)", cat: "포장자재", basePrice: 680, moq: 50, orderMultiple: 50, unit: "EA", stockQty: 12000, taxType: "TAXABLE" as const },
    { sku: "PKG-TAPE-48", name: "OPP 테이프 48mm×80m", cat: "포장자재", basePrice: 950, moq: 40, orderMultiple: 10, unit: "EA", stockQty: 8000 },
    { sku: "PKG-LABEL-A7", name: "방수 라벨지 A7 (100매)", cat: "포장자재", basePrice: 4200, moq: 1, orderMultiple: 1, unit: "SET", stockQty: 2000, taxType: "EXEMPT" as const },
  ];
  for (const p of productSeeds) {
    const dup = await db.query.products.findFirst({ where: eq(products.sku, p.sku) });
    if (dup) {
      await indexProduct(db, {
        productId: dup.id,
        sku: dup.sku,
        name: dup.name,
        category: p.cat,
      });
      continue;
    }
    const [created] = await db.insert(products).values({
      sku: p.sku,
      name: p.name,
      categoryId: catId(p.cat),
      basePrice: p.basePrice,
      moq: p.moq,
      orderMultiple: p.orderMultiple,
      unit: p.unit,
      stockQty: p.stockQty,
      taxType: p.taxType ?? "TAXABLE",
    }).returning();
    await indexProduct(db, {
      productId: created.id,
      sku: created.sku,
      name: created.name,
      category: p.cat,
    });
  }

  // 고객센터 데모 데이터 (공지/FAQ/1:1 문의)
  await seedSupportDemo(db);

  // 커머스 데모 데이터 (장바구니/주문/견적)
  await seedCommerceDemo(db);

  console.log("seed 완료");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
