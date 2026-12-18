import { boot } from "../../../lib/boot";
import { getPool } from "../../../lib/db";
import { json } from "../../../lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    await boot();
    await getPool().query("SELECT 1");
    return json({ ok: true });
  } catch {
    return json({ ok: false, error: "database_unavailable" }, 503);
  }
}
