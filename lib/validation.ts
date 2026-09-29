export class QtyError extends Error {
  constructor(
    message: string,
    public readonly code: "MOQ" | "MULTIPLE" | "INVALID",
  ) {
    super(message);
    this.name = "QtyError";
  }
}

/**
 * RULE-M1/M2: 수량 ≥ moq ∧ 수량 mod orderMultiple = 0
 * (moq=12, multiple=5이면 유효 최소값은 15 — moq 충족 후 배수 적용)
 */
export function validateQty(qty: number, moq: number, orderMultiple: number): void {
  if (!Number.isInteger(qty) || qty <= 0)
    throw new QtyError("수량은 양의 정수여야 합니다", "INVALID");
  if (qty < moq) throw new QtyError(`최소주문수량 ${moq}개 미만입니다`, "MOQ");
  if (qty % orderMultiple !== 0)
    throw new QtyError(`포장단위 ${orderMultiple}개 배수로 주문해야 합니다`, "MULTIPLE");
}

/** 다음 유효 수량 — 입력값을 올림으로 유효 수량으로 보정 (퀵오더 UI 힌트용) */
export function nextValidQty(qty: number, moq: number, orderMultiple: number): number {
  const base = Math.max(qty, moq);
  return Math.ceil(base / orderMultiple) * orderMultiple;
}
