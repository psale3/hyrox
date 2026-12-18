import { getPool } from "../../../../../lib/db";
import { json, withUser } from "../../../../../lib/http";
import { reopenSession } from "../../../../../lib/sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  return withUser(request, async () => {
    const { id } = await context.params;
    return json(await reopenSession(getPool(), id));
  });
}
