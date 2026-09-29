import { sql } from "drizzle-orm";
import { isNull } from "drizzle-orm";
import type { Db } from "@/db";
import { emailOutbox, members } from "@/db/schema";
import { eq } from "drizzle-orm";
import type { Mailer } from "@/lib/mailer";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

interface EmailEvent {
  memberId: string;
  eventType: string;
  refId: string;
  subject: string;
  body: string;
}

/** 상태 변경 알림 — 호출 트랜잭션에 email_outbox 행을 함께 적재 */
export async function enqueueEmail(tx: Tx, ev: EmailEvent) {
  const mem = await tx.query.members.findFirst({ where: eq(members.id, ev.memberId) });
  if (!mem) return;
  await tx.insert(emailOutbox).values({
    toEmail: mem.email,
    subject: ev.subject,
    body: ev.body,
    eventType: ev.eventType,
    refId: ev.refId,
  });
}

/** 미발송 메일 발송 + sent_at 마킹. 멱등. */
export async function drainEmails(db: Db, mailer: Mailer, batch = 100): Promise<number> {
  const rows = await db.query.emailOutbox.findMany({
    where: isNull(emailOutbox.sentAt),
    orderBy: [emailOutbox.id],
    limit: batch,
  });
  for (const r of rows) {
    await mailer.send({ to: r.toEmail, subject: r.subject, body: r.body });
    await db.execute(sql`update email_outbox set sent_at = now() where id = ${r.id}`);
  }
  return rows.length;
}
