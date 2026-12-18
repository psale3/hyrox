import { addDays } from "../../../lib/dates";
import { getPool } from "../../../lib/db";
import { json, withUser } from "../../../lib/http";
import { loadProgram, loadWeeks } from "../../../lib/plan-files";
import { listSessions } from "../../../lib/sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  return withUser(request, async () => {
    const program = loadProgram();
    const weeks = loadWeeks();
    const sessions = await listSessions(getPool(), program.phases[0].start, program.race.date);
    return json({
      program,
      weeks: weeks.map((week) => ({
        weekOf: week.weekOf,
        phase: week.phase,
        label: week.label,
        note: week.note ?? null,
        days: Array.from({ length: 7 }, (_, index) => {
          const date = addDays(week.weekOf, index);
          return { date, sessions: sessions.filter((session) => session.date === date) };
        }),
      })),
    });
  });
}
