export type MatchSession = {
  id: string;
  date: string;
  kind: string;
  targetMeters: number | null;
};

export type MatchActivity = {
  id: number;
  sport: string;
  localDate: string;
  distanceM: number;
};

const RUN_KINDS = new Set(["run", "long-run", "benchmark", "race"]);

/** Pair each planned run with at most one Strava run on the same local day. */
export function matchRuns(
  sessions: MatchSession[],
  activities: MatchActivity[],
): { sessionId: string; activityId: number }[] {
  const runs = activities.filter((activity) => isRunSport(activity.sport));
  const used = new Set<number>();
  const links: { sessionId: string; activityId: number }[] = [];
  const planned = sessions
    .filter((session) => RUN_KINDS.has(session.kind))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  for (const session of planned) {
    const sameDay = runs.filter((activity) => activity.localDate === session.date && !used.has(activity.id));
    if (sameDay.length === 0) continue;
    const best = sameDay.reduce((closest, activity) =>
      score(session, activity) < score(session, closest) ? activity : closest,
    );
    used.add(best.id);
    links.push({ sessionId: session.id, activityId: best.id });
  }
  return links;
}

export function isRunSport(sport: string): boolean {
  return /run/i.test(sport) && !/virtual/i.test(sport);
}

function score(session: MatchSession, activity: MatchActivity): number {
  if (session.targetMeters == null) return -activity.distanceM;
  return Math.abs(activity.distanceM - session.targetMeters);
}
