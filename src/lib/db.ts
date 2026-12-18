import { Pool, types } from "pg";

// node-postgres turns DATE into a JS Date, which can land on the wrong day
// once a timezone is applied. Keep calendar days as "YYYY-MM-DD" text.
types.setTypeParser(1082, (value) => value);

const globalForPg = globalThis as unknown as { pool?: Pool };

export function databaseUrl(): string | undefined {
  const value = process.env.DATABASE_URL;
  if (!value || value.trim() === "") return undefined;
  return value;
}

export function getPool(): Pool {
  const url = databaseUrl();
  if (!url) throw new Error("DATABASE_URL is not set");
  if (!globalForPg.pool) {
    globalForPg.pool = new Pool({ connectionString: url, max: 5 });
  }
  return globalForPg.pool;
}
