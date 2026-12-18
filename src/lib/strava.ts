import { timingSafeEqual } from "node:crypto";
import type { Pool } from "pg";
import { STRAVA_CALLBACK_PATH, STRAVA_CLIENT_ID, STRAVA_SCOPES } from "./constants";
import { withTransaction } from "./db";
import { HttpError } from "./errors";
import { pacePerMile } from "./format";
import { matchRuns } from "./match";
import { targetRunMeters } from "./plan-files";
import type { Block } from "./types";

const TOKEN_URL = "https://www.strava.com/oauth/token";
const AUTHORIZE_URL = "https://www.strava.com/oauth/authorize";
const DEAUTHORIZE_URL = "https://www.strava.com/oauth/deauthorize";
const ACTIVITIES_URL = "https://www.strava.com/api/v3/athlete/activities";

export type StravaStatus = {
  secretConfigured: boolean;
  connected: boolean;
  athleteName: string | null;
  lastSyncAt: string | null;
  recent: {
    id: number;
    name: string;
    localDate: string;
    distanceM: number;
    movingTimeSec: number;
    pace: string | null;
    averageHeartrate: number | null;
    sessionId: string | null;
  }[];
};

type TokenRow = {
  athlete_id: string | null;
  athlete_name: string | null;
  access_token: string;
  refresh_token: string;
  expires_at: Date;
  scope: string | null;
  last_sync_at: Date | null;
};

/** Empty when the app secret has not been added yet. The app still runs. */
export function stravaSecret(): string | undefined {
  const value = process.env.STRAVA_CLIENT_SECRET;
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed;
}

export function authorizeUrl(origin: string, state: string): string {
  const redirect = `${origin}${STRAVA_CALLBACK_PATH}`;
  const params = new URLSearchParams({
    client_id: STRAVA_CLIENT_ID,
    redirect_uri: redirect,
    response_type: "code",
    approval_prompt: "auto",
    scope: STRAVA_SCOPES,
    state,
  });
  return `${AUTHORIZE_URL}?${params.toString()}`;
}

export function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function stravaStatus(pool: Pool): Promise<StravaStatus> {
  const connection = await tokenRow(pool);
  const recent = connection ? await recentActivities(pool) : [];
  return {
    secretConfigured: Boolean(stravaSecret()),
    connected: Boolean(connection),
    athleteName: connection?.athlete_name ?? null,
    lastSyncAt: connection?.last_sync_at ? connection.last_sync_at.toISOString() : null,
    recent,
  };
}

export async function exchangeCode(pool: Pool, origin: string, code: string): Promise<void> {
  const secret = stravaSecret();
  if (!secret) throw new HttpError(400, "STRAVA_CLIENT_SECRET is not set");
  const payload = await stravaPost({
    client_id: STRAVA_CLIENT_ID,
    client_secret: secret,
    code,
    grant_type: "authorization_code",
    redirect_uri: `${origin}${STRAVA_CALLBACK_PATH}`,
  });
  await saveToken(pool, payload);
}

export async function disconnectStrava(pool: Pool): Promise<void> {
  const row = await tokenRow(pool);
  if (row?.access_token) {
    try {
      await deauthorize(row.access_token);
    } catch {
      // Strava can be down. The phone still needs the tokens forgotten.
    }
  }
  await withTransaction(pool, async (client) => {
    await client.query("DELETE FROM strava_links");
    await client.query("DELETE FROM strava_activities");
    await client.query("DELETE FROM strava_connection");
  });
}

export async function syncStrava(pool: Pool): Promise<StravaStatus> {
  const secret = stravaSecret();
  if (!secret) throw new HttpError(400, "STRAVA_CLIENT_SECRET is not set");
  const row = await tokenRow(pool);
  if (!row) throw new HttpError(400, "Strava is not connected");
  if (row.last_sync_at && Date.now() - row.last_sync_at.getTime() < 30_000) {
    return stravaStatus(pool);
  }
  const access = await freshAccessToken(pool, row, secret);
  const activities = await fetchActivities(access);
  for (const activity of activities) {
    await pool.query(
      `INSERT INTO strava_activities (
         id, name, sport_type, start_date, start_date_local, distance_m,
         moving_time_sec, elapsed_time_sec, average_heartrate, average_speed
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         sport_type = EXCLUDED.sport_type,
         distance_m = EXCLUDED.distance_m,
         moving_time_sec = EXCLUDED.moving_time_sec,
         elapsed_time_sec = EXCLUDED.elapsed_time_sec,
         average_heartrate = EXCLUDED.average_heartrate,
         average_speed = EXCLUDED.average_speed,
         updated_at = now()`,
      [
        activity.id,
        activity.name,
        activity.sport,
        activity.startDate,
        activity.startLocal,
        activity.distanceM,
        activity.moving,
        activity.elapsed,
        activity.heartrate,
        activity.speed,
      ],
    );
  }
  await rematch(pool);
  await pool.query("UPDATE strava_connection SET last_sync_at = now(), updated_at = now() WHERE id = 1");
  return stravaStatus(pool);
}

async function rematch(pool: Pool): Promise<void> {
  const sessions = await pool.query<{ id: string; session_date: string; kind: string; blocks: Block[] }>(
    `SELECT id, session_date::text AS session_date, kind, blocks FROM sessions`,
  );
  const activities = await pool.query<{
    id: string;
    sport_type: string;
    start_date_local: string;
    distance_m: string;
  }>("SELECT id, sport_type, start_date_local, distance_m FROM strava_activities");
  const links = matchRuns(
    sessions.rows.map((session) => ({
      id: session.id,
      date: session.session_date,
      kind: session.kind,
      targetMeters: targetRunMeters({ blocks: session.blocks }),
    })),
    activities.rows.map((activity) => ({
      id: Number(activity.id),
      sport: activity.sport_type,
      localDate: activity.start_date_local.slice(0, 10),
      distanceM: Number(activity.distance_m),
    })),
  );
  await withTransaction(pool, async (client) => {
    await client.query("DELETE FROM strava_links");
    for (const link of links) {
      await client.query(`INSERT INTO strava_links (session_id, activity_id) VALUES ($1, $2)`, [
        link.sessionId,
        link.activityId,
      ]);
    }
  });
}

