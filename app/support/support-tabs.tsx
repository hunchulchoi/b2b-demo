"use client";

import Link from "next/link";
import { useRef, type KeyboardEvent } from "react";

export interface SupportTab {
  key: string;
  label: string;
}

// ARIA 탭 패턴: 활성 탭만 Tab 포커스(roving tabindex), ←/→·Home/End 키로 이동
export default function SupportTabs({
  tabs,
  active,
}: {
  tabs: readonly SupportTab[];
  active: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    // 링크 탭은 Space로 활성화되지 않으므로 명시 처리
    if (e.key === " ") {
      const el = document.activeElement as HTMLElement | null;
      if (el?.getAttribute("role") === "tab") {
        e.preventDefault();
        el.click();
      }
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const items = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [],
    );
    const idx = items.indexOf(document.activeElement as HTMLElement);
    if (idx < 0) return;
    e.preventDefault();
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? items.length - 1
          : (idx + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  }

  return (
    <div
      className="tabs"
      role="tablist"
      aria-label="고객센터 메뉴"
      ref={listRef}
      onKeyDown={onKeyDown}
    >
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={`/support?tab=${t.key}`}
          role="tab"
          id={`tab-${t.key}`}
          aria-selected={active === t.key}
          aria-controls={active === t.key ? `panel-${t.key}` : undefined}
          tabIndex={active === t.key ? 0 : -1}
          className="tab"
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
