export class ApiError extends Error {}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) {
    throw new ApiError(body.error || `Request failed (${response.status})`);
  }
  return body as T;
}

export function friendlyError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.message === "database_unavailable") return "The training log can't reach its database.";
    if (error.message === "server_error") return "Something went wrong saving that.";
    return error.message;
  }
  return "The phone couldn't reach the app. Try again when you have a signal.";
}
