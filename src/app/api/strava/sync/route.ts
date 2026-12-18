import { getPool } from "../../../../lib/db";
import { json, withUser } from "../../../../lib/http";
import { syncStrava } from "../../../../lib/strava";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return withUser(request, async () => json(await syncStrava(getPool())));
}
