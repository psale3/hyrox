"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { addDays, formatLong, formatMonth, formatWeekday, mondayOf } from "../lib/dates";
import type { Program, SessionKind, SessionSummary } from "../lib/types";
import { api, friendlyError } from "./api";

type Day = { date: string; sessions: SessionSummary[] };
type Week = { weekOf: string; phase: string; label: string; note: string | null; days: Day[] };
type PlanResponse = { program: Program; weeks: Week[] };

const ADD_KINDS: SessionKind[] = ["strength", "run", "stations", "long-run", "benchmark", "optional"];

export function PlanScreen() {
  const router = useRouter();
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"week" | "month">("week");
  const [index, setIndex] = useState(0);
  const [month, setMonth] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<PlanResponse>("/api/plan")
      .then((data) => {
        setPlan(data);
        const today = localDate();
        const found = data.weeks.findIndex((week) => week.weekOf === mondayOf(today));
        setIndex(found >= 0 ? found : 0);
        setMonth(today.slice(0, 7));
        setPicked(today);
      })
      .catch((caught) => setError(friendlyError(caught)));
  }, []);

  const week = plan?.weeks[index];
  const monthDays = useMemo(() => (plan && month ? buildMonth(plan, month) : []), [plan, month]);

  if (!plan || !week) return error ? <p className="error">{error}</p> : <p className="muted">Loading the plan…</p>;

  async function add(date: string, kind: SessionKind) {
    setBusy(true);
    setError(null);
    try {
      const created = await api<{ id: string }>("/api/sessions", {
        method: "POST",
        body: JSON.stringify({ date, kind }),
      });
      router.push(`/session/${created.id}`);
    } catch (caught) {
      setError(friendlyError(caught));
      setBusy(false);
    }
  }

  async function reload() {
    if (!window.confirm("Reload the YAML plan? Finished sessions and ones you edited stay as they are.")) return;
    setBusy(true);
    try {
      await api("/api/plan/reload", { method: "POST", body: "{}" });
      const data = await api<PlanResponse>("/api/plan");
      setPlan(data);
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="kicker">Plan</p>
      <h1>{plan.program.race.name}</h1>
      <p className="muted">
        {plan.program.race.division} · {formatLong(plan.program.race.date)} · finish guess {plan.program.race.estimatedFinish}
      </p>
      <div className="switch">
        <button type="button" className={mode === "week" ? "on" : undefined} onClick={() => setMode("week")}>
          Week
        </button>
        <button type="button" className={mode === "month" ? "on" : undefined} onClick={() => setMode("month")}>
          Calendar
        </button>
      </div>

      {mode === "week" && week ? (
        <>
          <div className="spread">
            <button className="btn-ghost" type="button" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              Previous
            </button>
            <button className="btn-ghost" type="button" disabled={index === plan.weeks.length - 1} onClick={() => setIndex(index + 1)}>
              Next
            </button>
          </div>
          <p className={`kicker phase-${week.phase}`}>{week.label}</p>
          <h2>{formatLong(week.weekOf)}</h2>
          {week.note ? <p>{week.note}</p> : null}
          <div className="days">
            {week.days.map((day) => (
              <DayRow key={day.date} day={day} />
            ))}
          </div>
          <AddRow days={week.days} busy={busy} onAdd={add} />
        </>
      ) : null}

      {mode === "month" && month ? (
        <>
          <div className="spread">
            <button className="btn-ghost" type="button" onClick={() => setMonth(shiftMonth(month, -1))}>
              Previous
            </button>
            <strong>{formatMonth(`${month}-01`)}</strong>
            <button className="btn-ghost" type="button" onClick={() => setMonth(shiftMonth(month, 1))}>
              Next
            </button>
          </div>
          <div className="month">
            {["M", "T", "W", "T", "F", "S", "S"].map((label, dayIndex) => (
              <div key={`${label}-${dayIndex}`} className="head">
                {label}
              </div>
            ))}
            {monthDays.map((cell) =>
              cell.date ? (
                <button
                  key={cell.date}
                  type="button"
                  className={`${cell.session ? "has" : ""} ${cell.session?.completedAt ? "done" : ""} ${picked === cell.date ? "selected" : ""}`}
                  onClick={() => setPicked(cell.date)}
                >
                  {Number(cell.date.slice(8))}
                </button>
              ) : (
                <div key={cell.key} />
              ),
            )}
          </div>
          {picked ? <PickedDay plan={plan} date={picked} busy={busy} onAdd={add} /> : null}
        </>
      ) : null}

      <button className="btn-secondary" type="button" disabled={busy} onClick={() => void reload()}>
        Reload plan files
      </button>
      {error ? <p className="error">{error}</p> : null}
      <section className="card">
        <h2>Phases</h2>
        {plan.program.phases.map((phase) => (
          <p key={phase.id}>
            <strong className={`phase-${phase.id}`}>{phase.name}</strong> · {formatLong(phase.start)} – {formatLong(phase.end)}
            <br />
            <span className="small muted">{phase.focus}</span>
          </p>
        ))}
      </section>
    </>
  );
}

