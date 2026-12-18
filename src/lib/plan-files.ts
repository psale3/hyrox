import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { isIsoDate } from "./dates";
import { isRunKey, parseDistance, toMeters } from "./format";
import {
  PHASES,
  SESSION_KINDS,
  type Block,
  type Exercise,
  type LogKind,
  type PhaseId,
  type Program,
  type SessionKind,
  type SessionPlan,
  type WeekPlan,
} from "./types";

const ROOT = path.join(process.cwd(), "plan");

export function loadProgram(): Program {
  const file = path.join(ROOT, "program.yaml");
  const value = parse(readFileSync(file, "utf8")) as Program;
  if (!value?.race?.date || !isIsoDate(value.race.date)) {
    throw new Error("plan/program.yaml is missing a race date");
  }
  if (!Array.isArray(value.phases) || value.phases.length === 0) {
    throw new Error("plan/program.yaml is missing phases");
  }
  if (!Array.isArray(value.warmup?.exercises) || value.warmup.exercises.length === 0) {
    throw new Error("plan/program.yaml is missing the warmup");
  }
  return value;
}

export function loadWeeks(): WeekPlan[] {
  const dir = path.join(ROOT, "weeks");
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".yaml"))
    .sort();
  return files.map((name) => readWeek(path.join(dir, name), name));
}

export function loadSessions(): SessionPlan[] {
  return loadWeeks()
    .flatMap((week) => week.sessions)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export function targetRunMeters(session: Pick<SessionPlan, "blocks">): number | null {
  let total = 0;
  let any = false;
  for (const block of session.blocks) {
    for (const exercise of block.exercises) {
      if (!isRunKey(exercise.key)) continue;
      const parsed = parseDistance(exercise.distance);
      if (!parsed) continue;
      const meters = toMeters(parsed.value, parsed.unit);
      if (meters == null) continue;
      total += meters * exercise.sets;
      any = true;
    }
  }
  return any ? total : null;
}

function readWeek(file: string, name: string): WeekPlan {
  let value: unknown;
  try {
    value = parse(readFileSync(file, "utf8"));
  } catch (error) {
    const message = error instanceof Error ? error.message : "could not parse";
    throw new Error(`plan/weeks/${name}: ${message}`);
  }
  if (!value || typeof value !== "object") throw new Error(`plan/weeks/${name} is empty`);
  const week = value as WeekPlan;
  if (!isIsoDate(week.weekOf)) throw new Error(`plan/weeks/${name} has a bad weekOf`);
  if (!isPhase(week.phase)) throw new Error(`plan/weeks/${name} has a bad phase`);
  if (!week.label) throw new Error(`plan/weeks/${name} is missing a label`);
  if (!Array.isArray(week.sessions)) throw new Error(`plan/weeks/${name} is missing sessions`);
  week.sessions.forEach((session, index) => checkSession(session, `${name} session ${index + 1}`));
  return week;
}

function checkSession(session: SessionPlan, where: string) {
  if (!session.id || !isIsoDate(session.date)) throw new Error(`${where} needs an id and a date`);
  if (!isPhase(session.phase)) throw new Error(`${session.id} has a bad phase`);
  if (!isKind(session.kind)) throw new Error(`${session.id} has a bad kind`);
  if (!session.title) throw new Error(`${session.id} is missing a title`);
  if (typeof session.includeWarmup !== "boolean") {
    throw new Error(`${session.id} needs includeWarmup`);
  }
  if (!Array.isArray(session.blocks) || session.blocks.length === 0) {
    throw new Error(`${session.id} needs at least one block`);
  }
  const keys = new Set<string>();
  for (const block of session.blocks) checkBlock(block, session.id, keys);
}

function checkBlock(block: Block, sessionId: string, keys: Set<string>) {
  if (!block.name || !Array.isArray(block.exercises) || block.exercises.length === 0) {
    throw new Error(`${sessionId} has an empty block`);
  }
  for (const exercise of block.exercises) checkExercise(exercise, sessionId, keys);
}

function checkExercise(exercise: Exercise, sessionId: string, keys: Set<string>) {
  if (!exercise.key || !exercise.name) throw new Error(`${sessionId} has an exercise without a key`);
  if (keys.has(exercise.key)) throw new Error(`${sessionId} repeats exercise ${exercise.key}`);
  keys.add(exercise.key);
  if (exercise.log !== "strength" && exercise.log !== "segment") {
    throw new Error(`${sessionId} exercise ${exercise.key} has a bad log type`);
  }
  if (!Number.isInteger(exercise.sets) || exercise.sets < 1 || exercise.sets > 30) {
    throw new Error(`${sessionId} exercise ${exercise.key} has a bad set count`);
  }
}

function isPhase(value: string): value is PhaseId {
  return (PHASES as readonly string[]).includes(value);
}

function isKind(value: string): value is SessionKind {
  return (SESSION_KINDS as readonly string[]).includes(value);
}

export function isLogKind(value: string): value is LogKind {
  return value === "strength" || value === "segment";
}
