import { createDb } from "../db";
import { drainOutbox } from "../lib/outbox";

async function main() {
  const db = createDb();
  let total = 0;
  for (;;) {
    const n = await drainOutbox(db);
    total += n;
    if (n === 0) break;
  }
  console.log(`drain 완료: ${total}건 발행`);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
