import { getPool } from "../../../../lib/db";
import { json, withUser } from "../../../../lib/http";
import { seed } from "../../../../lib/seed";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return withUser(request, async () => {
    const result = await seed(getPool());
    return json(result);
  });
}
