"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, friendlyError } from "./api";
import { SESSION_KINDS, type Block, type Exercise, type SessionKind, type SessionView } from "../lib/types";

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
  const [blocks, setBlocks] = useState<Block[]>(cloneBlocks(session.blocks));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const totalExercises = blocks.reduce((sum, block) => sum + block.exercises.length, 0);

  function begin() {
    setTitle(session.title);
    setVenue(session.venue ?? "");
    setKind(session.kind);
    setCoachNote(session.coachNote ?? "");
    setBlocks(cloneBlocks(session.blocks));
    setError(null);
    setOpen(true);
  }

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
          blocks,
        }),
      });
      onChange(updated);
      setBlocks(cloneBlocks(updated.blocks));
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

  function updateExercise(blockIndex: number, exerciseIndex: number, patch: Partial<Exercise>) {
    setBlocks((current) =>
      current.map((block, index) =>
        index === blockIndex
          ? {
              ...block,
              exercises: block.exercises.map((exercise, item) =>
                item === exerciseIndex ? { ...exercise, ...patch } : exercise,
              ),
            }
          : block,
      ),
    );
  }

  function removeExercise(blockIndex: number, exerciseIndex: number) {
    if (totalExercises <= 1) return;
    setBlocks((current) =>
      current
        .map((block, index) =>
          index === blockIndex
            ? { ...block, exercises: block.exercises.filter((_, item) => item !== exerciseIndex) }
            : block,
        )
        .filter((block) => block.exercises.length > 0),
    );
  }

  if (!open) {
    return (
      <button className="btn-ghost" type="button" onClick={begin}>
        Edit this session
      </button>
    );
  }

  return (
    <section className="card stack" id="edit">
      <h2>Edit session</h2>
      <p className="small muted">
        Saving here marks the session as edited, so a plan-file reload will not overwrite it. Each block stays
        intact. To change every week, edit the YAML instead.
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
      {blocks.map((block, blockIndex) => (
        <fieldset key={blockIndex} className="stack" style={{ border: "1px solid var(--line)", borderRadius: "0.8rem" }}>
          <legend>Block {blockIndex + 1}</legend>
          <label>
            Block name
            <input
              value={block.name}
              onChange={(event) =>
                setBlocks((current) =>
                  current.map((item, index) => (index === blockIndex ? { ...item, name: event.target.value } : item)),
                )
              }
            />
          </label>
          {block.exercises.map((exercise, exerciseIndex) => (
            <fieldset
              key={`${blockIndex}-${exerciseIndex}`}
              className="stack"
              style={{ border: "1px solid var(--line)", borderRadius: "0.8rem" }}
            >
              <legend>{exercise.name || "Exercise"}</legend>
              <label>
                Name
                <input
                  value={exercise.name}
                  onChange={(event) => updateExercise(blockIndex, exerciseIndex, { name: event.target.value })}
                />
              </label>
              <div className="fields">
                <label>
                  Sets
                  <input
                    inputMode="numeric"
                    value={exercise.sets}
                    onChange={(event) => {
                      if (/^\d+$/.test(event.target.value)) {
                        const sets = Number(event.target.value);
                        if (sets >= 1 && sets <= 30) updateExercise(blockIndex, exerciseIndex, { sets });
                      }
                    }}
                  />
                </label>
                <label>
                  Reps
                  <input
                    value={exercise.reps ?? ""}
                    onChange={(event) => updateExercise(blockIndex, exerciseIndex, { reps: event.target.value })}
                  />
                </label>
                <label>
                  Load
                  <input
                    value={exercise.load ?? ""}
                    onChange={(event) => updateExercise(blockIndex, exerciseIndex, { load: event.target.value })}
                  />
                </label>
                <label>
                  Distance
                  <input
                    value={exercise.distance ?? ""}
                    onChange={(event) => updateExercise(blockIndex, exerciseIndex, { distance: event.target.value })}
                  />
                </label>
                <label>
                  Rest seconds
                  <input
                    inputMode="numeric"
                    value={exercise.restSec ?? ""}
                    onChange={(event) => {
                      const text = event.target.value;
                      if (text.trim() === "") {
                        updateExercise(blockIndex, exerciseIndex, { restSec: undefined });
                        return;
                      }
                      if (/^\d+$/.test(text)) updateExercise(blockIndex, exerciseIndex, { restSec: Number(text) });
                    }}
                  />
                </label>
                <label>
                  Log as
                  <select
                    value={exercise.log}
                    onChange={(event) =>
                      updateExercise(blockIndex, exerciseIndex, {
                        log: event.target.value === "segment" ? "segment" : "strength",
                      })
                    }
                  >
                    <option value="strength">Weight and reps</option>
                    <option value="segment">Time and distance</option>
                  </select>
                </label>
              </div>
              <label>
                Pace
                <input
                  value={exercise.pace ?? ""}
                  onChange={(event) => updateExercise(blockIndex, exerciseIndex, { pace: event.target.value })}
                />
              </label>
              <label>
                Cue
                <input
                  value={exercise.cue ?? ""}
                  onChange={(event) => updateExercise(blockIndex, exerciseIndex, { cue: event.target.value })}
                />
              </label>
              <button
                className="btn-ghost"
                type="button"
                disabled={totalExercises <= 1}
                onClick={() => removeExercise(blockIndex, exerciseIndex)}
              >
                Remove exercise
              </button>
            </fieldset>
          ))}
          <button
            className="btn-secondary"
            type="button"
            onClick={() =>
              setBlocks((current) =>
                current.map((item, index) =>
                  index === blockIndex
                    ? {
                        ...item,
                        exercises: [
                          ...item.exercises,
                          { key: "", name: "New exercise", log: "strength", sets: 3, reps: "8", restSec: 60 },
                        ],
                      }
                    : item,
                ),
              )
            }
          >
            Add exercise
          </button>
        </fieldset>
      ))}
      <button
        className="btn-secondary"
        type="button"
        onClick={() =>
          setBlocks((current) => [
            ...current,
            {
              name: "Work",
              exercises: [{ key: "", name: "New exercise", log: "strength", sets: 3, reps: "8", restSec: 60 }],
            },
          ])
        }
      >
        Add block
      </button>
      {error ? <p className="error">{error}</p> : null}
      <button className="btn" type="button" disabled={busy} onClick={() => void save()}>
        {busy ? "Saving…" : "Save changes"}
      </button>
      <button className="btn-ghost" type="button" disabled={busy} onClick={() => setOpen(false)}>
        Close
      </button>
      <button className="btn-ghost" type="button" disabled={busy} onClick={() => void remove()}>
        Delete session
      </button>
    </section>
  );
}

function cloneBlocks(blocks: Block[]): Block[] {
  return blocks.map((block) => ({
    name: block.name,
    exercises: block.exercises.map((exercise) => ({ ...exercise })),
  }));
}
