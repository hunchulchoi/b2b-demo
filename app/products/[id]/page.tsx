import { eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { createDb } from '@/db';
import { products, categories } from '@/db/schema';
import { currentViewer } from '@/lib/viewer';
import { canViewPrices, canOrder } from '@/lib/access';
import { resolvePrices } from '@/lib/pricing-batch';
import { getProductImage } from '@/lib/product-images';
import { PageHeader, PriceText } from '@/components/ui';

export const dynamic = 'force-dynamic';
export default async function ProductDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const db = createDb();
  const product = await db.query.products.findFirst({ where: eq(products.id, id) });
  if (!product || product.status !== 'ACTIVE') notFound();
  const viewer = await currentViewer();
  const showPrice = canViewPrices(viewer);
  const prices = showPrice ? await resolvePrices(db, viewer.accountId ?? null, [id]) : new Map();
  const category = product.categoryId ? await db.query.categories.findFirst({ where: eq(categories.id, product.categoryId) }) : null;
  const orderable = canOrder(viewer);
  return <main className="wrap wide product-detail-page">
    <nav className="catalog-breadcrumb" aria-label="현재 위치"><Link href="/products">상품 목록</Link><span aria-hidden="true">/</span><span>{category?.name ?? '상품 상세'}</span></nav>
    <PageHeader title={product.name} sub={product.sku} />
    <div className="product-detail-layout">
      <figure className="product-detail-image"><img src={getProductImage(product.sku)} width={480} height={360} alt={`${product.name} 데모 이미지`} /><figcaption>실물 사진을 대체하는 데모 이미지입니다.</figcaption></figure>
      <section className="product-detail-info" aria-label="상품 주문 정보">
        <span className="catalog-eyebrow">{category?.name ?? '전체 상품'}</span>
        <h2>거래처 전용 공급가</h2>
        <div className="product-detail-price"><PriceText amount={prices.get(id)?.price ?? null} hidden={!showPrice} /></div>
        <p className="muted">{product.taxType === 'EXEMPT' ? '면세 상품' : '부가세 별도'} · 주문 시점의 단가로 확정됩니다.</p>
        <dl className="product-specs">
          <div><dt>판매 단위</dt><dd>{product.unit}</dd></div>
          <div><dt>최소 주문수량 (MOQ)</dt><dd>{product.moq.toLocaleString('ko-KR')} {product.unit}</dd></div>
          <div><dt>포장배수</dt><dd>{product.orderMultiple.toLocaleString('ko-KR')} {product.unit}</dd></div>
          <div><dt>재고 상태</dt><dd>{product.stockQty > 0 ? '재고 있음' : '재고 없음 · 입고 문의'}</dd></div>
        </dl>
        <p className="product-description">{product.description || '상세 규격·납기 확인은 고객지원에 문의해 주세요.'}</p>
        <div className="btn-row">{orderable ? <Link href={`/quick-order?sku=${encodeURIComponent(product.sku)}`} className="btn">퀵오더에서 수량 입력</Link> : !viewer.memberId ? <Link href="/login" className="btn">로그인 후 주문하기</Link> : <p className="muted">거래처 승인 후 주문할 수 있습니다.</p>}<Link href="/support" className="btn secondary">상품 문의</Link></div>
      </section>
    </div>
  </main>;
}