function DayRow({ day }: { day: Day }) {
  if (day.sessions.length === 0) {
    return (
      <div className="day off">
        <span className="num">{formatWeekday(day.date)}</span>
        <span>Rest</span>
        <span className="dot" />
      </div>
    );
  }
  return (
    <>
      {day.sessions.map((session) => (
        <Link key={session.id} className="day" href={`/session/${session.id}`}>
          <span className="num">{formatWeekday(day.date)}</span>
          <span>
            <strong>{session.title}</strong>
            <span className="small muted">{session.summary}</span>
          </span>
          <span className="row">
            {session.completedAt ? <span className="small">Done</span> : null}
            <span className={session.completedAt ? "dot done" : "dot planned"} />
          </span>
        </Link>
      ))}
    </>
  );
}

function AddRow({ days, busy, onAdd }: { days: Day[]; busy: boolean; onAdd: (date: string, kind: SessionKind) => void }) {
  const [date, setDate] = useState(days.find((day) => day.sessions.length === 0)?.date ?? days[0]?.date ?? "");
  const [kind, setKind] = useState<SessionKind>("run");
  return (
    <div className="card stack">
      <h2>Add a session</h2>
      <label>
        Day
        <select value={date} onChange={(event) => setDate(event.target.value)}>
          {days.map((day) => (
            <option key={day.date} value={day.date}>
              {formatLong(day.date)}
              {day.sessions.length ? " (has a session)" : ""}
            </option>
          ))}
        </select>
      </label>
      <div className="fields">
        {ADD_KINDS.map((item) => (
          <button key={item} className={item === kind ? "btn" : "btn-secondary"} type="button" onClick={() => setKind(item)}>
            {item}
          </button>
        ))}
      </div>
      <button className="btn" type="button" disabled={busy || !date} onClick={() => onAdd(date, kind)}>
        {busy ? "Adding…" : "Add"}
      </button>
    </div>
  );
}

function PickedDay({
  plan,
  date,
  busy,
  onAdd,
}: {
  plan: PlanResponse;
  date: string;
  busy: boolean;
  onAdd: (date: string, kind: SessionKind) => void;
}) {
  const session = plan.weeks.flatMap((week) => week.days).find((day) => day.date === date)?.sessions[0];
  if (!session) {
    return (
      <div className="card">
        <h2>{formatLong(date)}</h2>
        <p>Rest day.</p>
        <button className="btn" type="button" disabled={busy} onClick={() => onAdd(date, "run")}>
          Add an easy run
        </button>
      </div>
    );
  }
  return (
    <Link className="card" href={`/session/${session.id}`} style={{ display: "block", textDecoration: "none", color: "inherit" }}>
      <p className="kicker">{formatLong(date)}</p>
      <h2>{session.title}</h2>
      <p className="muted">{session.summary}</p>
    </Link>
  );
}

function buildMonth(plan: PlanResponse, month: string) {
  const first = `${month}-01`;
  const [year, monthNumber] = month.split("-").map(Number);
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const byDate = new Map(plan.weeks.flatMap((week) => week.days.map((day) => [day.date, day.sessions[0] ?? null])));
  const lead = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
  const cells: { key: string; date: string | null; session: SessionSummary | null }[] = [];
  for (let i = 0; i < lead; i += 1) cells.push({ key: `pad-${i}`, date: null, session: null });
  for (let day = 1; day <= count; day += 1) {
    const date = addDays(first, day - 1);
    cells.push({ key: date, date, session: byDate.get(date) ?? null });
  }
  return cells;
}

function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function localDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
