import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addDays } from "../src/lib/dates";
import { parseDistance, parseDuration, toMeters } from "../src/lib/format";
import { matchRuns } from "../src/lib/match";
import { loadProgram, loadSessions, loadWeeks } from "../src/lib/plan-files";

describe("plan files", () => {
  const program = loadProgram();
  const weeks = loadWeeks();
  const sessions = loadSessions();

  it("covers every Monday from the travel week through race week", () => {
    const mondays = weeks.map((week) => week.weekOf);
    let cursor = "2026-12-14";
    while (cursor <= "2027-05-03") {
      assert.ok(mondays.includes(cursor), `missing week ${cursor}`);
      cursor = addDays(cursor, 7);
    }
    assert.equal(mondays.length, 21);
  });

  it("shows the Dec 14 travel week and a detailed second week", () => {
    const travel = weeks.find((week) => week.weekOf === "2026-12-14");
    assert.ok(travel);
    assert.deepEqual(
      travel.sessions.map((session) => session.date),
      ["2026-12-14", "2026-12-18", "2026-12-19", "2026-12-20"],
    );
    const friday = travel.sessions.find((session) => session.date === "2026-12-18");
    assert.equal(friday?.blocks[0].exercises[0].distance, "3 mi");
    assert.equal(friday?.blocks[0].exercises[1].name, "Strides");
    const sunday = travel.sessions.find((session) => session.date === "2026-12-20");
    assert.equal(sunday?.blocks[0].exercises[0].distance, "4 mi");
    const second = weeks.find((week) => week.weekOf === "2026-12-21");
    assert.ok(second);
    assert.ok((second.note ?? "").includes("Christmas"));
    assert.ok(second.sessions.every((session) => (session.coachNote ?? "").length > 40));
  });

  it("keeps the race, the benchmarks, and the shoulder rules", () => {
    assert.equal(program.race.date, "2027-05-09");
    assert.equal(program.race.division, "Open men");
    assert.deepEqual(program.benchmarks, [
      "2027-01-02",
      "2027-01-30",
      "2027-02-27",
      "2027-04-03",
      "2027-04-17",
    ]);
    for (const date of program.benchmarks) {
      assert.ok(sessions.some((session) => session.date === date && session.kind === "benchmark"));
    }
    const race = sessions.find((session) => session.kind === "race");
    assert.equal(race?.date, "2027-05-09");
    assert.equal(race?.blocks.length, 8);
    const names = sessions.flatMap((session) =>
      session.blocks.flatMap((block) => block.exercises.map((exercise) => exercise.name)),
    );
    for (const name of names) {
      assert.doesNotMatch(name, /press|jerk/i);
    }
    for (const session of sessions) {
      assert.equal(session.includeWarmup, true);
      if (session.kind !== "long-run") continue;
      for (const exercise of session.blocks.flatMap((block) => block.exercises)) {
        const parsed = parseDistance(exercise.distance);
        if (!parsed || parsed.unit !== "mi") continue;
        assert.ok(parsed.value <= 6, `${session.date} long run is ${parsed.value} mi`);
      }
    }
  });

  it("uses the five warmup exercises from the plan", () => {
    assert.deepEqual(program.warmup.exercises, [
      "Sternal Swiss ball stretch",
      "Chin tucks",
      "Lying right tricep extension with tubing",
      "Side-lying Swiss ball stretch",
      "Wall-supported squat with left hip shift",
    ]);
  });
});

describe("formats and Strava matching", () => {
  it("parses gym-floor times and distances", () => {
    assert.equal(parseDuration("90"), 90);
    assert.equal(parseDuration("1:30"), 90);
    assert.equal(parseDuration("1:60"), null);
    const parsed = parseDistance("3.5 mi");
    assert.equal(parsed?.unit, "mi");
    assert.ok(toMeters(1, "km") === 1000);
  });

  it("matches the run closest to the planned distance", () => {
    const links = matchRuns(
      [
        { id: "easy", date: "2026-12-18", kind: "run", targetMeters: 1609 },
        { id: "lift", date: "2026-12-18", kind: "strength", targetMeters: null },
      ],
      [
        { id: 1, sport: "Run", localDate: "2026-12-18", distanceM: 1500 },
        { id: 2, sport: "Run", localDate: "2026-12-18", distanceM: 8000 },
        { id: 3, sport: "VirtualRun", localDate: "2026-12-18", distanceM: 1609 },
      ],
    );
    assert.deepEqual(links, [{ sessionId: "easy", activityId: 1 }]);
  });
});
