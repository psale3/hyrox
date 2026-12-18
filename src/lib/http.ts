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

function isPublicHost(value: string): boolean {
  return (
    value.length > 0 &&
    value.length <= 255 &&
    /^[a-z0-9.-]+(?::\d{1,5})?$|^\[(?:[0-9a-f:]+)\](?::\d{1,5})?$/i.test(value)
  );
}

function firstValidHost(header: string | null): string {
  if (!header) return "";
  for (const part of header.split(",")) {
    const candidate = part.trim();
    if (isPublicHost(candidate)) return candidate;
  }
  return "";
}

function firstValidProto(header: string | null, fallback: "http" | "https"): "http" | "https" {
  if (!header) return fallback;
  for (const part of header.split(",")) {
    const candidate = part.trim().toLowerCase();
    if (candidate === "http" || candidate === "https") return candidate;
  }
  return fallback;
}

export function publicOrigin(request: Request): string {
  const url = new URL(request.url);
  const forwardedHost = firstValidHost(request.headers.get("x-forwarded-host"));
  const requestHost = firstValidHost(request.headers.get("host"));
  const urlHost = isPublicHost(url.host) ? url.host : "";
  const host = forwardedHost || requestHost || urlHost || "localhost";
  const fallbackProto = url.protocol === "http:" ? "http" : "https";
  const proto = firstValidProto(request.headers.get("x-forwarded-proto"), fallbackProto);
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
