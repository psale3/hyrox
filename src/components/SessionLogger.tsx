"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api, friendlyError } from "./api";
import { formatDuration, parseDistance, readSetDraft } from "../lib/format";
import type { Exercise, SessionView, SetLog } from "../lib/types";

type Draft = { weight: string; reps: string; distance: string; duration: string };

export function SessionLogger({
  session,
  warmup,
  onChange,
}: {
  session: SessionView;
  warmup: string[];
  onChange: (session: SessionView) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [restUntil, setRestUntil] = useState<number | null>(null);
  const [restTotal, setRestTotal] = useState(0);
  const [finishOpen, setFinishOpen] = useState(false);
  const [rpe, setRpe] = useState<number | null>(session.rpe);
  const [note, setNote] = useState(session.athleteNote ?? "");

  const exercises = session.blocks.flatMap((block) =>
    block.exercises.map((exercise) => ({ block: block.name, exercise })),
  );

  async function save(path: string, body: unknown, key: string) {
    setBusy(key);
    setError(null);
    try {
      const updated = await api<SessionView>(path, { method: "POST", body: JSON.stringify(body) });
      onChange(updated);
      return updated;
    } catch (caught) {
      setError(friendlyError(caught));
      return null;
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={restUntil ? "with-rest" : undefined}>
      <p className="kicker">
        <span className={`phase-${session.phase}`}>{session.phase}</span>
        {session.venue ? ` · ${session.venue}` : ""}
      </p>
      <h1>{session.title}</h1>
      {session.summary ? <p className="muted">{session.summary}</p> : null}
      {session.coachNote ? <p>{session.coachNote}</p> : null}
      {session.strava ? (
        <div className="card">
          <p className="kicker">Strava</p>
          <p>
            <strong className="num">{session.strava.pace ?? "Run"}</strong>
            {" · "}
            {(session.strava.distanceM / 1609.344).toFixed(2)} mi
            {session.strava.averageHeartrate ? ` · ${session.strava.averageHeartrate} bpm` : ""}
          </p>
          <p className="small muted">{session.strava.name}</p>
        </div>
      ) : null}

      {session.includeWarmup ? (
        <Warmup
          exercises={warmup}
          done={session.warmupDone}
          disabled={busy === "warmup"}
          onDone={(done) => void save(`/api/sessions/${session.id}/warmup`, { done }, "warmup")}
        />
      ) : null}

      {exercises.map(({ block, exercise }) => (
        <ExerciseCard
          key={exercise.key}
          block={block}
          exercise={exercise}
          logs={session.logs.filter((log) => log.exerciseKey === exercise.key)}
          hint={session.hints[exercise.key]?.detail}
          busy={busy === exercise.key}
          onLog={async (setIndex, draft, restSec) => {
            const parsed = readSetDraft(draft);
            if (!parsed.ok) {
              setError(parsed.error);
              return false;
            }
            if (
              parsed.weight == null &&
              parsed.reps == null &&
              parsed.distance == null &&
              parsed.durationSec == null
            ) {
              setError("Enter at least one number.");
              return false;
            }
            const updated = await save(
              `/api/sessions/${session.id}/sets`,
              {
                exerciseKey: exercise.key,
                setIndex,
                weight: parsed.weight,
                weightUnit: "lb",
                reps: parsed.reps,
                distance: parsed.distance,
                distanceUnit: parsed.distance == null ? null : (parseDistance(exercise.distance)?.unit ?? null),
                durationSec: parsed.durationSec,
              },
              exercise.key,
            );
            if (updated && restSec) {
              setRestTotal(restSec);
              setRestUntil(Date.now() + restSec * 1000);
              if (navigator.vibrate) navigator.vibrate(30);
            }
            return Boolean(updated);
          }}
        />
      ))}

      {error ? <p className="error">{error}</p> : null}

      {session.completedAt ? (
        <div className="card">
          <p className="kicker">Finished</p>
          <p>
            RPE <strong className="num">{session.rpe}</strong>
          </p>
          {session.athleteNote ? <p>{session.athleteNote}</p> : null}
          <button className="btn-secondary" type="button" onClick={() => void save(`/api/sessions/${session.id}/reopen`, {}, "reopen")}>
            Undo finish
          </button>
        </div>
      ) : (
        <div className="card">
          {finishOpen ? (
            <FinishForm
              rpe={rpe}
              note={note}
              busy={busy === "finish"}
              onRpe={setRpe}
              onNote={setNote}
              onCancel={() => setFinishOpen(false)}
              onSave={() =>
                void save(`/api/sessions/${session.id}/complete`, { rpe, note }, "finish").then((updated) => {
                  if (updated) setFinishOpen(false);
                })
              }
            />
          ) : (
            <button className="btn" type="button" onClick={() => setFinishOpen(true)}>
              Finish session
            </button>
          )}
        </div>
      )}

      {restUntil ? (
        <RestTimer
          until={restUntil}
          total={restTotal}
          onSkip={() => setRestUntil(null)}
          onAdd={() => setRestUntil((value) => (value ?? Date.now()) + 30_000)}
          onDone={() => setRestUntil(null)}
        />
      ) : null}
    </div>
  );
}

function Warmup({
  exercises,
  done,
  disabled,
  onDone,
}: {
  exercises: string[];
  done: boolean;
  disabled: boolean;
  onDone: (done: boolean) => void;
}) {
  const [checks, setChecks] = useState<boolean[]>(() => exercises.map(() => done));
  const lineup = exercises.join("\n");
  useEffect(() => {
    setChecks((current) => {
      if (current.length === exercises.length) return current;
      return exercises.map((_, index) => (done ? true : Boolean(current[index])));
    });
  }, [lineup, done, exercises]);
  return (
    <section className="card">
      <div className="spread">
        <h2>Warmup · 10–12 min</h2>
      </div>
      <p className="small muted">Five physical-therapy exercises before the work.</p>
      {exercises.map((name, index) => (
        <button
          key={name}
          className={checks[index] ? "check on" : "check"}
          type="button"
          onClick={() => {
            const next = checks.slice();
            next[index] = !next[index];
            setChecks(next);
            if (next.length > 0 && next.every(Boolean)) onDone(true);
            else if (done) onDone(false);
          }}
        >
          <i>{checks[index] ? "✓" : ""}</i>
          {name}
        </button>
      ))}
      <button
        className="btn-secondary"
        type="button"
        disabled={disabled}
        onClick={() => {
          const next = !done;
          setChecks(exercises.map(() => next));
          onDone(next);
        }}
      >
        {done ? "Warmup not done" : "Mark warmup done"}
      </button>
    </section>
  );
}

function ExerciseCard({
  block,
  exercise,
  logs,
  hint,
  busy,
  onLog,
}: {
  block: string;
  exercise: Exercise;
  logs: SetLog[];
  hint?: string;
  busy: boolean;
  onLog: (setIndex: number, draft: Draft, restSec?: number) => Promise<boolean>;
}) {
  const logged = useMemo(() => new Map(logs.map((log) => [log.setIndex, log])), [logs]);
  const nextSet = Array.from({ length: exercise.sets }, (_, index) => index + 1).find((set) => !logged.has(set));
  const [editing, setEditing] = useState<number | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const active = editing ?? nextSet ?? null;
  const target = parseDistance(exercise.distance);
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(exercise, target?.value));
  const saved = active == null ? undefined : logged.get(active);
  const savedStamp = saved
    ? `${saved.weight ?? ""}|${saved.reps ?? ""}|${saved.distance ?? ""}|${saved.durationSec ?? ""}`
    : "";
  const template = `${exercise.key}|${exercise.distance ?? ""}|${target?.value ?? ""}`;
  const loggedRef = useRef(logged);
  loggedRef.current = logged;
  const exerciseRef = useRef(exercise);
  exerciseRef.current = exercise;

  useEffect(() => {
    if (active == null) return;
    const row = loggedRef.current.get(active);
    const planned = parseDistance(exerciseRef.current.distance);
    setDraft(
      row
        ? {
            weight: row.weight == null ? "" : String(row.weight),
            reps: row.reps == null ? "" : String(row.reps),
            distance: row.distance == null ? "" : String(row.distance),
            duration: row.durationSec == null ? "" : formatDuration(row.durationSec),
          }
        : emptyDraft(exerciseRef.current, planned?.value),
    );
  }, [active, savedStamp, template]);

  return (
    <section className="card">
      <p className="kicker">{block}</p>
      <div className="spread">
        <h2>{exercise.name}</h2>
        <span className="muted num">{logged.size}/{exercise.sets}</span>
      </div>
      <p className="small muted">
        {[
          exercise.sets > 1 ? `${exercise.sets} sets` : null,
          exercise.reps ? `${exercise.reps} reps` : null,
          exercise.distance,
          exercise.load,
          exercise.pace,
          exercise.restSec ? `rest ${exercise.restSec}s` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {exercise.cue ? <p>{exercise.cue}</p> : null}
      {hint ? <p className="small">Last time: {hint}</p> : null}
      {logs.map((log) => (
        <button key={log.id} className="logged" type="button" onClick={() => setEditing(log.setIndex)}>
          <span>Set {log.setIndex}</span>
          <span className="num">{describe(log)}</span>
        </button>
      ))}
      {active ? (
        <LogForm
          exercise={exercise}
          setIndex={active}
          draft={draft}
          busy={busy}
          editing={logged.has(active)}
          onChange={setDraft}
          saved={justSaved}
          onSubmit={() => {
            const rest = !logged.has(active) && active < exercise.sets ? exercise.restSec : undefined;
            void onLog(active, draft, rest).then((ok) => {
              if (!ok) return;
              setEditing(null);
              setJustSaved(true);
              window.setTimeout(() => setJustSaved(false), 1200);
            });
          }}
        />
      ) : (
        <p className="small muted">All sets logged.</p>
      )}
    </section>
  );
}

function LogForm({
  exercise,
  setIndex,
  draft,
  busy,
  editing,
  saved,
  onChange,
  onSubmit,
}: {
  exercise: Exercise;
  setIndex: number;
  draft: Draft;
  busy: boolean;
  editing: boolean;
  saved: boolean;
  onChange: (draft: Draft) => void;
  onSubmit: () => void;
}) {
  const distance = parseDistance(exercise.distance);
  const showStrength = exercise.log === "strength";
  const showReps = showStrength || Boolean(exercise.reps);
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <p className="kicker">Set {setIndex}</p>
      {exercise.log === "segment" ? <Stopwatch onCapture={(duration) => onChange({ ...draft, duration })} /> : null}
      <div className="fields">
        {showStrength ? (
          <label>
            Weight lb
            <input
              inputMode="decimal"
              value={draft.weight}
              onChange={(event) => onChange({ ...draft, weight: event.target.value })}
            />
          </label>
        ) : null}
        {showReps ? (
          <label>
            Reps
            <input
              inputMode="decimal"
              value={draft.reps}
              onChange={(event) => onChange({ ...draft, reps: event.target.value })}
            />
          </label>
        ) : null}
        {exercise.log === "segment" ? (
          <label>
            Time m:ss
            <input
              inputMode="numeric"
              value={draft.duration}
              placeholder="1:30"
              onChange={(event) => onChange({ ...draft, duration: event.target.value })}
            />
          </label>
        ) : null}
        {distance ? (
          <label>
            Distance {distance.unit}
            <input
              inputMode="decimal"
              value={draft.distance}
              onChange={(event) => onChange({ ...draft, distance: event.target.value })}
            />
          </label>
        ) : null}
      </div>
      <button className="btn" type="submit" disabled={busy}>
        {busy ? "Saving…" : saved ? "Saved" : editing ? "Update set" : "Log set"}
      </button>
    </form>
  );
}

function Stopwatch({ onCapture }: { onCapture: (duration: string) => void }) {
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!running || started == null) return;
    const timer = window.setInterval(() => setElapsed(Date.now() - started), 200);
    return () => window.clearInterval(timer);
  }, [running, started]);
  const label = formatDuration(Math.floor(elapsed / 1000));
  return (
    <div className="spread">
      <strong className="num" style={{ fontSize: "2.4rem" }}>
        {label}
      </strong>
      <button
        className="btn-secondary"
        style={{ width: "8rem" }}
        type="button"
        onClick={() => {
          if (!running) {
            setStarted(Date.now() - elapsed);
            setRunning(true);
            return;
          }
          const elapsedNow = started == null ? elapsed : Date.now() - started;
          setElapsed(elapsedNow);
          setRunning(false);
          onCapture(formatDuration(Math.floor(elapsedNow / 1000)));
        }}
      >
        {running ? "Stop" : elapsed ? "Resume" : "Start"}
      </button>
    </div>
  );
}

