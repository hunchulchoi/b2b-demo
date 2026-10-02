import { describe, expect, it, vi } from "vitest";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import type { Db } from "@/db";
import { faqs, notices } from "@/db/schema";
import { NET_TERMS_SCOPE_NOTICE } from "@/lib/commerce-scope";
import { seedSupportDemo, SUPPORT_FAQS, SUPPORT_NOTICES } from "@/lib/demo-support";

const noticeTitle = "후불 결제(여신) 거래 조건 변경 안내";
const faqQuestion = "후불 결제(외상) 조건은 어떻게 되나요?";
const legacyNotice = "11/1부터 후불 결제 거래처의 여신 한도 및 결제 기한이 거래 등급별로 재조정됩니다. 변경 내용은 마이페이지 > 거래 정보에서 확인하실 수 있습니다.";
const legacyAnswer = "거래 등급별 여신 한도와 결제 기한(예: 월마감 익월 30일)이 적용됩니다. 신규 거래처는 첫 3회 선결제 후 심사를 거쳐 후불 전환됩니다.";

type Row = { id: string; [key: string]: unknown };
type TableName = "notices" | "faqs";

// 실제 Drizzle 조건을 해석해 조회와 조건부 갱신을 메모리에서 실행한다.
function fakeDb(options: { empty?: boolean; noticeBody?: string; faqAnswer?: string } = {}) {
  const rows: Record<TableName, Row[]> = {
    notices: options.empty ? [] : SUPPORT_NOTICES.map((n, i) => ({
      ...n, id: `notice-${i}`, createdBy: "original-admin",
      body: n.title === noticeTitle ? options.noticeBody ?? legacyNotice : n.body,
    })),
    faqs: options.empty ? [] : SUPPORT_FAQS.map((f, i) => ({
      ...f, id: `faq-${i}`, sortOrder: i,
      answer: f.question === faqQuestion ? options.faqAnswer ?? legacyAnswer : f.answer,
    })),
  };
  const dialect = new PgDialect();
  function matches(row: Row, where: SQL) {
    const query = dialect.sqlToQuery(where);
    const conditions = [...query.sql.matchAll(/"(?:notices|faqs)"\."(\w+)" = \$(\d+)/g)];
    if (!conditions.length) throw new Error(`Unsupported mock condition: ${query.sql}`);
    return conditions.every(([, column, param]) => row[column] === query.params[Number(param) - 1]);
  }
  function tableName(table: unknown): TableName {
    if (table === notices) return "notices";
    if (table === faqs) return "faqs";
    throw new Error("Unexpected table: this test must not access a real DB");
  }
  const updates: { table: TableName; values: Record<string, unknown>; where: SQL }[] = [];
  let beforeUpdate: ((table: TableName) => void) | undefined;
  const insert = vi.fn((table: unknown) => ({
    values: async (values: Record<string, unknown>) => {
      const name = tableName(table);
      rows[name].push({ ...values, id: `${name}-insert-${rows[name].length}` });
    },
  }));
  const db = {
    query: {
      members: { findFirst: async () => undefined }, // 문의는 이 테스트 범위에서 제외
      notices: { findMany: async ({ where }: { where: SQL }) => rows.notices.filter(r => matches(r, where)).map(r => ({ ...r })), findFirst: async ({ where }: { where: SQL }) => {
        const row = rows.notices.find((r) => matches(r, where));
        return row && { ...row };
      } },
      faqs: { findMany: async ({ where }: { where: SQL }) => rows.faqs.filter(r => matches(r, where)).map(r => ({ ...r })), findFirst: async ({ where }: { where: SQL }) => {
        const row = rows.faqs.find((r) => matches(r, where));
        return row && { ...row };
      } },
    },
    insert,
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: async (where: SQL) => {
          const name = tableName(table);
          beforeUpdate?.(name);
          updates.push({ table: name, values, where });
          for (const row of rows[name]) {
            if (matches(row, where)) Object.assign(row, values);
          }
        },
      }),
    }),
  } as unknown as Db;
  return {
    db, rows, updates, insert,
    onBeforeUpdate(callback: (table: TableName) => void) { beforeUpdate = callback; },
    notice: () => rows.notices.find((n) => n.title === noticeTitle)!,
    faq: () => rows.faqs.find((f) => f.question === faqQuestion)!,
  };
}

