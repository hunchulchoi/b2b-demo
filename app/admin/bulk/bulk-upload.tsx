"use client";

import { useState } from "react";

function Section({
  title,
  hint,
  endpoint,
  placeholder,
}: {
  title: string;
  hint: string;
  endpoint: string;
  placeholder: string;
}) {
  const [csv, setCsv] = useState("");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ csv }),
    });
    const data = await res.json();
    setResult(
      res.ok
        ? `처리 ${data.upserted ?? data.inserted ?? 0}건` +
            (data.errors?.length || data.parseErrors?.length
              ? ` · 오류 ${(data.errors?.length ?? 0) + (data.parseErrors?.length ?? 0)}건`
              : "")
        : `실패: ${data.error}`,
    );
    setBusy(false);
  }

  return (
    <section className="card form" style={{ marginTop: 24 }}>
      <h2 style={{ marginTop: 0 }}>{title}</h2>
      <p className="muted">{hint}</p>
      <textarea
        rows={6}
        value={csv}
        onChange={(e) => setCsv(e.target.value)}
        placeholder={placeholder}
        style={{ fontFamily: "var(--mono)", fontSize: 13 }}
      />
      <button className="btn" onClick={submit} disabled={busy || !csv.trim()}>
        업로드
      </button>
      {result && <p className="muted">{result}</p>}
    </section>
  );
}

export default function BulkUpload() {
  return (
    <>
      <Section
        title="상품 대량 등록/갱신"
        hint="컬럼: sku,name,base_price,moq,order_multiple,stock_qty,status — SKU 기준 upsert"
        endpoint="/api/admin/products/bulk"
        placeholder={"sku,name,base_price,moq,order_multiple,stock_qty,status\nSKU-001,상품명,1000,5,5,100,ACTIVE"}
      />
      <Section
        title="거래처별 특단가 등록"
        hint="컬럼: business_number,sku,price,valid_from,valid_until — 다건 등록 시 최신 valid_from 우선 적용"
        endpoint="/api/admin/special-prices/bulk"
        placeholder={"business_number,sku,price,valid_from,valid_until\n1234567890,SKU-001,8500,2026-01-01,2026-12-31"}
      />
      <section className="card" style={{ marginTop: 24 }}>
        <h2 style={{ marginTop: 0 }}>특단가 매트릭스 다운로드</h2>
        <a className="btn secondary" href="/api/admin/special-prices/export">
          CSV보내기
        </a>
      </section>
    </>
  );
}
