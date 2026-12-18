import { getPool } from "../../../../../lib/db";
import { HttpError } from "../../../../../lib/errors";
import { json, readJson, withUser } from "../../../../../lib/http";
import { setWarmup } from "../../../../../lib/sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  return withUser(request, async () => {
    const { id } = await context.params;
    const body = await readJson(request);
    if (!body || typeof body !== "object" || !("done" in body)) {
      throw new HttpError(400, "done is required");
    }
    return json(await setWarmup(getPool(), id, Boolean((body as { done: unknown }).done)));
  });
}
