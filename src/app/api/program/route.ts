import { json, withUser } from "../../../lib/http";
import { loadProgram } from "../../../lib/plan-files";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  return withUser(request, async () => json(loadProgram()));
}
