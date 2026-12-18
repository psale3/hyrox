"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatLong, localIsoDate } from "../lib/dates";
import { formatMiles } from "../lib/format";
import { api, friendlyError } from "./api";
import { LineChart } from "./Charts";
import { LoadError } from "./LoadError";

type Effort = {
  date: string;
  sessionId: string;
  durationSec: number | null;
  detail: string;
  raceDistance: boolean;
};
type Progress = {
  today: string;
  raceDate: string;
  daysUntilRace: number;
  estimatedFinish: string;
  division: string;
  athlete: string;
  phase: { id: string; name: string; focus: string } | null;
  paces: { id: string; name: string; range: string; detail: string }[];
  stations: { key: string; name: string; race: string; load: string; efforts: Effort[] }[];
  benchmarks: { date: string; sessionId: string | null; title: string | null; completed: boolean; efforts: { name: string; detail: string }[] }[];
  weeks: {
    weekOf: string;
    phase: string;
    planned: number;
    completed: number;
    strengthSets: number;
    runMiles: number;
    days: { date: string; planned: boolean; completed: boolean }[];
  }[];
  exercises: { key: string; name: string; logKind: string; points: { date: string; value: number; detail: string }[] }[];
  strava: {
    secretConfigured: boolean;
    connected: boolean;
    athleteName: string | null;
    lastSyncAt: string | null;
    recent: {
      id: number;
      name: string;
      localDate: string;
      distanceM: number;
      movingTimeSec: number;
      pace: string | null;
      averageHeartrate: number | null;
      sessionId: string | null;
    }[];
  };
};

