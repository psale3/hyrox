export const PHASES = ["base", "build", "peak", "taper"] as const;
export type PhaseId = (typeof PHASES)[number];

export const SESSION_KINDS = [
  "strength",
  "run",
  "stations",
  "long-run",
  "benchmark",
  "race",
  "optional",
] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];

export type LogKind = "strength" | "segment";

export type Exercise = {
  key: string;
  name: string;
  log: LogKind;
  sets: number;
  reps?: string;
  load?: string;
  distance?: string;
  pace?: string;
  restSec?: number;
  cue?: string;
};

export type Block = {
  name: string;
  exercises: Exercise[];
};

export type SessionPlan = {
  id: string;
  date: string;
  phase: PhaseId;
  kind: SessionKind;
  title: string;
  venue?: string;
  summary?: string;
  coachNote?: string;
  includeWarmup: boolean;
  blocks: Block[];
};

export type WeekPlan = {
  weekOf: string;
  phase: PhaseId;
  label: string;
  note?: string;
  sessions: SessionPlan[];
};

export type Phase = {
  id: PhaseId;
  name: string;
  start: string;
  end: string;
  focus: string;
};

export type Program = {
  athlete: string;
  race: {
    name: string;
    division: string;
    date: string;
    estimatedFinish: string;
    format: string;
  };
  paces: { id: string; name: string; range: string; detail: string }[];
  phases: Phase[];
  benchmarks: string[];
  stations: { key: string; name: string; race: string; load: string }[];
  warmup: { minutes: string; exercises: string[] };
  constraints: string[];
};

export type SetLog = {
  id: string;
  exerciseKey: string;
  exerciseName: string;
  logKind: LogKind;
  setIndex: number;
  weight: number | null;
  weightUnit: string | null;
  reps: number | null;
  distance: number | null;
  distanceUnit: string | null;
  durationSec: number | null;
};

export type StravaMatch = {
  activityId: number;
  name: string;
  distanceM: number;
  movingTimeSec: number;
  pace: string | null;
  averageHeartrate: number | null;
  startLocal: string;
};

export type ExerciseHint = {
  date: string;
  detail: string;
};

export type SessionSummary = {
  id: string;
  date: string;
  phase: string;
  kind: string;
  title: string;
  venue: string | null;
  summary: string | null;
  rpe: number | null;
  completedAt: string | null;
  edited: boolean;
  logCount: number;
};

export type SessionView = SessionPlan & {
  source: string;
  edited: boolean;
  rpe: number | null;
  athleteNote: string | null;
  warmupDone: boolean;
  completedAt: string | null;
  logs: SetLog[];
  hints: Record<string, ExerciseHint>;
  strava: StravaMatch | null;
};
