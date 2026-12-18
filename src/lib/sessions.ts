import type { Pool } from "pg";
import { withTransaction } from "./db";
import { isIsoDate, phaseOn } from "./dates";
import { HttpError } from "./errors";
import { effortDetail, isRunKey, pacePerMile } from "./format";
import { loadProgram, targetRunMeters } from "./plan-files";
import {
  SESSION_KINDS,
  type Block,
  type Exercise,
  type LogKind,
  type SessionKind,
  type SessionPlan,
  type SessionSummary,
  type SessionView,
  type SetLog,
  type StravaMatch,
} from "./types";

export type { SessionSummary };

type SessionRow = {
  id: string;
  session_date: string;
  phase: string;
  kind: string;
  title: string;
  venue: string | null;
  summary: string | null;
  coach_note: string | null;
  include_warmup: boolean;
  blocks: Block[];
  source: string;
  edited: boolean;
  rpe: number | null;
  athlete_note: string | null;
  warmup_done: boolean;
  completed_at: Date | string | null;
};

export async function listSessions(pool: Pool, from: string, to: string): Promise<SessionSummary[]> {
  const result = await pool.query<{
    id: string;
    session_date: string;
    phase: string;
    kind: string;
    title: string;
    venue: string | null;
    summary: string | null;
    rpe: number | null;
    completed_at: Date | null;
    edited: boolean;
    log_count: string;
  }>(
    `SELECT s.id, s.session_date::text AS session_date, s.phase, s.kind, s.title, s.venue,
            s.summary, s.rpe, s.completed_at, s.edited, COUNT(l.id)::text AS log_count
     FROM sessions s
     LEFT JOIN set_logs l ON l.session_id = s.id
     WHERE s.session_date BETWEEN $1::date AND $2::date
     GROUP BY s.id
     ORDER BY s.session_date, s.id`,
    [from, to],
  );
  return result.rows.map((row) => ({
    id: row.id,
    date: row.session_date,
    phase: row.phase,
    kind: row.kind,
    title: row.title,
    venue: row.venue,
    summary: row.summary,
    rpe: row.rpe,
    completedAt: stamp(row.completed_at),
    edited: row.edited,
    logCount: Number(row.log_count),
  }));
}

export async function getSession(pool: Pool, id: string): Promise<SessionView | null> {
  const result = await pool.query<SessionRow>("SELECT * FROM sessions WHERE id = $1", [id]);
  const row = result.rows[0];
  if (!row) return null;
  const logs = await logsFor(pool, id);
  const hints = await hintsFor(pool, row);
  const strava = await stravaFor(pool, id);
  return toView(row, logs, hints, strava);
}

export async function insertPlanSession(
  pool: Pool,
  session: SessionPlan,
  source: "file" | "ui",
  edited: boolean,
): Promise<void> {
  await pool.query(
    `INSERT INTO sessions (
       id, session_date, phase, kind, title, venue, summary, coach_note,
       include_warmup, blocks, source, edited
     ) VALUES ($1,$2::date,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12)`,
    [
      session.id,
      session.date,
      session.phase,
      session.kind,
      session.title,
      session.venue ?? null,
      session.summary ?? null,
      session.coachNote ?? null,
      session.includeWarmup,
      JSON.stringify(session.blocks),
      source,
      edited,
    ],
  );
}

