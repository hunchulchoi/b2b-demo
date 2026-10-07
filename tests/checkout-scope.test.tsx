import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
describe('PG 데모 범위 #36', () => {
 it('주문 화면에 실 PG 미연동과 인수 조건을 정확히 안내한다', async () => {
  const { default: Actions } = await import('@/app/cart/checkout-actions');
  const html = renderToStaticMarkup(<Actions />);
  expect(html).toContain('온라인 PG(카드·가상계좌)는 현재 데모에서 결제할 수 없습니다');
  expect(html).toContain('1차 요구사항'); expect(html).toContain('실 PG 승인·취소 검증');
  expect(html).not.toContain('가상계좌/무통장 즉시 발주');
 });
 it('홈에서도 실제 사용 가능한 결제와 실 PG 인수 범위를 구분한다', async () => {
  const { default: Home } = await import('@/app/page');
  const html = renderToStaticMarkup(await Home());
  expect(html).toContain('온라인 PG(카드·가상계좌)는 현재 데모에서 결제할 수 없습니다');
 });
});
