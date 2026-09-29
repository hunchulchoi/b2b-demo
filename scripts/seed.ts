import { eq } from "drizzle-orm";
import { createDb } from "../db";
import { members, memberGrades, settings } from "../db/schema";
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

  console.log("seed 완료");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
