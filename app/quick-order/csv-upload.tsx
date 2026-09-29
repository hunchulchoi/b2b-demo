"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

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
    <span>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        style={{ display: "none" }}
        onChange={onFile}
      />
      <button className="btn sm secondary" onClick={() => inputRef.current?.click()} disabled={busy}>
        {busy ? "업로드 중…" : "CSV 업로드"}
      </button>
      {msg && <p className="muted">{msg}</p>}
      {errors.length > 0 && (
        <table className="table compact" style={{ marginTop: 12 }}>
          <thead>
            <tr>
              <th>행</th>
              <th>SKU</th>
              <th>수량</th>
              <th>사유</th>
            </tr>
          </thead>
          <tbody>
            {errors.map((e) => (
              <tr key={e.rowNo} className="row-error">
                <td className="num">{e.rowNo}</td>
                <td className="num">{e.sku}</td>
                <td className="num">{e.qty}</td>
                <td>{e.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </span>
  );
}
