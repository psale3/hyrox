import { requireUser } from "./auth";
import { boot } from "./boot";
import { HttpError } from "./errors";
import { isIsoDate } from "./dates";

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "expected JSON");
  }
}

export function queryDate(request: Request, name: string, fallback?: string): string {
  const value = new URL(request.url).searchParams.get(name) ?? fallback;
  if (!value || !isIsoDate(value)) throw new HttpError(400, `${name} must be YYYY-MM-DD`);
  return value;
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export function publicOrigin(request: Request): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host") || url.host;
  const proto = forwardedProto || url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

export async function withUser(request: Request, fn: () => Promise<Response>): Promise<Response> {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  try {
    await boot();
    return await fn();
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    console.error(error);
    return json({ error: safeMessage(error) }, 500);
  }
}

function safeMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message.startsWith("plan/")) return message.slice(0, 300);
  if (/DATABASE_URL|password authentication|ECONNREFUSED|ENOTFOUND|connect/i.test(message)) {
    return "database_unavailable";
  }
  return "server_error";
}
