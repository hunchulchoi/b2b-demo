import type { Db } from "@/db";
import { resolvePrice, type ResolvedPrice } from "@/lib/pricing";

/** 목록용 단가 일괄 해결 — {productId: ResolvedPrice} */
export async function resolvePrices(
  db: Db,
  accountId: string | null,
  productIds: string[],
): Promise<Map<string, ResolvedPrice>> {
  const out = new Map<string, ResolvedPrice>();
  await Promise.all(
    productIds.map(async (pid) => {
      out.set(pid, await resolvePrice(db, accountId, pid));
    }),
  );
  return out;
}
