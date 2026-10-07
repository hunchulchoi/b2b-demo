import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, statSync } from 'node:fs';
import sharp from 'sharp';
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
describe('메인 히어로 이미지', () => {
 it('히어로에 로컬 이미지를 우선 로드하고 이미지 아래 거래 요약을 유지한다', async () => {
  const { default: Home } = await import('@/app/page');
  const html = renderToStaticMarkup(await Home());
  expect(html).toContain('class="hero-visual"');
  expect(html).toContain('src="/images/hero-procurement.webp"');
  const image = html.match(/<img[^>]*class="hero-image"[^>]*>/)?.[0];
  expect(image).toBeDefined();
  for (const attribute of ['alt=""', 'width="1536"', 'height="1024"', 'fetchpriority="high"']) {
   expect(image?.toLowerCase()).toContain(attribute);
  }
  expect(html).toContain('aria-label="거래 흐름 요약"');
  expect(html).toContain('href="/products"');
 });
 it('이미지가 글자 영역까지 히어로 전체 배경을 채우고 카피는 위에 놓인다', async () => {
  const { default: Home } = await import('@/app/page');
  const html = renderToStaticMarkup(await Home());
  expect(html).toMatch(/class="hero-stage"[^>]*>\s*<img[^>]*class="hero-image"[^>]*\/>\s*<div class="hero-copy"/);
  const css = readFileSync('app/catalog.css', 'utf8');
  expect(css).toMatch(/\.hero-image\s*\{[^}]*position:\s*absolute[^}]*inset:\s*0[^}]*object-fit:\s*cover/);
  expect(css).toMatch(/\.hero-stage::after\s*\{[^}]*linear-gradient/);
 });
 it('모바일 거래 요약을 한 열로 배치해 좁은 화면에서도 읽기 쉽다', () => {
  const css = readFileSync('app/catalog.css', 'utf8');
  const mobile = css.slice(css.indexOf('@media (max-width: 767px)'));
  expect(mobile).toMatch(/\.hero-visual \.hero-workflow ol\s*\{[^}]*grid-template-columns:\s*1fr/);
 });
 it('최적화된 실제 WebP이며 데스크톱과 모바일에서 사용할 가로 이미지다', async () => {
  const path='public/images/hero-procurement.webp';
  const meta=await sharp(readFileSync(path)).metadata();
  expect(meta.format).toBe('webp'); expect([meta.width,meta.height]).toEqual([1536,1024]);
  expect(statSync(path).size).toBeLessThan(300000);
 });
});