function FinishForm({
  rpe,
  note,
  busy,
  onRpe,
  onNote,
  onSave,
  onCancel,
}: {
  rpe: number | null;
  note: string;
  busy: boolean;
  onRpe: (rpe: number) => void;
  onNote: (note: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="stack">
      <h2>How hard was it?</h2>
      <div className="rpe" role="group" aria-label="Effort from 1 to 10">
        {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
          <button key={value} type="button" className={rpe === value ? "on" : undefined} onClick={() => onRpe(value)}>
            {value}
          </button>
        ))}
      </div>
      <label>
        Note
        <textarea value={note} maxLength={2000} onChange={(event) => onNote(event.target.value)} placeholder="Shoulder, knee, anything to remember" />
      </label>
      <button className="btn" type="button" disabled={busy || rpe == null} onClick={onSave}>
        {busy ? "Saving…" : "Save and finish"}
      </button>
      <button className="btn-ghost" type="button" onClick={onCancel}>
        Not yet
      </button>
    </div>
  );
}

function RestTimer({
  until,
  total,
  onSkip,
  onAdd,
  onDone,
}: {
  until: number;
  total: number;
  onSkip: () => void;
  onAdd: () => void;
  onDone: () => void;
}) {
  const [now, setNow] = useState(Date.now());
  const finished = useRef(false);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    if (left > 0 || finished.current) return;
    finished.current = true;
    try {
      if (localStorage.getItem("hyrox-sound") !== "off") beep();
    } catch {
      // A blocked audio device or private-mode storage should not trap the timer.
    }
    try {
      if (navigator.vibrate) navigator.vibrate([180, 80, 180]);
    } catch {
      // Some browsers throw if vibration is unsupported.
    }
    onDone();
  }, [left, onDone]);
  return (
    <div className="rest" role="timer" aria-live="polite">
      <strong>{formatDuration(left)}</strong>
      <span>{total ? `${total}s rest` : "Rest"}</span>
      <span className="row">
        <button type="button" onClick={onAdd}>
          +30s
        </button>
        <button type="button" onClick={onSkip}>
          Skip
        </button>
      </span>
    </div>
  );
}

function emptyDraft(exercise: Exercise, distance: number | undefined): Draft {
  return {
    weight: "",
    reps: "",
    distance: distance == null ? "" : String(distance),
    duration: "",
  };
}

function describe(log: SetLog): string {
  const parts: string[] = [];
  if (log.durationSec != null) parts.push(formatDuration(log.durationSec));
  if (log.distance != null) parts.push(`${log.distance} ${log.distanceUnit ?? ""}`.trim());
  if (log.weight != null) parts.push(`${log.weight} ${log.weightUnit ?? "lb"}`);
  if (log.reps != null) parts.push(`${log.reps} reps`);
  return parts.join(" · ") || "Logged";
}

function beep() {
  try {
    const audio = new AudioContext();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = 880;
    gain.gain.value = 0.04;
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.16);
    oscillator.onended = () => void audio.close();
  } catch {
    // Autoplay rules can reject the beep. The timer still ends.
  }
}
