import { eq } from "drizzle-orm";
import { createDb } from "../db";
import { members, memberGrades, settings, categories, products } from "../db/schema";
import { hashPassword } from "../lib/auth";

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

  const adminEmail = process.env.ADMIN_EMAIL ?? "admin@b2b.demo";
  const exists = await db.query.members.findFirst({ where: eq(members.email, adminEmail) });
  if (!exists) {
    await db.insert(members).values({
      email: adminEmail,
      passwordHash: hashPassword(process.env.ADMIN_PASSWORD ?? "admin1234!"),
      name: "최고관리자",
      role: "SUPER_ADMIN",
      status: "APPROVED",
    });
    console.log(`admin 생성: ${adminEmail}`);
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
    if (dup) continue;
    await db.insert(products).values({
      sku: p.sku,
      name: p.name,
      categoryId: catId(p.cat),
      basePrice: p.basePrice,
      moq: p.moq,
      orderMultiple: p.orderMultiple,
      unit: p.unit,
      stockQty: p.stockQty,
      taxType: p.taxType ?? "TAXABLE",
    });
  }

  console.log("seed 완료");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
