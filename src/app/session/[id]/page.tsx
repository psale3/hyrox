"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, friendlyError } from "../../../components/api";
import { LoadError } from "../../../components/LoadError";
import { SessionEditor } from "../../../components/SessionEditor";
import { SessionLogger } from "../../../components/SessionLogger";
import type { Program, SessionView } from "../../../lib/types";

export default function SessionPage() {
  const params = useParams<{ id: string }>();
  const [attempt, setAttempt] = useState(0);
  const [session, setSession] = useState<SessionView | null>(null);
  const [warmup, setWarmup] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.id) return;
    let cancel = false;
    setSession(null);
    setError(null);
    api<SessionView>(`/api/sessions/${params.id}`)
      .then((next) => {
        if (!cancel) setSession(next);
      })
      .catch((caught) => {
        if (!cancel) setError(friendlyError(caught));
      });
    api<Program>("/api/program")
      .then((program) => {
        if (!cancel) setWarmup(program.warmup.exercises);
      })
      .catch(() => {
        if (!cancel) setWarmup([]);
      });
    return () => {
      cancel = true;
    };
  }, [params.id, attempt]);

  if (error) return <LoadError message={error} onRetry={() => setAttempt((value) => value + 1)} />;
  if (!session) return <p className="muted">Loading session…</p>;
  return (
    <>
      <SessionLogger key={session.id} session={session} warmup={warmup} onChange={setSession} />
      <SessionEditor key={session.id} session={session} onChange={setSession} />
    </>
  );
}
