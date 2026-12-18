"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatLong, localIsoDate } from "../lib/dates";
import type { SessionSummary, SessionView } from "../lib/types";
import { api, friendlyError } from "./api";
import { LoadError } from "./LoadError";
import { SessionLogger } from "./SessionLogger";

type TodayResponse = {
  date: string;
  phase: { id: string; name: string } | null;
  daysUntilRace: number;
  weekLabel: string | null;
  weekNote: string | null;
  warmup: { minutes: string; exercises: string[] };
  session: SessionView | null;
  alsoToday: SessionSummary[];
  nextSession: SessionSummary | null;
};

export function TodayScreen() {
  const [attempt, setAttempt] = useState(0);
  const [date, setDate] = useState<string | null>(null);
  const [data, setData] = useState<TodayResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const today = localIsoDate(new Date());
    let cancel = false;
    setDate(today);
    setError(null);
    api<TodayResponse>(`/api/today?date=${today}`)
      .then((next) => {
        if (!cancel) setData(next);
      })
      .catch((caught) => {
        if (!cancel) setError(friendlyError(caught));
      });
    return () => {
      cancel = true;
    };
  }, [attempt]);

  if (error) return <LoadError message={error} onRetry={() => setAttempt((value) => value + 1)} />;
  if (!data || !date) return <p className="muted">Loading today…</p>;

  const alsoToday = data.alsoToday ?? [];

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
      {alsoToday.length > 0 ? (
        <section className="card">
          <h2>Also today</h2>
          {alsoToday.map((item) => (
            <p key={item.id}>
              <Link className="tap-link" href={`/session/${item.id}`}>
                {item.title}
              </Link>
              {item.completedAt ? <span className="muted"> · done</span> : null}
            </p>
          ))}
        </section>
      ) : null}
      {data.session ? (
        <SessionLogger
          key={data.session.id}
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
