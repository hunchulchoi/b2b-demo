import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { products, priceChangeLogs } from "@/db/schema";
import { enqueueOutbox } from "@/lib/outbox";
import { invalidateProductPrices } from "@/lib/pricing";

export interface ProductInput {
  id?: string;
  sku: string;
  name: string;
  categoryId?: string | null;
  categoryName?: string | null; // outbox payload용
  description?: string | null;
  unit?: string;
  basePrice: number;
  taxType?: "TAXABLE" | "EXEMPT";
  moq?: number;
  orderMultiple?: number;
  stockQty?: number;
  changedBy?: string | null; // 단가 변경 이력 actor
  changeReason?: string | null;
}

/** 상품 등록/수정 — 엔티티 + 단가이력 + outbox 이벤트를 단일 트랜잭션으로 */
export async function upsertProduct(db: Db, input: ProductInput) {
  return db.transaction(async (tx) => {
    let productId = input.id;
    const existing = productId
      ? await tx.query.products.findFirst({ where: eq(products.id, productId) })
      : await tx.query.products.findFirst({ where: eq(products.sku, input.sku) });

    if (existing) {
      productId = existing.id;
      await tx
        .update(products)
        .set({
          name: input.name,
          categoryId: input.categoryId ?? existing.categoryId,
          description: input.description ?? existing.description,
          unit: input.unit ?? existing.unit,
          basePrice: input.basePrice,
          taxType: input.taxType ?? existing.taxType,
          moq: input.moq ?? existing.moq,
          orderMultiple: input.orderMultiple ?? existing.orderMultiple,
          stockQty: input.stockQty ?? existing.stockQty,
          updatedAt: new Date(),
        })
        .where(eq(products.id, existing.id));
      // RULE-P8: 기준가 변경 이력
      if (existing.basePrice !== input.basePrice) {
        invalidateProductPrices(existing.id); // 구 기준가 캐시 무효화
        await tx.insert(priceChangeLogs).values({
          scope: "BASE",
          productId: existing.id,
          beforePrice: existing.basePrice,
          afterPrice: input.basePrice,
          changedBy: input.changedBy ?? null,
          reason: input.changeReason ?? null,
        });
      }
    } else {
      const [p] = await tx
        .insert(products)
        .values({
          sku: input.sku,
          name: input.name,
          categoryId: input.categoryId ?? null,
          description: input.description ?? null,
          unit: input.unit ?? "EA",
          basePrice: input.basePrice,
          taxType: input.taxType ?? "TAXABLE",
          moq: input.moq ?? 1,
          orderMultiple: input.orderMultiple ?? 1,
          stockQty: input.stockQty ?? 0,
        })
        .returning();
      productId = p.id;
    }

    const p = await tx.query.products.findFirst({ where: eq(products.id, productId!) });
    await enqueueOutbox(tx, {
      aggregateType: "PRODUCT",
      aggregateId: productId!,
      eventType: "UPSERT",
      payload: {
        sku: p!.sku,
        name: p!.name,
        category: input.categoryName ?? null,
      },
    });
    return p!;
  });
}

export async function deleteProduct(db: Db, productId: string) {
  return db.transaction(async (tx) => {
    // 소프트 삭제: 스냅샷 FK 보호 — DISCONTINUED로 전환하고 인덱스에서 제거
    await tx
      .update(products)
      .set({ status: "DISCONTINUED", updatedAt: new Date() })
      .where(eq(products.id, productId));
    await enqueueOutbox(tx, {
      aggregateType: "PRODUCT",
      aggregateId: productId,
      eventType: "DELETE",
      payload: {},
    });
  });
}
