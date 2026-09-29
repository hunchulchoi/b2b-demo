import type { PgAdapter } from "./types";
import { MockPgAdapter } from "./mock";

const singleton = { pg: null as PgAdapter | null };

/** PG 어댑터 팩토리 — PG_VENDOR로 실연동 구현체 선택 (미설정 시 Mock) */
export function getPg(): PgAdapter {
  if (!singleton.pg) {
    const vendor = process.env.PG_VENDOR ?? "mock";
    switch (vendor) {
      // case "tosspayments": singleton.pg = new TossAdapter(...); break;
      default:
        singleton.pg = new MockPgAdapter();
    }
  }
  return singleton.pg;
}