export async function updatePlanSession(pool: Pool, session: SessionPlan): Promise<boolean> {
  const result = await pool.query(
    `UPDATE sessions SET
       session_date = $2::date, phase = $3, kind = $4, title = $5, venue = $6,
       summary = $7, coach_note = $8, include_warmup = $9, blocks = $10::jsonb,
       updated_at = now()
     WHERE id = $1 AND edited = false AND completed_at IS NULL`,
    [
      session.id,
      session.date,
      session.phase,
      session.kind,
      session.title,
      session.venue ?? null,
      session.summary ?? null,
      session.coachNote ?? null,
      session.includeWarmup,
      JSON.stringify(session.blocks),
    ],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function createSession(pool: Pool, body: unknown): Promise<SessionView> {
  const record = asRecord(body);
  const date = String(record.date ?? "");
  const kind = String(record.kind ?? "");
  if (!isIsoDate(date)) throw new HttpError(400, "date must be YYYY-MM-DD");
  if (!isKind(kind)) throw new HttpError(400, "unknown session kind");
  const requested = record.title == null ? "" : String(record.title).trim();
  const title = clip(requested || defaultTitle(kind), 120);
  const id = await uniqueId(pool, `${date}-${kind}`);
  const phase = phaseForNewSession(date);
  const plan: SessionPlan = {
    id,
    date,
    phase,
    kind,
    title,
    venue: defaultVenue(kind),
    summary: "Added on the phone.",
    coachNote: "",
    includeWarmup: true,
    blocks: [{ name: "Work", exercises: [starterExercise(kind)] }],
  };
  await insertPlanSession(pool, plan, "ui", true);
  const created = await getSession(pool, id);
  if (!created) throw new HttpError(500, "server_error");
  return created;
}

export async function updateSession(
  pool: Pool,
  id: string,
  body: unknown,
): Promise<SessionView> {
  const existing = await getSession(pool, id);
  if (!existing) throw new HttpError(404, "session not found");
  const patch = readPatch(body);
  await pool.query(
    `UPDATE sessions SET
       title = $2, venue = $3, summary = $4, coach_note = $5, include_warmup = $6,
       blocks = $7::jsonb, kind = $8, edited = true, updated_at = now()
     WHERE id = $1`,
    [
      id,
      patch.title,
      patch.venue,
      patch.summary,
      patch.coachNote,
      patch.includeWarmup,
      JSON.stringify(patch.blocks),
      patch.kind,
    ],
  );
  const updated = await getSession(pool, id);
  if (!updated) throw new HttpError(500, "server_error");
  return updated;
}

export async function deleteSession(pool: Pool, id: string, force: boolean): Promise<void> {
  await withTransaction(pool, async (client) => {
    const existing = await client.query("SELECT id FROM sessions WHERE id = $1 FOR UPDATE", [id]);
    if (!existing.rowCount) throw new HttpError(404, "session not found");
    if (!force) {
      const logs = await client.query("SELECT 1 FROM set_logs WHERE session_id = $1 LIMIT 1", [id]);
      if (logs.rowCount) {
        throw new HttpError(409, "session has logs; pass force to delete them too");
      }
    }
    await client.query("DELETE FROM sessions WHERE id = $1", [id]);
  });
}

export async function logSet(pool: Pool, sessionId: string, body: unknown): Promise<SessionView> {
  const session = await getSession(pool, sessionId);
  if (!session) throw new HttpError(404, "session not found");
  const input = readLog(body);
  const exercise = session.blocks
    .flatMap((block) => block.exercises)
    .find((item) => item.key === input.exerciseKey);
  if (!exercise) throw new HttpError(400, "that exercise is not in this session");
  if (!Number.isInteger(input.setIndex) || input.setIndex < 1 || input.setIndex > exercise.sets) {
    throw new HttpError(400, "set is out of range");
  }
  if (
    input.weight == null &&
    input.reps == null &&
    input.distance == null &&
    input.durationSec == null
  ) {
    throw new HttpError(400, "enter at least one number");
  }
  const id = `${sessionId}:${input.exerciseKey}:${input.setIndex}`;
  await pool.query(
    `INSERT INTO set_logs (
       id, session_id, exercise_key, exercise_name, log_kind, set_index,
       weight, weight_unit, reps, distance, distance_unit, duration_sec
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     ON CONFLICT (session_id, exercise_key, set_index) DO UPDATE SET
       exercise_name = EXCLUDED.exercise_name,
       log_kind = EXCLUDED.log_kind,
       weight = EXCLUDED.weight,
       weight_unit = EXCLUDED.weight_unit,
       reps = EXCLUDED.reps,
       distance = EXCLUDED.distance,
       distance_unit = EXCLUDED.distance_unit,
       duration_sec = EXCLUDED.duration_sec,
       updated_at = now()`,
    [
      id,
      sessionId,
      exercise.key,
      exercise.name,
      exercise.log,
      input.setIndex,
      input.weight,
      input.weight == null ? null : input.weightUnit || "lb",
      input.reps,
      input.distance,
      input.distance == null ? null : input.distanceUnit,
      input.durationSec,
    ],
  );
  const updated = await getSession(pool, sessionId);
  if (!updated) throw new HttpError(500, "server_error");
  return updated;
}

export async function completeSession(
  pool: Pool,
  id: string,
  body: unknown,
): Promise<SessionView> {
  const existing = await pool.query("SELECT id FROM sessions WHERE id = $1", [id]);
  if (!existing.rowCount) throw new HttpError(404, "session not found");
  const record = asRecord(body);
  const rpe = Number(record.rpe);
  if (!Number.isInteger(rpe) || rpe < 1 || rpe > 10) throw new HttpError(400, "rpe must be 1 to 10");
  const note = record.note == null ? null : clip(String(record.note), 2000);
  await pool.query(
    `UPDATE sessions SET rpe = $2, athlete_note = $3, completed_at = now(), updated_at = now()
     WHERE id = $1`,
    [id, rpe, note],
  );
  const updated = await getSession(pool, id);
  if (!updated) throw new HttpError(500, "server_error");
  return updated;
}

export async function reopenSession(pool: Pool, id: string): Promise<SessionView> {
  const result = await pool.query(
    `UPDATE sessions SET completed_at = NULL, updated_at = now() WHERE id = $1`,
    [id],
  );
  if (!result.rowCount) throw new HttpError(404, "session not found");
  const updated = await getSession(pool, id);
  if (!updated) throw new HttpError(500, "server_error");
  return updated;
}

export async function setWarmup(pool: Pool, id: string, done: boolean): Promise<SessionView> {
  const result = await pool.query(
    `UPDATE sessions SET warmup_done = $2, updated_at = now() WHERE id = $1`,
    [id, done],
  );
  if (!result.rowCount) throw new HttpError(404, "session not found");
  const updated = await getSession(pool, id);
  if (!updated) throw new HttpError(500, "server_error");
  return updated;
}

export async function nextSession(pool: Pool, after: string): Promise<SessionSummary | null> {
  const rows = await listSessions(pool, after, "2027-12-31");
  return rows.find((session) => session.date > after && !session.completedAt) ?? rows.find((s) => s.date > after) ?? null;
}

function toView(
  row: SessionRow,
  logs: SetLog[],
  hints: SessionView["hints"],
  strava: StravaMatch | null,
): SessionView {
  return {
    id: row.id,
    date: row.session_date,
    phase: row.phase as SessionView["phase"],
    kind: row.kind as SessionView["kind"],
    title: row.title,
    venue: row.venue ?? undefined,
    summary: row.summary ?? undefined,
    coachNote: row.coach_note ?? undefined,
    includeWarmup: row.include_warmup,
    blocks: row.blocks,
    source: row.source,
    edited: row.edited,
    rpe: row.rpe,
    athleteNote: row.athlete_note,
    warmupDone: row.warmup_done,
    completedAt: stamp(row.completed_at),
    logs,
    hints,
    strava,
  };
}

async function logsFor(pool: Pool, sessionId: string): Promise<SetLog[]> {
  const result = await pool.query<{
    id: string;
    exercise_key: string;
    exercise_name: string;
    log_kind: LogKind;
    set_index: number;
    weight: string | null;
    weight_unit: string | null;
    reps: string | null;
    distance: string | null;
    distance_unit: string | null;
    duration_sec: number | null;
  }>(
    `SELECT id, exercise_key, exercise_name, log_kind, set_index, weight, weight_unit,
            reps, distance, distance_unit, duration_sec
     FROM set_logs WHERE session_id = $1 ORDER BY set_index`,
    [sessionId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    exerciseKey: row.exercise_key,
    exerciseName: row.exercise_name,
    logKind: row.log_kind,
    setIndex: row.set_index,
    weight: num(row.weight),
    weightUnit: row.weight_unit,
    reps: num(row.reps),
    distance: num(row.distance),
    distanceUnit: row.distance_unit,
    durationSec: row.duration_sec,
  }));
}

async function hintsFor(pool: Pool, row: SessionRow): Promise<SessionView["hints"]> {
  const keys = row.blocks.flatMap((block) => block.exercises.map((exercise) => exercise.key));
  if (keys.length === 0) return {};
  const result = await pool.query<{
    exercise_key: string;
    session_date: string;
    weight: string | null;
    weight_unit: string | null;
    reps: string | null;
    distance: string | null;
    distance_unit: string | null;
    duration_sec: number | null;
  }>(
    `SELECT DISTINCT ON (l.exercise_key)
        l.exercise_key, s.session_date::text AS session_date,
        l.weight, l.weight_unit, l.reps, l.distance, l.distance_unit, l.duration_sec
     FROM set_logs l
     JOIN sessions s ON s.id = l.session_id
     WHERE l.exercise_key = ANY($1::text[]) AND s.session_date < $2::date
     ORDER BY l.exercise_key, s.session_date DESC, l.set_index DESC`,
    [keys, row.session_date],
  );
  const hints: SessionView["hints"] = {};
  for (const hint of result.rows) {
    hints[hint.exercise_key] = {
      date: hint.session_date,
      detail: effortDetail({
        weight: num(hint.weight),
        weightUnit: hint.weight_unit,
        reps: num(hint.reps),
        distance: num(hint.distance),
        distanceUnit: hint.distance_unit,
        durationSec: hint.duration_sec,
      }),
    };
  }
  return hints;
}

async function stravaFor(pool: Pool, sessionId: string): Promise<StravaMatch | null> {
  const result = await pool.query<{
    id: string;
    name: string;
    distance_m: string;
    moving_time_sec: number;
    average_heartrate: string | null;
    start_date_local: string;
  }>(
    `SELECT a.id, a.name, a.distance_m, a.moving_time_sec, a.average_heartrate, a.start_date_local
     FROM strava_links ln
     JOIN strava_activities a ON a.id = ln.activity_id
     WHERE ln.session_id = $1`,
    [sessionId],
  );
  const row = result.rows[0];
  if (!row) return null;
  const distanceM = Number(row.distance_m);
  return {
    activityId: Number(row.id),
    name: row.name,
    distanceM,
    movingTimeSec: row.moving_time_sec,
    pace: pacePerMile(distanceM, row.moving_time_sec),
    averageHeartrate: row.average_heartrate == null ? null : Math.round(Number(row.average_heartrate)),
    startLocal: row.start_date_local,
  };
}

function readLog(body: unknown) {
  const record = asRecord(body);
  const exerciseKey = String(record.exerciseKey ?? "");
  if (!/^[a-z0-9-]{1,40}$/.test(exerciseKey)) throw new HttpError(400, "bad exercise");
  const weight = optionalNumber(record.weight, 0, 2000, "weight");
  const distance = optionalNumber(record.distance, 0, 100000, "distance");
  const weightUnit = weightUnitOf(record.weightUnit);
  const distanceUnit = distanceUnitOf(record.distanceUnit);
  if (weight != null && weightUnit == null) throw new HttpError(400, "weight unit must be lb or kg");
  if (distance != null && distanceUnit == null) throw new HttpError(400, "distance unit must be m, km, or mi");
  return {
    exerciseKey,
    setIndex: Number(record.setIndex),
    weight,
    weightUnit: weight == null ? "lb" : weightUnit,
    reps: optionalNumber(record.reps, 0, 500, "reps"),
    distance,
    distanceUnit: distance == null ? null : distanceUnit,
    durationSec: optionalInteger(record.durationSec, 0, 6 * 3600, "time"),
  };
}

function readPatch(body: unknown): {
  title: string;
  venue: string | null;
  summary: string | null;
  coachNote: string | null;
  includeWarmup: boolean;
  kind: SessionKind;
  blocks: Block[];
} {
  const record = asRecord(body);
  if (!isKind(String(record.kind ?? ""))) throw new HttpError(400, "unknown session kind");
  const title = clip(String(record.title ?? "").trim(), 120);
  if (!title) throw new HttpError(400, "title is required");
  const blocks = readBlocks(record.blocks);
  return {
    title,
    venue: record.venue == null ? null : clip(String(record.venue), 80),
    summary: record.summary == null ? null : clip(String(record.summary), 240),
    coachNote: record.coachNote == null ? null : clip(String(record.coachNote), 2000),
    includeWarmup: Boolean(record.includeWarmup),
    kind: record.kind as SessionKind,
    blocks,
  };
}

function readBlocks(value: unknown): Block[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 12) {
    throw new HttpError(400, "a session needs 1 to 12 blocks");
  }
  const keys = new Set<string>();
  return value.map((block) => {
    const record = asRecord(block);
    const name = clip(String(record.name ?? "").trim(), 80);
    if (!name) throw new HttpError(400, "every block needs a name");
    if (!Array.isArray(record.exercises) || record.exercises.length === 0 || record.exercises.length > 24) {
      throw new HttpError(400, "each block needs 1 to 24 exercises");
    }
    const exercises = record.exercises.map((exercise) => readExercise(exercise, keys));
    return { name, exercises };
  });
}

