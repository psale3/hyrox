import { getPool } from "../../../../lib/db";
import { json, withUser } from "../../../../lib/http";
import { disconnectStrava, stravaStatus } from "../../../../lib/strava";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return withUser(request, async () => {
    await disconnectStrava(getPool());
    return json(await stravaStatus(getPool()));
  });
}
