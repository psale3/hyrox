import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { publicOrigin } from "../src/lib/http";
import { HttpError } from "../src/lib/errors";
import { readSetDraft } from "../src/lib/format";
import { createSession, phaseForNewSession, uniqueExerciseKey } from "../src/lib/sessions";

describe("session guards", () => {
  it("follows the phase dates in the plan", () => {
    assert.equal(phaseForNewSession("2026-12-13"), "base");
    assert.equal(phaseForNewSession("2026-12-14"), "base");
    assert.equal(phaseForNewSession("2027-01-24"), "base");
    assert.equal(phaseForNewSession("2027-01-25"), "build");
    assert.equal(phaseForNewSession("2027-03-28"), "build");
    assert.equal(phaseForNewSession("2027-03-29"), "peak");
    assert.equal(phaseForNewSession("2027-04-25"), "peak");
    assert.equal(phaseForNewSession("2027-04-26"), "taper");
    assert.equal(phaseForNewSession("2027-05-09"), "taper");
    assert.equal(phaseForNewSession("2027-05-10"), "taper");
  });

  it("gives duplicate long exercise keys different ids", () => {
    const keys = new Set<string>();
    const base = "a".repeat(40);
    for (let n = 0; n < 30; n += 1) {
      const key = uniqueExerciseKey(base, keys);
      assert.equal(key.length <= 40, true);
      assert.equal(keys.has(key), false);
      keys.add(key);
    }
    assert.equal(keys.size, 30);
  });

  it("rejects a session body that is not an object before touching the database", async () => {
    const pool = {
      async query() {
        throw new Error("queried");
      },
    };
    await assert.rejects(
      () => createSession(pool as never, null),
      (error: unknown) => error instanceof HttpError && error.status === 400,
    );
    await assert.rejects(
      () => createSession(pool as never, { date: "2026-12-14", kind: "yoga" }),
      (error: unknown) => error instanceof HttpError && error.status === 400,
    );
  });
});

describe("set drafts", () => {
  it("keeps a valid time and rejects a time that does not parse", () => {
    const parsed = readSetDraft({ weight: "", reps: "", distance: "3", duration: "1:30" });
    assert.equal(parsed.ok, true);
    if (parsed.ok) assert.equal(parsed.durationSec, 90);
    const bad = readSetDraft({ weight: "", reps: "", distance: "3", duration: "1:99" });
    assert.equal(bad.ok, false);
    const nan = readSetDraft({ weight: "abc", reps: "", distance: "", duration: "" });
    assert.equal(nan.ok, false);
  });
});

describe("public origin", () => {
  it("uses a forwarded hostname for the Strava redirect", () => {
    const request = new Request("http://127.0.0.1:3000/api/strava/connect", {
      headers: {
        host: "127.0.0.1:3000",
        "x-forwarded-host": "hyrox.example",
        "x-forwarded-proto": "https",
      },
    });
    assert.equal(publicOrigin(request), "https://hyrox.example");
  });

  it("drops a forwarded host that is not a hostname", () => {
    const request = new Request("http://127.0.0.1:3000/api/strava/connect", {
      headers: {
        host: "hyrox.example",
        "x-forwarded-host": "https://evil.com/steal",
        "x-forwarded-proto": "https",
      },
    });
    assert.equal(publicOrigin(request), "https://hyrox.example");
  });

  it("ignores a forwarded protocol that is not http or https", () => {
    const request = new Request("http://127.0.0.1:3000/api/strava/connect", {
      headers: {
        "x-forwarded-host": "hyrox.example",
        "x-forwarded-proto": "javascript",
      },
    });
    assert.equal(publicOrigin(request), "http://hyrox.example");
  });
});
