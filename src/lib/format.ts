export type Distance = { value: number; unit: "m" | "km" | "mi" };

const METERS: Record<Distance["unit"], number> = {
  m: 1,
  km: 1000,
  mi: 1609.344,
};

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

/** Accepts seconds ("90") or m:ss ("1:30"). */
export function parseDuration(input: string): number | null {
  const text = input.trim();
  if (!text) return null;
  if (/^\d+$/.test(text)) {
    const seconds = Number(text);
    if (seconds > 6 * 3600) return null;
    return seconds;
  }
  const match = /^(\d+):([0-5]\d)$/.exec(text);
  if (!match) return null;
  const seconds = Number(match[1]) * 60 + Number(match[2]);
  if (seconds > 6 * 3600) return null;
  return seconds;
}

export function parseDistance(text: string | undefined): Distance | null {
  if (!text) return null;
  const match = /(\d+(?:\.\d+)?)\s*(mi|km|m)\b/i.exec(text);
  if (!match) return null;
  const unit = match[2].toLowerCase();
  if (unit !== "m" && unit !== "km" && unit !== "mi") return null;
  return { value: Number(match[1]), unit };
}

export function toMeters(value: number, unit: string): number | null {
  if (unit !== "m" && unit !== "km" && unit !== "mi") return null;
  return value * METERS[unit];
}

export function pacePerMile(distanceM: number, movingSec: number): string | null {
  if (distanceM <= 0 || movingSec <= 0) return null;
  const secondsPerMile = movingSec / (distanceM / METERS.mi);
  let minutes = Math.floor(secondsPerMile / 60);
  let seconds = Math.round(secondsPerMile % 60);
  if (seconds === 60) {
    minutes += 1;
    seconds = 0;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}/mi`;
}

export function formatMiles(distanceM: number): string {
  const miles = distanceM / METERS.mi;
  const rounded = miles >= 10 ? miles.toFixed(1) : miles.toFixed(2);
  return `${rounded} mi`;
}

const RUN_KEYS = new Set([
  "easy-run",
  "long-run",
  "tempo",
  "km-repeat",
  "warmup-run",
  "cooldown-run",
]);

export function isRunKey(key: string): boolean {
  return RUN_KEYS.has(key) || /^run-\d+$/.test(key) || /^jog-\d+$/.test(key);
}

export function effortDetail(log: {
  weight: number | null;
  weightUnit: string | null;
  reps: number | null;
  distance: number | null;
  distanceUnit: string | null;
  durationSec: number | null;
}): string {
  const parts: string[] = [];
  if (log.durationSec != null) parts.push(formatDuration(log.durationSec));
  if (log.distance != null) {
    const unit = log.distanceUnit ?? "";
    const value = Number.isInteger(log.distance) ? String(log.distance) : String(log.distance);
    parts.push(unit ? `${value} ${unit}` : value);
  }
  if (log.weight != null) {
    parts.push(`${trimNumber(log.weight)} ${log.weightUnit ?? "lb"}`.trim());
  }
  if (log.reps != null) parts.push(`${trimNumber(log.reps)} reps`);
  return parts.join(" · ") || "logged";
}

function trimNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
}
