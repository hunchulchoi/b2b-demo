import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { orders, shipments, orderStatusHistories } from "@/db/schema";
import { canTransitionOrder } from "@/lib/state-machine";
import { enqueueEmail } from "@/lib/services/notify";

// 택배사 배송추적 링크 템플릿
const COURIER_URLS: Record<string, (t: string) => string> = {
  CJ대한통운: (t) => `https://trace.cjlogistics.com/next/tracking.html?wbl=${t}`,
  한진택배: (t) => `https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillResult.do?wblnum=${t}`,
  롯데택배: (t) => `https://www.lotteglogis.com/home/reservation/tracking/linkView?InvNo=${t}`,
  로젠택배: (t) => `https://www.ilogen.com/m/personal/tkSearch?q=${t}`,
  우체국택배: (t) => `https://service.epost.go.kr/trace.RetrieveDomRigiTraceList.comm?sid1=${t}`,
};

export function trackingUrlFor(courier: string, trackingNo: string): string | null {
  const fn = COURIER_URLS[courier];
  return fn ? fn(trackingNo) : null;
}

export interface ShipmentRow {
  orderNo: string;
  courier: string;
  trackingNo: string;
}

export interface ShipResult {
  ok: { orderNo: string; orderId: string }[];
  errors: { orderNo: string; reason: string }[];
}

/** 송장 일괄 등록 — 행별 독립 처리. PAID는 PREPARING 자동 경유 후 SHIPPED */
export async function registerShipments(
  db: Db,
  adminId: string,
  rows: ShipmentRow[],
): Promise<ShipResult> {
  const result: ShipResult = { ok: [], errors: [] };
  for (const row of rows) {
    try {
      const orderNo = row.orderNo.trim();
      if (!orderNo || !row.courier?.trim() || !row.trackingNo?.trim())
        throw new Error("주문번호·택배사·송장번호 필수");

      await db.transaction(async (tx) => {
        const o = await tx.query.orders.findFirst({ where: eq(orders.orderNo, orderNo) });
        if (!o) throw new Error("주문을 찾을 수 없습니다");
        if (o.status === "CREATED" || o.status === "PAYMENT_PENDING")
          throw new Error(`미결제 상태 주문은 발송 불가 (${o.status})`);

        let from = o.status;
        // PAID → PREPARING 자동 경유
        if (from === "PAID") {
          await tx
            .update(orders)
            .set({ status: "PREPARING", updatedAt: new Date() })
            .where(and(eq(orders.id, o.id), eq(orders.status, "PAID")));
          await tx.insert(orderStatusHistories).values({
            orderId: o.id, fromStatus: "PAID", toStatus: "PREPARING", actorId: adminId,
            reason: "발송 준비(송장 등록 시 자동)",
          });
          from = "PREPARING";
        }
        if (!canTransitionOrder(from, "SHIPPED"))
          throw new Error(`발송 불가 상태 (${o.status})`);

        const [u] = await tx
          .update(orders)
          .set({ status: "SHIPPED", updatedAt: new Date() })
          .where(and(eq(orders.id, o.id), eq(orders.status, from)))
          .returning();
        if (!u) throw new Error("동시 처리 충돌");

        await tx.insert(shipments).values({
          orderId: o.id,
          courier: row.courier.trim(),
          trackingNo: row.trackingNo.trim(),
          status: "SHIPPED",
          trackingUrl: trackingUrlFor(row.courier.trim(), row.trackingNo.trim()),
          shippedAt: new Date(),
        });
        await tx.insert(orderStatusHistories).values({
          orderId: o.id,
          fromStatus: from,
          toStatus: "SHIPPED",
          actorId: adminId,
          reason: `${row.courier} ${row.trackingNo}`,
        });
        await enqueueEmail(tx, {
          memberId: o.memberId,
          eventType: "ORDER_SHIPPED",
          refId: o.id,
          subject: `[B2B] 주문 ${o.orderNo} 발송 안내`,
          body: `주문 ${o.orderNo}가 ${row.courier}(${row.trackingNo})로 발송되었습니다.${
            trackingUrlFor(row.courier.trim(), row.trackingNo.trim()) ?? ""
          }`,
        });
      });
      result.ok.push({ orderNo: row.orderNo, orderId: "" });
    } catch (e) {
      result.errors.push({ orderNo: row.orderNo, reason: (e as Error).message });
    }
  }
  return result;
}
