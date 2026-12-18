import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireUser } from "../../../../lib/auth";
import { boot } from "../../../../lib/boot";
import { publicOrigin } from "../../../../lib/http";
import { authorizeUrl, stravaSecret } from "../../../../lib/strava";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const origin = publicOrigin(request);
  if (!stravaSecret()) return new Response(missingSecretPage(), { headers: htmlHeaders() });
  try {
    await boot();
  } catch {
    return NextResponse.redirect(`${origin}/progress?strava=unavailable`);
  }
  const state = randomBytes(16).toString("hex");
  const response = NextResponse.redirect(authorizeUrl(origin, state));
  response.cookies.set("hyrox_strava_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https:"),
    path: "/",
    maxAge: 600,
  });
  return response;
}

function htmlHeaders(): HeadersInit {
  return { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" };
}

function missingSecretPage(): string {
  return `<!doctype html>
<html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Strava</title></head>
<body style="font-family: sans-serif; background:#10110e; color:#f3f1e7; margin:0; padding:32px">
<main style="max-width:32rem">
<h1>Strava is not connected</h1>
<p>The training log works without it. To pull runs, add an app secret named <strong>STRAVA_CLIENT_SECRET</strong> for Strava client id 305993, then open Connect again.</p>
<p><a style="color:#e2ff3d" href="/progress">Back to progress</a></p>
</main></body></html>`;
}
