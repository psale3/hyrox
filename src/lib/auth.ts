import { requireIdentity, type VerifiedIdentity } from "../../cursor/identity";

/**
 * Private-app sign-in is Cursor's, not ours. On the published host this
 * checks the signed identity header. Locally, with no CURSOR_APP_ID, it
 * resolves to the invented viewer in cursor/identity.dev.ts.
 */
export async function requireUser(request: Request): Promise<VerifiedIdentity | Response> {
  return requireIdentity(request);
}
