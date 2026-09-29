"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function CartActions({ itemId }: { itemId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    await fetch("/api/cart", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ itemId }),
    });
    setBusy(false);
    router.refresh();
  }

  return (
    <button className="btn sm ghost" onClick={remove} disabled={busy}>
      삭제
    </button>
  );
}
