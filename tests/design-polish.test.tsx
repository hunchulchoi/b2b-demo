import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
describe('홈·카탈로그 디자인과 탭 아이콘', () => {
 it('홈에 거래 흐름을 읽을 수 있는 별도 요약 영역을 제공한다', async () => {
  const { default: Home } = await import('@/app/page');
  const html = renderToStaticMarkup(await Home());
  expect(html).toContain('hero-layout'); expect(html).toContain('aria-label="거래 흐름 요약"');
  expect(html).toContain('거래처 승인'); expect(html).toContain('견적 확정'); expect(html).toContain('주문·배송');
 });
 it('상세·필터는 모바일 단일 열과 접근 가능한 입력 크기를 갖는다', () => {
  const css = readFileSync('app/catalog.css', 'utf8');
  expect(css).toContain('@media (max-width: 767px)'); expect(css).toMatch(/\.product-detail-layout\s*\{[^}]*grid-template-columns:\s*1fr/);
  expect(css).toMatch(/\.catalog-filters select\s*\{[^}]*min-height:\s*44px/);
 });
 it('작은 탭 아이콘은 로고와 구분된 굵은 전용 심볼이다', async () => {
  const svg = readFileSync('app/icon.svg', 'utf8');
  expect(svg).toContain('탭 전용'); expect(svg).toContain('stroke-width="7"');
  expect(svg).not.toBe(readFileSync('public/brand/symbol.svg', 'utf8'));
  const ico = readFileSync('app/favicon.ico');
  for (const [index, size] of [16, 32].entries()) {
   const entry = 6 + index * 16; const length = ico.readUInt32LE(entry + 8); const offset = ico.readUInt32LE(entry + 12);
   const actual = await sharp(ico.subarray(offset, offset + length)).ensureAlpha().raw().toBuffer();
   const expected = await sharp(Buffer.from(svg)).resize(size,size).ensureAlpha().raw().toBuffer();
   expect(actual).toEqual(expected);
  }
 });
});
