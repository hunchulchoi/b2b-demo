// PG 어댑터 인터페이스 — 운영 PG(토스페이먼츠/이니시스/나이스페이) 구현체로 교체
// docs/pg-onboarding.md 참조. 가맹 승인 전까지 MockPgAdapter 사용.

export interface PgApproveResult {
  tid: string;
  status: "PAID" | "FAILED";
  raw?: Record<string, unknown>;
}

export interface PgVbankResult {
  tid: string;
  accountNo: string;
  bank: string;
  dueAt: string; // ISO
  raw?: Record<string, unknown>;
}

export interface PgCancelResult {
  cancelTid: string;
  cancelledAmount: number;
  raw?: Record<string, unknown>;
}

export interface PgAdapter {
  /** 카드 승인 요청 */
  approveCard(input: {
    orderId: string;
    orderNo: string;
    amount: number;
    cardToken?: string;
  }): Promise<PgApproveResult>;
  /** 가상계좌 발급 */
  issueVirtualAccount(input: {
    orderId: string;
    orderNo: string;
    amount: number;
    depositorName?: string;
    dueHours: number;
  }): Promise<PgVbankResult>;
  /** 취소 — amount 생략 시 전액, 지정 시 부분취소 */
  cancel(input: { tid: string; amount: number; reason?: string }): Promise<PgCancelResult>;
}