async function deauthorize(accessToken: string): Promise<void> {
  const response = await fetch(DEAUTHORIZE_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ access_token: accessToken }),
    signal: AbortSignal.timeout(8_000),
  });
  await response.text();
}

async function freshAccessToken(pool: Pool, row: TokenRow, secret: string): Promise<string> {
  if (row.expires_at.getTime() > Date.now() + 5 * 60_000) return row.access_token;
  const payload = await stravaPost({
    client_id: STRAVA_CLIENT_ID,
    client_secret: secret,
    grant_type: "refresh_token",
    refresh_token: row.refresh_token,
  });
  await saveToken(pool, payload);
  return payload.access_token;
}

async function fetchActivities(accessToken: string): Promise<StravaActivity[]> {
  const after = Math.floor(Date.UTC(2026, 11, 1) / 1000);
  const collected: StravaActivity[] = [];
  for (let page = 1; page <= 8; page += 1) {
    const url = new URL(ACTIVITIES_URL);
    url.searchParams.set("after", String(after));
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", String(page));
    const response = await fetch(url, {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new HttpError(502, "Strava did not return activities");
    const body: unknown = await response.json();
    if (!Array.isArray(body)) throw new HttpError(502, "Strava did not return activities");
    for (const item of body) collected.push(readActivity(item));
    if (body.length < 100) break;
  }
  return collected;
}

type StravaActivity = {
  id: number;
  name: string;
  sport: string;
  startDate: string;
  startLocal: string;
  distanceM: number;
  moving: number;
  elapsed: number;
  heartrate: number | null;
  speed: number | null;
};

function readActivity(value: unknown): StravaActivity {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const id = Number(record.id);
  if (!Number.isFinite(id)) throw new HttpError(502, "Strava returned an activity without an id");
  const sport = String(record.sport_type ?? record.type ?? "Workout");
  return {
    id,
    name: String(record.name ?? sport).slice(0, 160),
    sport: sport.slice(0, 40),
    startDate: String(record.start_date ?? new Date().toISOString()),
    startLocal: String(record.start_date_local ?? record.start_date ?? ""),
    distanceM: Number(record.distance ?? 0),
    moving: Number(record.moving_time ?? 0),
    elapsed: Number(record.elapsed_time ?? 0),
    heartrate: record.average_heartrate == null ? null : Number(record.average_heartrate),
    speed: record.average_speed == null ? null : Number(record.average_speed),
  };
}

type TokenPayload = {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  athlete?: { id?: number; firstname?: string };
  scope?: string;
};

async function stravaPost(body: Record<string, string>): Promise<TokenPayload> {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new HttpError(502, "Strava rejected the connection");
  const payload = (await response.json()) as TokenPayload;
  if (!payload.access_token || !payload.refresh_token) {
    throw new HttpError(502, "Strava rejected the connection");
  }
  return payload;
}

async function saveToken(pool: Pool, payload: TokenPayload): Promise<void> {
  const name = payload.athlete?.firstname?.trim() || null;
  await pool.query(
    `INSERT INTO strava_connection (
       id, athlete_id, athlete_name, access_token, refresh_token, expires_at, scope
     ) VALUES (1, $1, $2, $3, $4, to_timestamp($5), $6)
     ON CONFLICT (id) DO UPDATE SET
       athlete_id = EXCLUDED.athlete_id,
       athlete_name = EXCLUDED.athlete_name,
       access_token = EXCLUDED.access_token,
       refresh_token = EXCLUDED.refresh_token,
       expires_at = EXCLUDED.expires_at,
       scope = EXCLUDED.scope,
       updated_at = now()`,
    [
      payload.athlete?.id ?? null,
      name,
      payload.access_token,
      payload.refresh_token,
      payload.expires_at,
      payload.scope ?? STRAVA_SCOPES,
    ],
  );
}

async function tokenRow(pool: Pool): Promise<TokenRow | null> {
  const result = await pool.query<TokenRow>(
    `SELECT athlete_id, athlete_name, access_token, refresh_token, expires_at, scope, last_sync_at
     FROM strava_connection WHERE id = 1`,
  );
  return result.rows[0] ?? null;
}

async function recentActivities(pool: Pool): Promise<StravaStatus["recent"]> {
  const result = await pool.query<{
    id: string;
    name: string;
    start_date_local: string;
    distance_m: string;
    moving_time_sec: number;
    average_heartrate: string | null;
    session_id: string | null;
  }>(
    `SELECT a.id, a.name, a.start_date_local, a.distance_m, a.moving_time_sec,
            a.average_heartrate, ln.session_id
     FROM strava_activities a
     LEFT JOIN strava_links ln ON ln.activity_id = a.id
     ORDER BY a.start_date DESC
     LIMIT 8`,
  );
  return result.rows.map((row) => {
    const distanceM = Number(row.distance_m);
    return {
      id: Number(row.id),
      name: row.name,
      localDate: row.start_date_local.slice(0, 10),
      distanceM,
      movingTimeSec: row.moving_time_sec,
      pace: pacePerMile(distanceM, row.moving_time_sec),
      averageHeartrate: row.average_heartrate == null ? null : Math.round(Number(row.average_heartrate)),
      sessionId: row.session_id,
    };
  });
}