function readExercise(value: unknown, keys: Set<string>): Exercise {
  const record = asRecord(value);
  const name = clip(String(record.name ?? "").trim(), 80);
  if (!name) throw new HttpError(400, "every exercise needs a name");
  let key = String(record.key ?? "").trim();
  if (!/^[a-z0-9-]{1,40}$/.test(key)) key = slug(name);
  key = uniqueExerciseKey(key, keys);
  keys.add(key);
  const log = record.log === "segment" ? "segment" : record.log === "strength" ? "strength" : null;
  if (!log) throw new HttpError(400, "log must be strength or segment");
  const sets = Number(record.sets);
  if (!Number.isInteger(sets) || sets < 1 || sets > 30) throw new HttpError(400, "sets must be 1 to 30");
  const exercise: Exercise = { key, name, log, sets };
  const reps = optionalText(record.reps, 40);
  const load = optionalText(record.load, 80);
  const distance = optionalText(record.distance, 40);
  const pace = optionalText(record.pace, 40);
  const cue = optionalText(record.cue, 400);
  if (reps) exercise.reps = reps;
  if (load) exercise.load = load;
  if (distance) exercise.distance = distance;
  if (pace) exercise.pace = pace;
  if (cue) exercise.cue = cue;
  if (record.restSec != null && record.restSec !== "") {
    const rest = Number(record.restSec);
    if (!Number.isInteger(rest) || rest < 0 || rest > 3600) throw new HttpError(400, "rest is out of range");
    exercise.restSec = rest;
  }
  return exercise;
}

