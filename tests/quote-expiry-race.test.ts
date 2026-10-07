import { describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { createOrderFromQuote } from '@/lib/services/orders';
describe('동시 견적 만료 이력', () => {
 it.each([false,true])('실제 만료 갱신 성공 시에만 이력을 기록한다 (%s)', async (success) => {
  const history = vi.fn();
  const db = {
   query: { members: { findFirst: async () => ({ accountId: 'account' }) }, quotes: { findFirst: async () => ({ id: 'quote', accountId: 'account', status: 'ISSUED', validUntil: '2000-01-01' }) } },
   transaction: async (fn: (tx: unknown) => unknown) => fn({
    update: () => ({ set: () => ({ where: () => ({ returning: async () => success ? [{ id: 'quote' }] : [] }) }) }),
    insert: () => ({ values: history }),
   }),
  } as unknown as Db;
  await expect(createOrderFromQuote(db,'quote','member')).rejects.toThrow(success ? '견적 유효기간이 만료되었습니다' : '견적 상태가 변경되었습니다');
  expect(history).toHaveBeenCalledTimes(success ? 1 : 0);
 });
});
