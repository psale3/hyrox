import { RACE_DATE, PLAN_START } from "../../../lib/constants";
import { getPool } from "../../../lib/db";
import { json, queryDate, readJson, withUser } from "../../../lib/http";
import { createSession, listSessions } from "../../../lib/sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  return withUser(request, async () => {
    const from = queryDate(request, "from", PLAN_START);
    const to = queryDate(request, "to", RACE_DATE);
    return json({ sessions: await listSessions(getPool(), from, to) });
  });
}

export async function POST(request: Request) {
  return withUser(request, async () => {
    const body = await readJson(request);
    const session = await createSession(getPool(), body as { date: string; kind: string; title?: string });
    return json(session, 201);
  });
}