function starterExercise(kind: SessionKind): Exercise {
  if (kind === "strength") {
    return {
      key: "goblet-squat",
      name: "Goblet squat",
      log: "strength",
      sets: 3,
      reps: "8",
      load: "moderate",
      restSec: 90,
      cue: "No overhead pressing.",
    };
  }
  if (kind === "stations" || kind === "benchmark" || kind === "race") {
    return {
      key: "skierg",
      name: "SkiErg",
      log: "segment",
      sets: 1,
      distance: "1000 m",
      cue: "Record the time.",
    };
  }
  return {
    key: kind === "long-run" ? "long-run" : "easy-run",
    name: kind === "long-run" ? "Long run" : "Easy run",
    log: "segment",
    sets: 1,
    distance: kind === "long-run" ? "4 mi" : "3 mi",
    pace: "10:15–11:00/mi",
    cue: "Easy. Stop if the knee gets sharp.",
  };
}

function defaultTitle(kind: SessionKind): string {
  const names: Record<SessionKind, string> = {
    strength: "Strength",
    run: "Run",
    stations: "Stations",
    "long-run": "Long run",
    benchmark: "Benchmark",
    race: "Race",
    optional: "Optional",
  };
  return names[kind];
}

function defaultVenue(kind: SessionKind): string {
  if (kind === "strength") return "Tonal or gym";
  if (kind === "optional") return "Peloton";
  if (kind === "race") return "Hyrox";
  return "Life Time";
}

