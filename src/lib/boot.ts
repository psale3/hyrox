import { databaseUrl, getPool } from "./db";
import { migrate } from "./migrate";
import { seed } from "./seed";

let pending: Promise<void> | null = null;

/** Create tables and load the YAML plan. Safe to call on every request. */
export function boot(): Promise<void> {
  if (!databaseUrl()) return Promise.reject(new Error("DATABASE_URL is not set"));
  if (!pending) {
    pending = (async () => {
      const pool = getPool();
      await migrate(pool);
      await seed(pool);
    })().catch((error: unknown) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}
