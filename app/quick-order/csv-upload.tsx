"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DataGrid } from "@/components/ui";
import { CSV_SCOPE_NOTICE } from "@/lib/commerce-scope";

interface RowError {
  rowNo: number;
  sku: string;
  qty: number;
  reason: string;
}

export default function CsvUpload() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<RowError[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErrors([]);
    setMsg("");
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/cart/upload", { method: "POST", body: fd });
    const data = await res.json();
    setBusy(false);
    if (res.ok) {
      setMsg(`${data.added}개 품목을 장바구니에 담았습니다`);
      router.refresh();
    } else {
      setErrors(data.errors ?? []);
      setMsg(data.error ?? "업로드 실패");
    }
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        style={{ display: "none" }}
        onChange={onFile}
      />
      <button className="btn sm secondary" onClick={() => inputRef.current?.click()} disabled={busy}>
        {busy ? "업로드 중…" : "CSV 업로드 (데모)"}
      </button>
      <p className="muted">{CSV_SCOPE_NOTICE}</p>
      {msg && <p className="muted">{msg}</p>}
      {errors.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <DataGrid
            cols={["행", "SKU", "수량", "사유"]}
            rows={errors.map((e) => ({
              key: String(e.rowNo),
              error: true,
              cells: [
                <span className="num">{e.rowNo}</span>,
                <span className="num">{e.sku}</span>,
                <span className="num">{e.qty}</span>,
                e.reason,
              ],
            }))}
          />
        </div>
      )}
    </div>
  );
}