export function phaseForNewSession(date: string): SessionPlan["phase"] {
  const program = loadProgram();
  const match = phaseOn(program, date);
  if (match) return match.id;
  const phases = program.phases;
  if (phases.length === 0) return "base";
  if (date < phases[0].start) return phases[0].id;
  return phases[phases.length - 1].id;
}

export function uniqueExerciseKey(base: string, keys: Set<string>): string {
  const root = base.slice(0, 40) || "exercise";
  if (!keys.has(root)) return root;
  for (let n = 2; n <= 999; n += 1) {
    const suffix = `-${n}`;
    const key = `${root.slice(0, 40 - suffix.length)}${suffix}`;
    if (!keys.has(key)) return key;
  }
  throw new HttpError(400, "too many exercises with the same name");
}

async function uniqueId(pool: Pool, base: string): Promise<string> {
  const root = base.slice(0, 72);
  for (let n = 1; n <= 50; n += 1) {
    const id = n === 1 ? root : `${root}-${n}`;
    const existing = await pool.query("SELECT 1 FROM sessions WHERE id = $1", [id]);
    if (!existing.rowCount) return id;
  }
  throw new HttpError(409, "too many sessions on that day");
}

function optionalNumber(value: unknown, min: number, max: number, label: string): number | null {
  if (value == null || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    throw new HttpError(400, `${label} is out of range`);
  }
  return number;
}

