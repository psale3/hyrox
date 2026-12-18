import { getPool } from "../../../../lib/db";
import { json, withUser } from "../../../../lib/http";
import { stravaStatus } from "../../../../lib/strava";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  return withUser(request, async () => json(await stravaStatus(getPool())));
}
