import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), redirect: vi.fn() }));
vi.mock('@/db', () => ({ createDb: () => ({ query: { products: { findMany: async () => [
 { id: 'bolt', sku: 'FST-M8-30', name: '볼트', basePrice: 120, unit: 'EA', moq: 100, orderMultiple: 50 },
 { id: 'box', sku: 'PKG-BOX-M', name: '박스', basePrice: 680, unit: 'EA', moq: 50, orderMultiple: 50 },
] } } }) }));
vi.mock('@/lib/viewer', () => ({ currentViewer: async () => ({ memberId: 'm', memberStatus: 'APPROVED', accountId: 'a', accountStatus: 'APPROVED', role: 'BUYER' }) }));
vi.mock('@/lib/pricing-batch', () => ({ resolvePrices: async () => new Map() }));
describe('상세에서 퀵오더 품목 유지', () => {
 it('선택한 SKU의 수량 입력으로 연결하고 전체 품목 복귀를 제공한다', async () => {
  const { default: Page } = await import('@/app/quick-order/page');
  const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ sku: 'FST-M8-30' }) }));
  expect(html).toContain('볼트 주문 수량'); expect(html).not.toContain('박스 주문 수량'); expect(html).toContain('전체 품목 보기');
 });
});