function optionalInteger(value: unknown, min: number, max: number, label: string): number | null {
  const number = optionalNumber(value, min, max, label);
  if (number != null && !Number.isInteger(number)) throw new HttpError(400, `${label} is out of range`);
  return number;
}

function weightUnitOf(value: unknown): "lb" | "kg" | null {
  if (value == null || value === "") return "lb";
  const unit = String(value).trim().toLowerCase();
  if (unit === "lb" || unit === "kg") return unit;
  return null;
}

function distanceUnitOf(value: unknown): "m" | "km" | "mi" | null {
  if (value == null || value === "") return null;
  const unit = String(value).trim().toLowerCase();
  if (unit === "m" || unit === "km" || unit === "mi") return unit;
  return null;
}

function optionalText(value: unknown, max: number): string | undefined {
  if (value == null) return undefined;
  const text = String(value).trim();
  if (!text) return undefined;
  return clip(text, max);
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "expected an object");
  }
  return value as Record<string, unknown>;
}

function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

function slug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return base || "exercise";
}

function isKind(value: string): value is SessionKind {
  return (SESSION_KINDS as readonly string[]).includes(value);
}

function num(value: string | null): number | null {
  if (value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function stamp(value: Date | string | null): string | null {
  if (!value) return null;
  return new Date(value).toISOString();
}

export function sessionTargetMeters(blocks: Block[]): number | null {
  return targetRunMeters({ blocks });
}

export { isRunKey };
