import type { Pool } from "pg";
import { loadSessions } from "./plan-files";
import { insertPlanSession, updatePlanSession } from "./sessions";

export async function seed(pool: Pool): Promise<{ inserted: number; updated: number; kept: number }> {
  const sessions = loadSessions();
  let inserted = 0;
  let updated = 0;
  let kept = 0;
  for (const session of sessions) {
    const existing = await pool.query<{ edited: boolean; completed_at: Date | null }>(
      "SELECT edited, completed_at FROM sessions WHERE id = $1",
      [session.id],
    );
    if (!existing.rowCount) {
      await insertPlanSession(pool, session, "file", false);
      inserted += 1;
      continue;
    }
    const row = existing.rows[0];
    if (row.edited || row.completed_at) {
      kept += 1;
      continue;
    }
    const wrote = await updatePlanSession(pool, session);
    if (wrote) updated += 1;
    else kept += 1;
  }
  return { inserted, updated, kept };
}
