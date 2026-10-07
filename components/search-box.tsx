"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Highlight } from "./ui";

interface Suggestion {
  sku: string;
  name: string;
}

/** 상품 검색창 — 디바운스 자동완성 + ↑↓/Enter/Esc 키보드 내비 + 매칭 하이라이트 */
export default function SearchBox({
  defaultValue = "",
  placeholder = "품명·SKU·카테고리 검색",
  className,
  filters,
}: {
  defaultValue?: string;
  placeholder?: string;
  className?: string;
  filters?: { category: string; inStock: string };
}) {
  const [q, setQ] = useState(defaultValue);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const abortRef = useRef<AbortController>(undefined);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const listId = `search-suggest-${uid}`;

  useEffect(() => {
    setQ(defaultValue);
    setItems([]);
    setOpen(false);
    setActive(-1);
  }, [defaultValue]);

  useEffect(() => {
    clearTimeout(timer.current);
    abortRef.current?.abort();
    if (!q.trim()) {
      setItems([]);
      setOpen(false);
      return;
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const query = q.trim();
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(query)}`, {
          signal: ctrl.signal,
        });
        const data = await res.json();
        if (ctrl.signal.aborted) return;
        setItems(data.suggestions ?? []);
        setOpen(true);
        setActive(-1);
      } catch {
        if (!ctrl.signal.aborted) setItems([]);
      }
    }, 150);
    return () => {
      clearTimeout(timer.current);
      ctrl.abort();
    };
  }, [q]);

  function pick(s: Suggestion) {
    setQ(s.name);
    setOpen(false);
    const params = new URLSearchParams({ q: s.name });
    if (filters?.category) params.set("category", filters.category);
    if (filters?.inStock === "1") params.set("inStock", "1");
    window.location.href = `/products?${params}`;
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!items.length) return;
      e.preventDefault();
      setOpen(true);
      setActive((a) => (e.key === "ArrowDown" ? a + 1 : a - 1 + items.length) % items.length);
    } else if (e.key === "Enter" && open && active >= 0) {
      e.preventDefault();
      pick(items[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <form method="get" action="/products" className={`search-bar${className ? ` ${className}` : ""}`}>
      {filters?.category && <input type="hidden" name="category" value={filters.category} />}
      {filters?.inStock === "1" && <input type="hidden" name="inStock" value="1" />}
      <div style={{ position: "relative", flex: 1 }}>
        <input
          aria-label="상품 검색"
          name="q"
          value={q}
          placeholder={placeholder}
          role="combobox"
          aria-expanded={open && items.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onFocus={() => items.length && setOpen(true)}
        />
        {open && items.length > 0 && (
          <ul id={listId} className="search-suggest" role="listbox">
            {items.map((s, i) => (
              <li
                key={s.sku}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(s);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span>
                  <Highlight text={s.name} query={q} />
                </span>
                <span className="muted">
                  <Highlight text={s.sku} query={q} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="submit" className="btn">검색</button>
    </form>
  );
}
