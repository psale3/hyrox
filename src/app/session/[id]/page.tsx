"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, friendlyError } from "../../../components/api";
import { SessionEditor } from "../../../components/SessionEditor";
import { SessionLogger } from "../../../components/SessionLogger";
import type { Program, SessionView } from "../../../lib/types";

export default function SessionPage() {
  const params = useParams<{ id: string }>();
  const [session, setSession] = useState<SessionView | null>(null);
  const [warmup, setWarmup] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.id) return;
    api<SessionView>(`/api/sessions/${params.id}`)
      .then(setSession)
      .catch((caught) => setError(friendlyError(caught)));
    api<Program>("/api/program")
      .then((program) => setWarmup(program.warmup.exercises))
      .catch(() => setWarmup([]));
  }, [params.id]);

  if (error) return <p className="error">{error}</p>;
  if (!session) return <p className="muted">Loading session…</p>;
  return (
    <>
      <SessionLogger session={session} warmup={warmup} onChange={setSession} />
      <SessionEditor session={session} onChange={setSession} />
    </>
  );
}
