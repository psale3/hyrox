import { Pool, types, type PoolClient } from "pg";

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

/** Run queries on one connection so a failure rolls back the whole change. */
export async function withTransaction<T>(pool: Pool, run: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The original error is the one the caller needs.
    }
    throw error;
  } finally {
    client.release();
  }
}
