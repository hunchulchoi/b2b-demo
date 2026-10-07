import { describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { orders } from '@/db/schema';
import { sweepExpiredPayments } from '@/lib/services/payments';
function fixture(outcomes: boolean[]) {
 let index = 0;
 const history = vi.fn();
 const tx = {
  update: (table: unknown) => ({ set: () => ({ where: () => ({ returning: async () => table === orders && outcomes[index++] ? [{ id: 'cancelled' }] : [] }) }) }),
  insert: () => ({ values: history }),
  query: { members: { findFirst: async () => null } },
 };
 const db = {
  select: () => ({ from: () => ({ where: async () => outcomes.map((_, i) => ({ id: `order-${i}`, memberId: 'member', orderNo: `PO-${i}` })) }) }),
  transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
 };
 return { db: db as unknown as Db, history };
}
describe('만료 배치 실제 처리 건수', () => {
 it('동시 입금확인으로 취소를 건너뛰면 0건이며 이력을 쓰지 않는다', async () => {
  const f = fixture([false]);
  expect(await sweepExpiredPayments(f.db)).toBe(0); expect(f.history).not.toHaveBeenCalled();
 });
 it('갱신 성공한 주문만 집계한다', async () => {
  const f = fixture([true, false, true]);
  expect(await sweepExpiredPayments(f.db)).toBe(2); expect(f.history).toHaveBeenCalledTimes(2);
 });
});
