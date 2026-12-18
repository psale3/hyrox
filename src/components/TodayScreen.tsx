"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatLong } from "../lib/dates";
import type { SessionSummary, SessionView } from "../lib/types";
import { api, friendlyError } from "./api";
import { SessionLogger } from "./SessionLogger";

type TodayResponse = {
  date: string;
  phase: { id: string; name: string } | null;
  daysUntilRace: number;
  weekLabel: string | null;
  weekNote: string | null;
  warmup: { minutes: string; exercises: string[] };
  session: SessionView | null;
  nextSession: SessionSummary | null;
};

export function TodayScreen() {
  const [date, setDate] = useState<string | null>(null);
  const [data, setData] = useState<TodayResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const today = localDate();
    setDate(today);
    api<TodayResponse>(`/api/today?date=${today}`)
      .then(setData)
      .catch((caught) => setError(friendlyError(caught)));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!data || !date) return <p className="muted">Loading today…</p>;

  return (
    <>
      <p className="kicker">
        {data.weekLabel ? `${data.weekLabel} · ` : ""}
        {data.phase ? <span className={`phase-${data.phase.id}`}>{data.phase.name}</span> : "Hyrox"}
        {" · "}
        {countdown(data.daysUntilRace)}
      </p>
      <p className="muted">{formatLong(data.date)}</p>
      {data.weekNote ? <p className="banner">{data.weekNote}</p> : null}
      {data.session ? (
        <SessionLogger
          session={data.session}
          warmup={data.warmup.exercises}
          onChange={(session) => setData({ ...data, session })}
        />
      ) : (
        <RestDay next={data.nextSession} />
      )}
    </>
  );
}

function RestDay({ next }: { next: SessionSummary | null }) {
  return (
    <section className="card">
      <h1>Rest</h1>
      <p>Nothing is scheduled. The shoulder and the knees can have the day.</p>
      {next ? (
        <p>
          Next up is {formatLong(next.date)} · {next.title}.{" "}
          <Link href={`/session/${next.id}`}>Open it</Link>
        </p>
      ) : null}
    </section>
  );
}

function countdown(days: number): string {
  if (days > 1) return `${days} days to race day`;
  if (days === 1) return "Race day is tomorrow";
  if (days === 0) return "Race day";
  return "Race day has passed";
}

function localDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}
