import { createDb } from "../db";
import { sweepExpiredPayments } from "../lib/services/payments";
import { drainOutbox } from "../lib/outbox";

async function main() {
  const db = createDb();
  const cancelled = await sweepExpiredPayments(db);
  const published = await drainOutbox(db);
  console.log(`자동취소 ${cancelled}건, outbox 발행 ${published}건`);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
