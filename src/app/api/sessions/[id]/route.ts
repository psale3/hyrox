import { getPool } from "../../../../lib/db";
import { json, readJson, withUser } from "../../../../lib/http";
import { deleteSession, getSession, updateSession } from "../../../../lib/sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  return withUser(request, async () => {
    const { id } = await context.params;
    const session = await getSession(getPool(), id);
    if (!session) return json({ error: "session not found" }, 404);
    return json(session);
  });
}

export async function PUT(request: Request, context: Context) {
  return withUser(request, async () => {
    const { id } = await context.params;
    const session = await updateSession(getPool(), id, await readJson(request));
    return json(session);
  });
}

export async function DELETE(request: Request, context: Context) {
  return withUser(request, async () => {
    const { id } = await context.params;
    const force = new URL(request.url).searchParams.get("force") === "1";
    await deleteSession(getPool(), id, force);
    return json({ ok: true });
  });
}
