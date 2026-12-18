import { localIsoDate } from "../../../lib/dates";
import { getPool } from "../../../lib/db";
import { json, queryDate, withUser } from "../../../lib/http";
import { progressReport } from "../../../lib/progress";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  return withUser(request, async () => {
    const today = queryDate(request, "today", localIsoDate(new Date()));
    return json(await progressReport(getPool(), today));
  });
}
