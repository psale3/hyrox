import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { getPool } from "../src/lib/db";
import { migrate } from "../src/lib/migrate";
import { progressReport } from "../src/lib/progress";
import { seed } from "../src/lib/seed";
import { HttpError } from "../src/lib/errors";
import { completeSession, getSession, logSet, updateSession } from "../src/lib/sessions";

const url = process.env.DATABASE_URL;

describe("database", { skip: url ? false : "DATABASE_URL is not set", concurrency: 1 }, () => {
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

  it("rejects a fractional duration instead of failing in the database", async () => {
    assert.ok(pool);
    await assert.rejects(
      () =>
        logSet(pool, "2026-12-14-strength", {
          exerciseKey: "goblet-squat",
          setIndex: 1,
          durationSec: 90.5,
        }),
      (error: unknown) => error instanceof HttpError && error.status === 400,
    );
  });

  it("renames a duplicated 40-character exercise key instead of hanging", async () => {
    assert.ok(pool);
    const key = "k".repeat(40);
    const updated = await updateSession(pool, "2026-12-18-run", {
      title: "Easy run",
      venue: "Life Time",
      kind: "run",
      summary: "Edited in a test.",
      coachNote: "",
      includeWarmup: true,
      blocks: [
        {
          name: "Run",
          exercises: [
            { key, name: "One", log: "segment", sets: 1, distance: "1 mi" },
            { key, name: "Two", log: "segment", sets: 1, distance: "1 mi" },
          ],
        },
      ],
    });
    const keys = updated.blocks.flatMap((block) => block.exercises.map((exercise) => exercise.key));
    assert.equal(keys.length, 2);
    assert.equal(new Set(keys).size, 2);
    assert.ok(keys.every((item) => item.length <= 40));
  });
});
