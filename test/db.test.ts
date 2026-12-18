import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { getPool } from "../src/lib/db";
import { migrate } from "../src/lib/migrate";
import { progressReport } from "../src/lib/progress";
import { seed } from "../src/lib/seed";
import { completeSession, getSession, logSet } from "../src/lib/sessions";

const url = process.env.DATABASE_URL;

describe("database", { skip: url ? false : "DATABASE_URL is not set" }, () => {
  const pool = url ? getPool() : null;

  before(async () => {
    if (!pool) return;
    await migrate(pool);
    await pool.query(
      "TRUNCATE set_logs, strava_links, strava_activities, strava_connection, sessions RESTART IDENTITY CASCADE",
    );
    await seed(pool);
  });

  after(async () => {
    if (pool) {
      await pool.query(
        "TRUNCATE set_logs, strava_links, strava_activities, strava_connection, sessions RESTART IDENTITY CASCADE",
      );
      await pool.end();
    }
  });

  it("logs a set, finishes the session, and still has it after a reseed", async () => {
    assert.ok(pool);
    const session = await getSession(pool, "2026-12-14-strength");
    assert.equal(session?.title, "Strength");
    assert.ok(session?.blocks[0].exercises.some((exercise) => exercise.key === "goblet-squat"));

    await logSet(pool, "2026-12-14-strength", {
      exerciseKey: "goblet-squat",
      setIndex: 1,
      weight: 40,
      weightUnit: "lb",
      reps: 8,
    });
    await completeSession(pool, "2026-12-14-strength", { rpe: 6, note: "Shoulder quiet." });

    const progress = await progressReport(pool, "2026-12-14");
    const squat = progress.exercises.find((exercise) => exercise.key === "goblet-squat");
    assert.equal(squat?.points[0]?.detail.includes("40"), true);
    assert.equal(progress.daysUntilRace > 100, true);

    await seed(pool);
    const again = await getSession(pool, "2026-12-14-strength");
    assert.equal(again?.logs.length, 1);
    assert.equal(again?.rpe, 6);
    assert.equal(again?.athleteNote, "Shoulder quiet.");
    assert.ok(again?.completedAt);
  });
});
