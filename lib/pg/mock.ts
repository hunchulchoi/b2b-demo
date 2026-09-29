import { randomUUID } from "node:crypto";
import type { PgAdapter, PgApproveResult, PgVbankResult, PgCancelResult } from "./types";

/** 데모용 Mock PG — 항상 승인, 호출 기록을 메모리에 남긴다 */
export class MockPgAdapter implements PgAdapter {
  calls: { method: string; input: unknown }[] = [];

  async approveCard(input: {
    orderId: string;
    orderNo: string;
    amount: number;
    cardToken?: string;
  }): Promise<PgApproveResult> {
    this.calls.push({ method: "approveCard", input });
    return { tid: `mock_card_${randomUUID().slice(0, 12)}`, status: "PAID", raw: { mock: true } };
  }

  async issueVirtualAccount(input: {
    orderId: string;
    orderNo: string;
    amount: number;
    depositorName?: string;
    dueHours: number;
  }): Promise<PgVbankResult> {
    this.calls.push({ method: "issueVirtualAccount", input });
    return {
      tid: `mock_va_${randomUUID().slice(0, 12)}`,
      accountNo: "1002-" + String(Math.floor(Math.random() * 9e7) + 1e7),
      bank: "모크은행",
      dueAt: new Date(Date.now() + input.dueHours * 3600_000).toISOString(),
      raw: { mock: true },
    };
  }

  async cancel(input: { tid: string; amount: number; reason?: string }): Promise<PgCancelResult> {
    this.calls.push({ method: "cancel", input });
    return {
      cancelTid: `mock_cancel_${randomUUID().slice(0, 12)}`,
      cancelledAmount: input.amount,
      raw: { mock: true },
    };
  }
}
