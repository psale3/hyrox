import type { Pool } from "pg";
import { RACE_DATE } from "./constants";
import { addDays, daysBetween, mondayOf, phaseOn } from "./dates";
import { effortDetail, formatMiles, isRunKey, toMeters } from "./format";
import { loadProgram } from "./plan-files";
import { stravaStatus } from "./strava";
import type { Program } from "./types";

type LogRow = {
  session_id: string;
  session_date: string;
  exercise_key: string;
  exercise_name: string;
  log_kind: string;
  set_index: number;
  weight: string | null;
  weight_unit: string | null;
  reps: string | null;
  distance: string | null;
  distance_unit: string | null;
  duration_sec: number | null;
};

type SessionRow = {
  id: string;
  session_date: string;
  kind: string;
  title: string;
  completed_at: Date | null;
};

export async function progressReport(pool: Pool, today: string) {
  const program = loadProgram();
  const sessions = (
    await pool.query<SessionRow>(
      `SELECT id, session_date::text AS session_date, kind, title, completed_at
       FROM sessions ORDER BY session_date`,
    )
  ).rows;
  const logs = (
    await pool.query<LogRow>(
      `SELECT l.session_id, s.session_date::text AS session_date, l.exercise_key, l.exercise_name,
              l.log_kind, l.set_index, l.weight, l.weight_unit, l.reps, l.distance, l.distance_unit,
              l.duration_sec
       FROM set_logs l
       JOIN sessions s ON s.id = l.session_id
       ORDER BY s.session_date, l.set_index`,
    )
  ).rows;
  const links = (
    await pool.query<{ session_id: string; distance_m: string }>(
      `SELECT ln.session_id, a.distance_m
       FROM strava_links ln
       JOIN strava_activities a ON a.id = ln.activity_id`,
    )
  ).rows;
  const stravaMiles = new Map(links.map((link) => [link.session_id, Number(link.distance_m)]));

  return {
    today,
    raceDate: program.race.date || RACE_DATE,
    daysUntilRace: daysBetween(today, program.race.date),
    estimatedFinish: program.race.estimatedFinish,
    division: program.race.division,
    athlete: program.athlete,
    phase: phaseOn(program, today) ?? null,
    phases: program.phases,
    paces: program.paces,
    stations: stationReport(program, logs),
    benchmarks: benchmarkReport(program, sessions, logs),
    weeks: weekReport(program, sessions, logs, stravaMiles),
    exercises: exerciseReport(logs),
    strava: await stravaStatus(pool),
  };
}

function stationReport(program: Program, logs: LogRow[]) {
  return program.stations.map((station) => {
    const efforts = logs
      .filter((log) => log.exercise_key === station.key)
      .map((log) => {
        const distanceM = metersOf(log);
        return {
          date: log.session_date,
          sessionId: log.session_id,
          durationSec: log.duration_sec,
          distanceM,
          reps: log.reps == null ? null : Number(log.reps),
          detail: detail(log),
          raceDistance: isRaceDistance(station.key, distanceM, log.reps == null ? null : Number(log.reps)),
        };
      });
    return { ...station, efforts };
  });
}

function benchmarkReport(program: Program, sessions: SessionRow[], logs: LogRow[]) {
  return program.benchmarks.map((date) => {
    const session = sessions.find((item) => item.session_date === date);
    const efforts = session
      ? logs
          .filter((log) => log.session_id === session.id)
          .map((log) => ({ name: log.exercise_name, detail: detail(log) }))
      : [];
    return {
      date,
      sessionId: session?.id ?? null,
      title: session?.title ?? null,
      completed: Boolean(session?.completed_at),
      efforts,
    };
  });
}

