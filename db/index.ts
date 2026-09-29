import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  __b2bDb?: ReturnType<typeof drizzle<typeof schema>>;
};

export function createDb(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL is not set");
  if (!globalForDb.__b2bDb) {
    const client = postgres(url, { prepare: false });
    globalForDb.__b2bDb = drizzle(client, { schema });
  }
  return globalForDb.__b2bDb;
}

export type Db = ReturnType<typeof createDb>;
export { schema };
