import { NextResponse } from "next/server";
import { requireUser } from "../../../../lib/auth";
import { boot } from "../../../../lib/boot";
import { publicOrigin } from "../../../../lib/http";
import { exchangeCode, safeEqual } from "../../../../lib/strava";
import { getPool } from "../../../../lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const origin = publicOrigin(request);
  const url = new URL(request.url);
  const back = (flag: string) => {
    const response = NextResponse.redirect(`${origin}/progress?strava=${flag}`);
    response.cookies.set("hyrox_strava_state", "", { path: "/", maxAge: 0 });
    return response;
  };
  if (url.searchParams.get("error")) return back("denied");
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const saved = readCookie(request.headers.get("cookie") ?? "", "hyrox_strava_state");
  if (!code || !state || !saved || !safeEqual(state, saved)) return back("error");
  try {
    await boot();
    await exchangeCode(getPool(), origin, code);
  } catch {
    return back("error");
  }
  return back("connected");
}

function readCookie(header: string, name: string): string {
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}
