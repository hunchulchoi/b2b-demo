/** 시드 상품의 임시 일러스트. 새로운 SKU에는 기본 이미지를 표시한다. */
const demoImages = new Map([
  ["FST-M8-30", "bolt"],
  ["FST-NUT-M8", "nut"],
  ["ELC-CBL-25", "cable"],
  ["ELC-BRK-20A", "breaker"],
  ["PKG-BOX-M", "box"],
  ["PKG-TAPE-48", "tape"],
  ["PKG-LABEL-A7", "labels"],
]);

export function getProductImage(sku: string): string {
  return `/images/products/${demoImages.get(sku) ?? "placeholder"}.svg`;
}
