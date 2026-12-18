import { daysBetween, localIsoDate, mondayOf, phaseOn } from "../../../lib/dates";
import { getPool } from "../../../lib/db";
import { json, queryDate, withUser } from "../../../lib/http";
import { loadProgram, loadWeeks } from "../../../lib/plan-files";
import { getSession, listSessions, nextSession } from "../../../lib/sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  return withUser(request, async () => {
    const date = queryDate(request, "date", localIsoDate(new Date()));
    const program = loadProgram();
    const week = loadWeeks().find((item) => item.weekOf === mondayOf(date));
    const summaries = await listSessions(getPool(), date, date);
    const preferred = summaries.find((item) => !item.completedAt) ?? summaries[0] ?? null;
    const session = preferred ? await getSession(getPool(), preferred.id) : null;
    const alsoToday = summaries.filter((item) => item.id !== session?.id);
    const upcoming = session ? null : await nextSession(getPool(), date);
    return json({
      date,
      phase: phaseOn(program, date) ?? null,
      daysUntilRace: daysBetween(date, program.race.date),
      race: program.race,
      warmup: program.warmup,
      weekLabel: week?.label ?? null,
      weekNote: week?.note ?? null,
      session,
      alsoToday,
      nextSession: upcoming,
    });
  });
}
