import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
const { findMany, findFirst, categories, viewer, prices, search } = vi.hoisted(() => ({ findMany: vi.fn(), findFirst: vi.fn(), categories: vi.fn(), viewer: vi.fn(), prices: vi.fn(), search: vi.fn() }));
vi.mock('@/db', () => ({ createDb: () => ({ query: { products: { findMany, findFirst }, categories: { findMany: categories, findFirst: async () => (await categories())[0] } } }) }));
vi.mock('@/lib/viewer', () => ({ currentViewer: viewer }));
vi.mock('@/lib/pricing-batch', () => ({ resolvePrices: prices }));
vi.mock('@/lib/search', () => ({ searchProducts: search }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NOT_FOUND'); } }));
const bolt = { id: '11111111-1111-4111-8111-111111111111', sku: 'FST-M8-30', name: '육각볼트', categoryId: 'cat-fastener', unit: 'EA', basePrice: 120, moq: 100, orderMultiple: 50, stockQty: 1000, status: 'ACTIVE', description: 'M8×30 스테인리스', taxType: 'TAXABLE' };
const box = { ...bolt, id: '22222222-2222-4222-8222-222222222222', sku: 'PKG-BOX-M', name: '골판지 박스', categoryId: 'cat-package', stockQty: 0 };
beforeEach(() => {
 vi.clearAllMocks(); findMany.mockResolvedValue([bolt, box]); findFirst.mockResolvedValue(bolt);
 categories.mockResolvedValue([{ id: 'cat-fastener', name: '패스너/볼트' }, { id: 'cat-package', name: '포장자재' }]);
 viewer.mockResolvedValue({ memberId: null }); prices.mockResolvedValue(new Map([[bolt.id, { price: 99, source: 'SPECIAL' }]]));
 search.mockResolvedValue([{ productId: bolt.id, category: '패스너/볼트' }, { productId: box.id, category: '포장자재' }]);
});
describe('상품 탐색 #37', () => {
 it('분류·재고 필터와 상세 링크를 표시한다', async () => {
  const { default: Page } = await import('@/app/products/page');
  const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) }));
  expect(html).toContain('name="category"'); expect(html).toContain('name="inStock"');
  expect(html).toContain('패스너/볼트'); expect(html).toContain(`href="/products/${bolt.id}"`);
 });
 it('검색과 분류·재고 조건을 함께 적용하고 가격을 숨긴다', async () => {
  const { default: Page } = await import('@/app/products/page');
  const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ q: '볼트', category: 'cat-fastener', inStock: '1' }) }));
  expect(html).toContain('볼트'); expect(html).not.toContain('골판지 박스'); expect(html).toContain('승인 후 공개'); expect(prices).not.toHaveBeenCalled();
  expect(html).toContain('name="category" value="cat-fastener"'); expect(html).toContain('name="inStock" value="1"');
 });
 it('조건에 맞는 상품이 없으면 필터 초기화 경로를 제공한다', async () => {
  const { default: Page } = await import('@/app/products/page');
  const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ category: 'missing' }) }));
  expect(html).toContain('조건에 맞는 상품이 없습니다'); expect(html).toContain('필터 초기화');
 });
 it.each([false, true])('상세 규격과 MOQ를 표시하며 가격 권한을 지킨다 (%s)', async (approved) => {
  viewer.mockResolvedValue(approved ? { role: 'BUYER', memberId: 'm', memberStatus: 'APPROVED', accountId: 'a', accountStatus: 'APPROVED' } : { memberId: null });
  const { default: Page } = await import('@/app/products/[id]/page');
  const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ id: bolt.id }) }));
  expect(html).toContain('M8×30 스테인리스'); expect(html).toContain('최소 주문수량'); expect(html).toContain('100');
  expect(html.includes('99원')).toBe(approved); expect(html.includes('승인 후 공개')).toBe(!approved);
  expect(html).not.toContain('120원');
  if (approved) expect(html).toContain('href="/quick-order?sku=FST-M8-30"');
 });
 it('로그인된 미승인 회원은 다시 로그인하도록 유도하지 않는다', async () => {
  viewer.mockResolvedValue({ role: 'BUYER', memberId: 'm', memberStatus: 'PENDING', accountId: 'a', accountStatus: 'PENDING' });
  const { default: Page } = await import('@/app/products/[id]/page');
  const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ id: bolt.id }) }));
  expect(html).toContain('거래처 승인 후 주문할 수 있습니다'); expect(html).not.toContain('href="/login"'); expect(prices).not.toHaveBeenCalled();
 });
 it.each(['invalid', bolt.id])('잘못된 ID와 판매중지 상품은 404로 처리한다 (%s)', async (id) => {
  findFirst.mockResolvedValue({ ...bolt, status: 'DISCONTINUED' });
  const { default: Page } = await import('@/app/products/[id]/page');
  await expect(Page({ params: Promise.resolve({ id }) })).rejects.toThrow('NOT_FOUND');
 });
});
