import { getPool } from "../../../../../lib/db";
import { json, readJson, withUser } from "../../../../../lib/http";
import { completeSession } from "../../../../../lib/sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  return withUser(request, async () => {
    const { id } = await context.params;
    const session = await completeSession(getPool(), id, await readJson(request));
    return json(session);
  });
}
