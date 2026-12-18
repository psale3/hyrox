"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, friendlyError } from "./api";
import { SESSION_KINDS, type Exercise, type SessionKind, type SessionView } from "../lib/types";

export function SessionEditor({
  session,
  onChange,
}: {
  session: SessionView;
  onChange: (session: SessionView) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(session.title);
  const [venue, setVenue] = useState(session.venue ?? "");
  const [kind, setKind] = useState<SessionKind>(session.kind);
  const [coachNote, setCoachNote] = useState(session.coachNote ?? "");
  const [exercises, setExercises] = useState<Exercise[]>(session.blocks.flatMap((block) => block.exercises));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const updated = await api<SessionView>(`/api/sessions/${session.id}`, {
        method: "PUT",
        body: JSON.stringify({
          title,
          venue,
          kind,
          summary: session.summary ?? "",
          coachNote,
          includeWarmup: session.includeWarmup,
          blocks: [{ name: "Work", exercises }],
        }),
      });
      onChange(updated);
      setOpen(false);
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const force = session.logs.length > 0;
    if (force && !window.confirm("This session has logs. Delete those too?")) return;
    setBusy(true);
    try {
      await api(`/api/sessions/${session.id}?force=${force ? "1" : "0"}`, { method: "DELETE" });
      router.push("/plan");
    } catch (caught) {
      setError(friendlyError(caught));
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button className="btn-ghost" type="button" onClick={() => setOpen(true)}>
        Edit this session
      </button>
    );
  }

  return (
    <section className="card stack" id="edit">
      <h2>Edit session</h2>
      <p className="small muted">
        Saving here marks the session as edited, so a plan-file reload will not overwrite it. To change every week, edit the YAML instead.
      </p>
      <label>
        Title
        <input value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <label>
        Where
        <input value={venue} onChange={(event) => setVenue(event.target.value)} />
      </label>
      <label>
        Kind
        <select value={kind} onChange={(event) => setKind(event.target.value as SessionKind)}>
          {SESSION_KINDS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
      <label>
        Coach note
        <textarea value={coachNote} onChange={(event) => setCoachNote(event.target.value)} />
      </label>
      {exercises.map((exercise, index) => (
        <fieldset key={`${exercise.key}-${index}`} className="stack" style={{ border: "1px solid var(--line)", borderRadius: "0.8rem" }}>
          <legend>{exercise.name || "Exercise"}</legend>
          <label>
            Name
            <input
              value={exercise.name}
              onChange={(event) => update(index, { name: event.target.value })}
            />
          </label>
          <div className="fields">
            <label>
              Sets
              <input
                inputMode="numeric"
                value={exercise.sets}
                onChange={(event) => update(index, { sets: Number(event.target.value) || 1 })}
              />
            </label>
            <label>
              Reps
              <input value={exercise.reps ?? ""} onChange={(event) => update(index, { reps: event.target.value })} />
            </label>
            <label>
              Load
              <input value={exercise.load ?? ""} onChange={(event) => update(index, { load: event.target.value })} />
            </label>
            <label>
              Distance
              <input value={exercise.distance ?? ""} onChange={(event) => update(index, { distance: event.target.value })} />
            </label>
            <label>
              Rest seconds
              <input
                inputMode="numeric"
                value={exercise.restSec ?? ""}
                onChange={(event) => update(index, { restSec: Number(event.target.value) || 0 })}
              />
            </label>
            <label>
              Log as
              <select
                value={exercise.log}
                onChange={(event) => update(index, { log: event.target.value === "segment" ? "segment" : "strength" })}
              >
                <option value="strength">Weight and reps</option>
                <option value="segment">Time and distance</option>
              </select>
            </label>
          </div>
          <label>
            Cue
            <input value={exercise.cue ?? ""} onChange={(event) => update(index, { cue: event.target.value })} />
          </label>
          <button className="btn-ghost" type="button" onClick={() => setExercises(exercises.filter((_, item) => item !== index))}>
            Remove exercise
          </button>
        </fieldset>
      ))}
      <button
        className="btn-secondary"
        type="button"
        onClick={() =>
          setExercises([
            ...exercises,
            { key: "", name: "New exercise", log: "strength", sets: 3, reps: "8", restSec: 60 },
          ])
        }
      >
        Add exercise
      </button>
      {error ? <p className="error">{error}</p> : null}
      <button className="btn" type="button" disabled={busy} onClick={() => void save()}>
        {busy ? "Saving…" : "Save changes"}
      </button>
      <button className="btn-ghost" type="button" disabled={busy} onClick={() => void remove()}>
        Delete session
      </button>
    </section>
  );

  function update(index: number, patch: Partial<Exercise>) {
    setExercises(exercises.map((exercise, item) => (item === index ? { ...exercise, ...patch } : exercise)));
  }
}