function weekReport(
  program: Program,
  sessions: SessionRow[],
  logs: LogRow[],
  stravaMiles: Map<string, number>,
) {
  const weeks = [];
  let cursor = mondayOf(program.phases[0]?.start ?? "2026-12-14");
  const last = program.race.date;
  while (cursor <= last) {
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = addDays(cursor, index);
      const planned = sessions.filter((session) => session.session_date === date);
      return {
        date,
        planned: planned.length > 0,
        completed: planned.length > 0 && planned.every((session) => session.completed_at),
      };
    });
    const inWeek = sessions.filter((session) => session.session_date >= cursor && session.session_date < addDays(cursor, 7));
    let runMeters = 0;
    for (const session of inWeek) {
      const fromStrava = stravaMiles.get(session.id);
      if (fromStrava != null && (session.kind === "run" || session.kind === "long-run" || session.kind === "race")) {
        runMeters += fromStrava;
        continue;
      }
      for (const log of logs) {
        if (log.session_id !== session.id || !isRunKey(log.exercise_key)) continue;
        const meters = metersOf(log);
        if (meters != null) runMeters += meters;
      }
    }
    const strengthSets = logs.filter(
      (log) =>
        log.log_kind === "strength" &&
        log.session_date >= cursor &&
        log.session_date < addDays(cursor, 7),
    ).length;
    weeks.push({
      weekOf: cursor,
      phase: phaseOn(program, cursor)?.id ?? "taper",
      planned: inWeek.length,
      completed: inWeek.filter((session) => session.completed_at).length,
      strengthSets,
      runMiles: Math.round((runMeters / 1609.344) * 100) / 100,
      runLabel: formatMiles(runMeters),
      days,
    });
    cursor = addDays(cursor, 7);
  }
  return weeks;
}

function exerciseReport(logs: LogRow[]) {
  const byKey = new Map<string, LogRow[]>();
  for (const log of logs) {
    const list = byKey.get(log.exercise_key) ?? [];
    list.push(log);
    byKey.set(log.exercise_key, list);
  }
  return [...byKey.entries()]
    .map(([key, rows]) => {
      const byDay = new Map<string, LogRow[]>();
      for (const row of rows) {
        const list = byDay.get(row.session_date) ?? [];
        list.push(row);
        byDay.set(row.session_date, list);
      }
      const points = [...byDay.entries()].map(([date, dayLogs]) => {
        const strength = dayLogs.filter((log) => log.weight != null);
        const timed = dayLogs.filter((log) => log.duration_sec != null);
        const sample = strength[0] ?? timed[0] ?? dayLogs[0];
        const value =
          strength.length > 0
            ? Math.max(...strength.map((log) => Number(log.weight)))
            : timed.length > 0
              ? Math.min(...timed.map((log) => log.duration_sec ?? 0))
              : dayLogs.length;
        return { date, value, detail: detail(sample) };
      });
      return {
        key,
        name: rows[rows.length - 1]?.exercise_name ?? key,
        logKind: rows[0]?.log_kind ?? "strength",
        points,
      };
    })
    .sort((a, b) => {
      const aDate = a.points[a.points.length - 1]?.date ?? "";
      const bDate = b.points[b.points.length - 1]?.date ?? "";
      return bDate.localeCompare(aDate);
    });
}

function metersOf(log: LogRow): number | null {
  if (log.distance == null || !log.distance_unit) return null;
  return toMeters(Number(log.distance), log.distance_unit);
}

function detail(log: LogRow): string {
  return effortDetail({
    weight: log.weight == null ? null : Number(log.weight),
    weightUnit: log.weight_unit,
    reps: log.reps == null ? null : Number(log.reps),
    distance: log.distance == null ? null : Number(log.distance),
    distanceUnit: log.distance_unit,
    durationSec: log.duration_sec,
  });
}

function isRaceDistance(key: string, distanceM: number | null, reps: number | null): boolean {
  if (key === "wall-ball") return (reps ?? 0) >= 80;
  if (distanceM == null) return false;
  const windows: Record<string, [number, number]> = {
    skierg: [900, 1100],
    row: [900, 1100],
    "sled-push": [45, 55],
    "sled-pull": [45, 55],
    "burpee-broad-jump": [70, 90],
    "farmers-carry": [180, 220],
    "sandbag-lunge": [90, 110],
  };
  const window = windows[key];
  if (!window) return false;
  return distanceM >= window[0] && distanceM <= window[1];
}