export function ProgressScreen() {
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function refresh() {
    const today = localIsoDate(new Date());
    setData(await api<Progress>(`/api/progress?today=${today}`));
  }

  useEffect(() => {
    const flag = new URLSearchParams(window.location.search).get("strava");
    if (flag === "connected") setNotice("Strava connected.");
    if (flag === "denied") setNotice("Strava connection was cancelled.");
    if (flag === "error") setNotice("Strava didn't connect. Check the secret and try again.");
    if (flag === "unavailable") setNotice("The training log can't reach its database.");
    let cancel = false;
    const today = localIsoDate(new Date());
    api<Progress>(`/api/progress?today=${today}`)
      .then(async (report) => {
        if (cancel) return;
        setData(report);
        setError(null);
        if (!report.strava.connected) return;
        const stale = !report.strava.lastSyncAt || Date.now() - Date.parse(report.strava.lastSyncAt) > 15 * 60_000;
        if (!stale) return;
        try {
          await api("/api/strava/sync", { method: "POST", body: "{}" });
          if (cancel) return;
          setData(await api<Progress>(`/api/progress?today=${today}`));
        } catch (caught) {
          if (!cancel) setNotice(friendlyError(caught));
        }
      })
      .catch((caught) => {
        if (!cancel) setError(friendlyError(caught));
      });
    return () => {
      cancel = true;
    };
  }, [attempt]);

  if (error) return <LoadError message={error} onRetry={() => setAttempt((value) => value + 1)} />;
  if (!data) return <p className="muted">Loading progress…</p>;
  const current = data.weeks.find((week) => data.today >= week.weekOf && data.today < addWeek(week.weekOf));

  return (
    <>
      <p className="kicker">{data.athlete}</p>
      <h1 className="num">{data.daysUntilRace > 0 ? data.daysUntilRace : data.daysUntilRace === 0 ? "0" : "—"}</h1>
      <p>{data.daysUntilRace > 0 ? "days to race day" : data.daysUntilRace === 0 ? "Race day" : "Race day has passed"}</p>
      <p className="muted">
        {data.division} · {formatLong(data.raceDate)} · {data.estimatedFinish}
        {data.phase ? ` · ${data.phase.name}` : ""}
      </p>
      {notice ? <p className="banner">{notice}</p> : null}

      <section className="card">
        <h2>This week</h2>
        {current ? (
          <>
            <div className="weekdots" aria-label="Monday to Sunday">
              {current.days.map((day) => (
                <i key={day.date} className={day.completed ? "on" : day.planned ? "due" : undefined} title={day.date} />
              ))}
            </div>
            <p>
              {current.completed} of {current.planned} sessions done · {current.runMiles} run mi · {current.strengthSets} strength sets
            </p>
          </>
        ) : (
          <p className="muted">No plan week covers today.</p>
        )}
      </section>

      <section className="card">
        <h2>Weekly volume</h2>
        <div className="bars">
          {data.weeks.map((week) => (
            <div key={week.weekOf}>
              <div className="spread small">
                <span className={`phase-${week.phase}`}>{formatLong(week.weekOf)}</span>
                <span className="num">
                  {week.completed}/{week.planned} · {week.runMiles} mi
                </span>
              </div>
              <div className="bar-line">
                <span style={{ width: `${week.planned ? (week.completed / week.planned) * 100 : 0}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Paces</h2>
        {data.paces.map((pace) => (
          <p key={pace.id}>
            <strong>{pace.name}</strong> <span className="num">{pace.range}</span>
            <br />
            <span className="small muted">{pace.detail}</span>
          </p>
        ))}
      </section>

      <section className="card">
        <h2>Stations</h2>
        {data.stations.map((station) => {
          const raced = station.efforts.filter((effort) => effort.raceDistance && effort.durationSec != null);
          return (
            <div key={station.key} style={{ marginBottom: "1rem" }}>
              <div className="spread">
                <strong>{station.name}</strong>
                <span className="small muted">
                  {station.race}
                  {station.load ? ` · ${station.load}` : ""}
                </span>
              </div>
              <LineChart points={raced.map((effort) => ({ label: effort.date, value: effort.durationSec ?? 0 }))} />
              {station.efforts.length === 0 ? (
                <p className="small muted">No time logged yet.</p>
              ) : (
                station.efforts.slice(-4).map((effort, index) => (
                  <p key={`${effort.sessionId}-${index}-${effort.detail}`} className="small">
                    <Link href={`/session/${effort.sessionId}`}>{formatLong(effort.date)}</Link> · {effort.detail}
                    {effort.raceDistance ? " · race distance" : ""}
                  </p>
                ))
              )}
            </div>
          );
        })}
      </section>

      <section className="card">
        <h2>Benchmarks</h2>
        {data.benchmarks.map((benchmark) => (
          <div key={benchmark.date}>
            <p>
              <strong>{formatLong(benchmark.date)}</strong> · {benchmark.completed ? "logged" : "not yet"}
            </p>
            {benchmark.sessionId ? (
              <p>
                <Link className="tap-link" href={`/session/${benchmark.sessionId}`}>{benchmark.title}</Link>
              </p>
            ) : null}
            {benchmark.efforts.slice(0, 6).map((effort) => (
              <p key={`${benchmark.date}-${effort.name}-${effort.detail}`} className="small muted">
                {effort.name}: {effort.detail}
              </p>
            ))}
          </div>
        ))}
      </section>

      <section className="card">
        <h2>Exercise history</h2>
        {data.exercises.length === 0 ? <p className="muted">Log a set from Today and it will show up here.</p> : null}
        {data.exercises.map((exercise) => (
          <div key={exercise.key}>
            <div className="spread">
              <strong>{exercise.name}</strong>
              <span className="small muted">{exercise.points.at(-1)?.detail}</span>
            </div>
            <LineChart
              points={exercise.points.map((point) => ({
                label: point.date,
                value: point.value,
              }))}
            />
            <p className="small muted">
              {exercise.points
                .slice(-3)
                .map((point) => `${point.date.slice(5)} ${point.detail}`)
                .join(" · ")}
            </p>
          </div>
        ))}
      </section>

      <StravaCard strava={data.strava} onRefresh={refresh} onError={setNotice} />
      <p className="small muted">Station charts use race-distance efforts. A lower time is faster.</p>
    </>
  );
}

function StravaCard({
  strava,
  onRefresh,
  onError,
}: {
  strava: Progress["strava"];
  onRefresh: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  async function run(path: string) {
    setBusy(true);
    try {
      await api(path, { method: "POST", body: "{}" });
      await onRefresh();
    } catch (caught) {
      onError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card">
      <h2>Strava</h2>
      {!strava.secretConfigured ? (
        <p>
          Not connected. Add the app secret <strong>STRAVA_CLIENT_SECRET</strong> (client id 305993 is already set). Runs you log by hand still count.
        </p>
      ) : null}
      {strava.secretConfigured && !strava.connected ? (
        <a className="btn" href="/api/strava/connect">
          Connect Strava
        </a>
      ) : null}
      {strava.connected ? (
        <>
          <p>
            Connected{strava.athleteName ? ` as ${strava.athleteName}` : ""}.
            {strava.lastSyncAt ? ` Last sync ${new Date(strava.lastSyncAt).toLocaleString()}.` : ""}
          </p>
          {strava.recent.map((activity) => (
            <p key={activity.id} className="small">
              {formatLong(activity.localDate)} · {activity.name} · {formatMiles(activity.distanceM)} · {activity.pace ?? "—"}
              {activity.averageHeartrate ? ` · ${activity.averageHeartrate} bpm` : ""}
              {activity.sessionId ? " · matched" : ""}
            </p>
          ))}
          <button className="btn" type="button" disabled={busy} onClick={() => void run("/api/strava/sync")}>
            {busy ? "Syncing…" : "Sync runs"}
          </button>
          <button className="btn-ghost" type="button" disabled={busy} onClick={() => void run("/api/strava/disconnect")}>
            Disconnect
          </button>
        </>
      ) : null}
    </section>
  );
}

function addWeek(weekOf: string): string {
  const [year, month, day] = weekOf.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + 7));
  return date.toISOString().slice(0, 10);
}