describe("고객센터 후불 안내 범위 정합성", () => {
  it("편집본이 먼저 나오는 중복 항목에서도 모든 레거시 본문을 갱신한다", async () => {
    const fake = fakeDb({ noticeBody: "관리자 공지", faqAnswer: "관리자 답변" });
    for (let i = 0; i < 2; i++) {
      fake.rows.notices.push({ id: `duplicate-notice-${i}`, title: noticeTitle, body: legacyNotice });
      fake.rows.faqs.push({ id: `duplicate-faq-${i}`, question: faqQuestion, answer: legacyAnswer });
    }
    const before = structuredClone(fake.rows);
    await seedSupportDemo(fake.db);
    const expected = structuredClone(before);
    for (const row of expected.notices) if (row.id.startsWith("duplicate-")) row.body = NET_TERMS_SCOPE_NOTICE;
    for (const row of expected.faqs) if (row.id.startsWith("duplicate-")) row.answer = NET_TERMS_SCOPE_NOTICE;
    expect(fake.rows).toEqual(expected);
    expect(fake.updates).toHaveLength(4);
    expect(fake.insert).not.toHaveBeenCalled();
    await seedSupportDemo(fake.db);
    expect(fake.rows).toEqual(expected);
    expect(fake.updates).toHaveLength(4);
  });
  it("기존 제목·질문을 유지하고 새 시드 본문을 공통 범위 안내로 제공한다", () => {
    expect(SUPPORT_NOTICES.filter((n) => n.title === noticeTitle)).toEqual([
      { title: noticeTitle, body: NET_TERMS_SCOPE_NOTICE },
    ]);
    expect(SUPPORT_FAQS.filter((f) => f.question === faqQuestion)).toEqual([
      { category: "결제", question: faqQuestion, answer: NET_TERMS_SCOPE_NOTICE },
    ]);
  });

  it("정확한 두 레거시 본문만 갱신하고 기존 행과 다른 데이터를 보존한다", async () => {
    const fake = fakeDb();
    fake.rows.notices.push({ id: "unrelated-notice", title: "다른 공지", body: legacyNotice });
    fake.rows.faqs.push({ id: "unrelated-faq", question: "다른 질문", answer: legacyAnswer });
    const before = structuredClone(fake.rows);

    await seedSupportDemo(fake.db);

    const expected = structuredClone(before);
    expected.notices.find((n) => n.title === noticeTitle)!.body = NET_TERMS_SCOPE_NOTICE;
    expected.faqs.find((f) => f.question === faqQuestion)!.answer = NET_TERMS_SCOPE_NOTICE;
    expect(fake.rows).toEqual(expected);
    expect(fake.insert).not.toHaveBeenCalled();
    expect(fake.updates).toHaveLength(2);
    for (const update of fake.updates) {
      const query = new PgDialect().sqlToQuery(update.where);
      const notice = update.table === "notices";
      expect(update.values).toEqual(notice
        ? { body: NET_TERMS_SCOPE_NOTICE } : { answer: NET_TERMS_SCOPE_NOTICE });
      expect(query.sql).toContain(`"${update.table}"."id" = $1`);
      expect(query.sql).toContain(`and "${update.table}"."${notice ? "body" : "answer"}" = $2`);
      expect(query.params).toEqual([
        notice ? fake.notice().id : fake.faq().id,
        notice ? legacyNotice : legacyAnswer,
      ]);
    }
  });

  it.each([
    ["운영자가 정한 별도 안내", "운영자가 작성한 답변"],
    [`${legacyNotice} `, `${legacyAnswer} `],
    [NET_TERMS_SCOPE_NOTICE, NET_TERMS_SCOPE_NOTICE],
  ])("운영자 수정 또는 이미 갱신된 본문은 건너뛴다 (%#)", async (noticeBody, faqAnswer) => {
    const fake = fakeDb({ noticeBody, faqAnswer });
    const before = structuredClone(fake.rows);

    await seedSupportDemo(fake.db);

    expect(fake.rows).toEqual(before);
    expect(fake.updates).toHaveLength(0);
    expect(fake.insert).not.toHaveBeenCalled();
  });

  it("조회 이후 동시에 편집한 본문도 조건부 갱신으로 보존한다", async () => {
    const fake = fakeDb();
    fake.onBeforeUpdate((table) => {
      if (table === "notices") fake.notice().body = "동시 편집 공지";
      else fake.faq().answer = "동시 편집 FAQ";
    });

    await seedSupportDemo(fake.db);

    expect(fake.updates).toHaveLength(2);
    expect(fake.notice().body).toBe("동시 편집 공지");
    expect(fake.faq().answer).toBe("동시 편집 FAQ");
    expect(fake.insert).not.toHaveBeenCalled();
  });

  it("레거시 갱신 후 반복 실행은 추가 갱신·중복 삽입 없이 멱등이다", async () => {
    const fake = fakeDb();
    await seedSupportDemo(fake.db);
    const after = structuredClone(fake.rows);
    await seedSupportDemo(fake.db);

    expect(fake.notice().body).toBe(NET_TERMS_SCOPE_NOTICE);
    expect(fake.faq().answer).toBe(NET_TERMS_SCOPE_NOTICE);
    expect(fake.rows).toEqual(after);
    expect(fake.updates).toHaveLength(2);
    expect(fake.insert).not.toHaveBeenCalled();
  });

  it("빈 DB에는 기존 제목·질문으로 새 안내를 한 번만 삽입한다", async () => {
    const fake = fakeDb({ empty: true });
    await seedSupportDemo(fake.db);
    await seedSupportDemo(fake.db);

    expect(fake.rows.notices).toHaveLength(SUPPORT_NOTICES.length);
    expect(fake.rows.faqs).toHaveLength(SUPPORT_FAQS.length);
    expect(fake.notice().body).toBe(NET_TERMS_SCOPE_NOTICE);
    expect(fake.faq().answer).toBe(NET_TERMS_SCOPE_NOTICE);
    expect(fake.insert).toHaveBeenCalledTimes(SUPPORT_NOTICES.length + SUPPORT_FAQS.length);
    expect(fake.updates).toHaveLength(0);
  });
});
