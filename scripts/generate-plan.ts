/**
 * Writes plan/program.yaml and plan/weeks/*.yaml.
 *
 * Those YAML files are what the app loads. Edit a week file to change that
 * week. Running this script again overwrites every week file, so use it to
 * rebuild the starting plan, not after hand edits.
 *
 * Paces are per mile, including the 1 km repeats: each repeat is 1 km long,
 * run at 8:45–9:05 per mile (about 5:25–5:40). That sits just faster than
 * tempo, which matches the other paces. Read as per-kilometer, 8:45 would be
 * slower than an easy run.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { stringify } from "yaml";
import { addDays } from "../src/lib/dates";
import type { Exercise, PhaseId, Program, SessionKind, SessionPlan, WeekPlan } from "../src/lib/types";

const EASY = "10:15–11:00/mi";
const RACE = "9:45–10:15/mi";
const TEMPO = "9:20–9:40/mi";
const REPEAT = "8:45–9:05/mi";

const SHOULDER =
  "No overhead pressing. The right shoulder may be a rotator cuff and the MRI is mid-January.";
const SHOULDER_LATER =
  "Overhead pressing stays out until the shoulder is cleared. Wall balls only if the throw is pain-free; otherwise squat to a target and log the reps.";

const ROOT = path.join(import.meta.dirname, "..");
const WEEKS = path.join(ROOT, "plan", "weeks");

function program(): Program {
  return {
    athlete: "Pouyan Salehi",
    race: {
      name: "Hyrox",
      division: "Open men",
      date: "2027-05-09",
      estimatedFinish: "1:30–1:50",
      format: "8 x 1 km run, each followed by a station",
    },
    paces: [
      { id: "easy", name: "Easy", range: EASY, detail: "Conversational. Full sentences." },
      { id: "race", name: "Race", range: RACE, detail: "About 6:05–6:20 per kilometer." },
      { id: "tempo", name: "Tempo", range: TEMPO, detail: "Firm, not a sprint. You can say a few words." },
      {
        id: "repeat",
        name: "1 km repeats",
        range: REPEAT,
        detail: "Quicker than tempo. Each rep is 1 km, about 5:25–5:40.",
      },
    ],
    phases: [
      {
        id: "base",
        name: "Base",
        start: "2026-12-14",
        end: "2027-01-24",
        focus: "Easy running, station shapes, and strength that leaves the shoulder alone.",
      },
      {
        id: "build",
        name: "Build",
        start: "2027-01-25",
        end: "2027-03-28",
        focus: "Tempo, 1 km repeats, and stations under a little fatigue.",
      },
      {
        id: "peak",
        name: "Peak",
        start: "2027-03-29",
        end: "2027-04-25",
        focus: "Race-pace work, heavier stations, and an optional Wednesday Zone 2 ride.",
      },
      {
        id: "taper",
        name: "Taper",
        start: "2027-04-26",
        end: "2027-05-09",
        focus: "Short, sharp, and fresh. The work is already done.",
      },
    ],
    benchmarks: ["2027-01-02", "2027-01-30", "2027-02-27", "2027-04-03", "2027-04-17"],
    stations: [
      { key: "skierg", name: "SkiErg", race: "1000 m", load: "" },
      { key: "sled-push", name: "Sled push", race: "50 m", load: "152 kg including the sled" },
      { key: "sled-pull", name: "Sled pull", race: "50 m", load: "103 kg including the sled" },
      { key: "burpee-broad-jump", name: "Burpee broad jumps", race: "80 m", load: "" },
      { key: "row", name: "Row", race: "1000 m", load: "" },
      { key: "farmers-carry", name: "Farmers carry", race: "200 m", load: "2 x 24 kg" },
      { key: "sandbag-lunge", name: "Sandbag lunges", race: "100 m", load: "20 kg" },
      { key: "wall-ball", name: "Wall balls", race: "100 reps", load: "6 kg" },
    ],
    warmup: {
      minutes: "10–12",
      exercises: [
        "Sternal Swiss ball stretch",
        "Chin tucks",
        "Lying right tricep extension with tubing",
        "Side-lying Swiss ball stretch",
        "Wall-supported squat with left hip shift",
      ],
    },
    constraints: [
      "Right shoulder, possible rotator cuff. MRI mid-January 2027. No overhead pressing until that is revisited.",
      "Knees can flare from IT band tightness on long runs. Stop if the knee gets sharp. Long runs top out at 6 miles.",
    ],
  };
}

function phaseOf(date: string): PhaseId {
  if (date <= "2027-01-24") return "base";
  if (date <= "2027-03-28") return "build";
  if (date <= "2027-04-25") return "peak";
  return "taper";
}

function session(input: {
  date: string;
  kind: SessionKind;
  title: string;
  venue: string;
  summary: string;
  coachNote: string;
  block: string;
  exercises: Exercise[];
  blocks?: { name: string; exercises: Exercise[] }[];
}): SessionPlan {
  return {
    id: `${input.date}-${input.kind}`,
    date: input.date,
    phase: phaseOf(input.date),
    kind: input.kind,
    title: input.title,
    venue: input.venue,
    summary: input.summary,
    coachNote: input.coachNote,
    includeWarmup: true,
    blocks: input.blocks ?? [{ name: input.block, exercises: input.exercises }],
  };
}

function strength(date: string, note: string, sets = 3): SessionPlan {
  const reps = sets <= 2 ? "6" : "8";
  const reserve = sets <= 2 ? "light, nothing heroic" : "moderate, 2 reps left";
  return session({
    date,
    kind: "strength",
    title: "Strength",
    venue: "Tonal or gym",
    summary: "Squat, hinge, lunge, row, carry. No overhead pressing.",
    coachNote: note,
    block: "Strength",
    exercises: [
      {
        key: "goblet-squat",
        name: "Goblet squat",
        log: "strength",
        sets,
        reps,
        load: reserve,
        restSec: 90,
        cue: "Chest tall, elbows point down. Stop if the right shoulder pinches from holding the weight.",
      },
      {
        key: "romanian-deadlift",
        name: "Romanian deadlift",
        log: "strength",
        sets,
        reps,
        load: reserve,
        restSec: 90,
        cue: "Soft knees, bar or dumbbells close to the legs. This is a hinge, not a squat.",
      },
      {
        key: "split-squat",
        name: "Split squat",
        log: "strength",
        sets,
        reps: `${reps}/side`,
        load: "light",
        restSec: 75,
        cue: "Shorten the stance if the front knee complains. Knee tracks over the middle of the foot.",
      },
      {
        key: "one-arm-row",
        name: "One-arm dumbbell row",
        log: "strength",
        sets,
        reps: "10/side",
        load: "moderate",
        restSec: 75,
        cue: "Support the free hand. Pull toward the hip, not the ceiling.",
      },
      {
        key: "band-pull-apart",
        name: "Band pull-apart",
        log: "strength",
        sets,
        reps: "15",
        load: "light band",
        restSec: 45,
        cue: "Arms stay at chest height. Shoulder blades meet. This replaces overhead pressing.",
      },
      {
        key: "suitcase-carry",
        name: "Suitcase carry",
        log: "strength",
        sets,
        reps: "20 m/side",
        load: "light",
        restSec: 60,
        cue: "One dumbbell, tall posture, no lean. Race-weight farmers wait for Thursday.",
      },
      {
        key: "side-plank",
        name: "Side plank",
        log: "strength",
        sets,
        reps: "20",
        load: "seconds each side",
        restSec: 45,
        cue: "Hips high. This looks after the hip so the IT band has less to yank on. Knees down is fine.",
      },
    ],
  });
}

function easyRun(date: string, miles: number, note: string, strides = false): SessionPlan {
  const exercises: Exercise[] = [
    {
      key: "easy-run",
      name: "Easy run",
      log: "segment",
      sets: 1,
      distance: `${miles} mi`,
      pace: EASY,
      cue: "Conversational. If you can only get a word out, you are too fast.",
    },
  ];
  if (strides) {
    exercises.push({
      key: "strides",
      name: "Strides",
      log: "segment",
      sets: 4,
      distance: "20 sec",
      pace: "quick and relaxed",
      restSec: 60,
      cue: "Walk back to full recovery. Faster than race pace, never a sprint. Shoulders stay quiet.",
    });
  }
  return session({
    date,
    kind: "run",
    title: strides ? "Easy run + strides" : "Easy run",
    venue: "Life Time",
    summary: `${miles} mi easy${strides ? ", then 4 strides" : ""}.`,
    coachNote: note,
    block: "Run",
    exercises,
  });
}

function longRun(date: string, miles: number, note: string): SessionPlan {
  if (miles > 6) throw new Error(`Long run on ${date} is over 6 miles`);
  return session({
    date,
    kind: "long-run",
    title: "Long run",
    venue: "Life Time",
    summary: `${miles} mi easy. Cap is 6.`,
    coachNote: note,
    block: "Run",
    exercises: [
      {
        key: "long-run",
        name: "Long run",
        log: "segment",
        sets: 1,
        distance: `${miles} mi`,
        pace: EASY,
        cue: "Flat if you can. Slightly quicker cadence, shorter steps, so the IT band is not yanking the knee. Stop if the knee gets sharp and walk home.",
      },
    ],
  });
}

function bookend(key: "warmup-run" | "cooldown-run", name: string): Exercise {
  return {
    key,
    name,
    log: "segment",
    sets: 1,
    distance: "1 mi",
    pace: EASY,
    cue: "Honest easy. This is not part of the fast work.",
  };
}

function tempoRun(date: string, note: string): SessionPlan {
  return session({
    date,
    kind: "run",
    title: "Tempo",
    venue: "Life Time",
    summary: "1 mi easy, 2 mi tempo, 1 mi easy.",
    coachNote: note,
    block: "Run",
    exercises: [
      bookend("warmup-run", "Easy warmup"),
      {
        key: "tempo",
        name: "Tempo",
        log: "segment",
        sets: 1,
        distance: "2 mi",
        pace: TEMPO,
        cue: "9:20–9:40 per mile. Firm and even. If the knee tightens, drop back to easy and finish the distance there.",
      },
      bookend("cooldown-run", "Easy cooldown"),
    ],
  });
}

function repeats(date: string, count: number, note: string): SessionPlan {
  return session({
    date,
    kind: "run",
    title: "1 km repeats",
    venue: "Life Time",
    summary: `1 mi easy, ${count} x 1 km, 1 mi easy.`,
    coachNote: note,
    block: "Run",
    exercises: [
      bookend("warmup-run", "Easy warmup"),
      {
        key: "km-repeat",
        name: "1 km repeat",
        log: "segment",
        sets: count,
        distance: "1 km",
        pace: REPEAT,
        restSec: 90,
        cue: "8:45–9:05 per mile, about 5:25–5:40 for the kilometer. Walk or jog the 90 seconds. Quicker than tempo, not a sprint.",
      },
      bookend("cooldown-run", "Easy cooldown"),
    ],
  });
}

function segment(
  key: string,
  name: string,
  distance: string,
  cue: string,
  sets = 1,
  restSec = 60,
): Exercise {
  return { key, name, log: "segment", sets, distance, restSec, cue };
}

function wallBalls(sets: number, reps: string, allowThrow: boolean): Exercise {
  if (!allowThrow) {
    return {
      key: "wall-ball",
      name: "Squat to a target",
      log: "segment",
      sets,
      reps,
      load: "no ball",
      restSec: 60,
      cue: "No throw yet. The race is 100 reps at 6 kg, and the shoulder is not ready for overhead. Squat and touch a target at chest height.",
    };
  }
  return {
    key: "wall-ball",
    name: "Wall balls",
    log: "segment",
    sets,
    reps,
    load: "6 kg only if the throw is pain-free",
    restSec: 60,
    cue: "The race is 100 reps at 6 kg. Throw only if the shoulder is quiet. If it is not, squat to a target and write that in the note.",
  };
}

type StationStyle =
  | "intro"
  | "base-short"
  | "base"
  | "base-plus"
  | "build-early"
  | "build-mid"
  | "build-late"
  | "peak"
  | "peak-light"
  | "openers";

function stationExercises(style: StationStyle): Exercise[] {
  const allow = style === "build-mid" || style === "build-late" || style === "peak" || style === "peak-light";
  if (style === "intro") {
    return [
      segment("skierg", "SkiErg", "200 m", "3 easy pieces. Damper around 5–7. Long arms. Stop if the shoulder yanks.", 3),
      segment("row", "Row", "200 m", "Damper 4 or 5. Legs drive first, then the hips, then the arms.", 3),
      segment(
        "sled-push",
        "Sled push",
        "12.5 m",
        "Empty sled or the lightest plate. Arms long, hips low, short steps. Race day is 50 m at 152 kg including the sled. Today is the shape.",
        4,
      ),
      segment(
        "sled-pull",
        "Sled pull",
        "12.5 m",
        "Light. Walk back with the ropes and stay tall. Race day is 50 m at 103 kg including the sled.",
        4,
      ),
      segment(
        "burpee-broad-jump",
        "Burpee broad jumps",
        "8 m",
        "Step the burpee if the shoulder or the knees complain. Soft landing.",
        3,
      ),
      segment(
        "farmers-carry",
        "Farmers carry",
        "20 m",
        "Light dumbbells. Tall. Race day is 200 m with 2 x 24 kg.",
        3,
      ),
      segment(
        "sandbag-lunge",
        "Sandbag lunges",
        "15 m",
        "No bag, or a very light one. Race day is 100 m at 20 kg. Knee stays quiet.",
        2,
      ),
      wallBalls(2, "10", false),
    ];
  }
  if (style === "base-short" || style === "openers") {
    const light = style === "openers";
    return [
      segment("skierg", "SkiErg", light ? "300 m" : "200 m", "Smooth. Not for time.", light ? 2 : 3),
      segment("row", "Row", light ? "300 m" : "200 m", "Smooth. Not for time.", light ? 2 : 3),
      segment("sled-push", "Sled push", "15 m", "Light. Remind the hips what low feels like.", 3),
      segment("sled-pull", "Sled pull", "15 m", "Light. Stay tall.", 3),
      segment("burpee-broad-jump", "Burpee broad jumps", "10 m", "Step down if you need to.", 3),
      segment("farmers-carry", "Farmers carry", "20 m", "Light. Do not test the grip today.", 3),
      segment("sandbag-lunge", "Sandbag lunges", "15 m", "Bodyweight or a light bag.", 2),
      wallBalls(2, "8", false),
    ];
  }
  if (style === "base" || style === "base-plus") {
    const longer = style === "base-plus";
    return [
      segment("skierg", "SkiErg", longer ? "300 m" : "250 m", "Easy rhythm. Count the strokes instead of chasing a time.", 4),
      segment("row", "Row", longer ? "300 m" : "250 m", "Same idea as the ski. Even pieces.", 4),
      segment(
        "sled-push",
        "Sled push",
        longer ? "20 m" : "15 m",
        "Add a plate only if last week was smooth. Race load is 152 kg including the sled, and you are not there yet.",
        longer ? 6 : 5,
      ),
      segment("sled-pull", "Sled pull", longer ? "20 m" : "15 m", "Lighter than the push. Race load is 103 kg including the sled.", longer ? 6 : 5),
      segment("burpee-broad-jump", "Burpee broad jumps", "15 m", "Soft landings. Step the burpee if the shoulder complains.", 4),
      segment("farmers-carry", "Farmers carry", longer ? "40 m" : "30 m", "Moderate dumbbells, well under 2 x 24 kg.", 4),
      segment("sandbag-lunge", "Sandbag lunges", "20 m", "Light bag or none. Knee-friendly stride.", 4),
      wallBalls(3, "8", false),
    ];
  }
  if (style === "build-early" || style === "build-mid") {
    const mid = style === "build-mid";
    return [
      segment("skierg", "SkiErg", mid ? "400 m" : "300 m", "Leave a little in the tank on the last piece.", mid ? 4 : 5),
      segment("row", "Row", mid ? "400 m" : "300 m", "Match the ski effort. Do not race the screen.", mid ? 4 : 5),
      segment(
        "sled-push",
        "Sled push",
        mid ? "25 m" : "20 m",
        "Heavier than base, still smooth. Race day is 50 m at 152 kg including the sled.",
        6,
      ),
      segment("sled-pull", "Sled pull", mid ? "25 m" : "20 m", "Race day is 50 m at 103 kg including the sled.", 6),
      segment("burpee-broad-jump", "Burpee broad jumps", mid ? "20 m" : "15 m", "Rhythm over distance. Step if you need to.", 4),
      segment("farmers-carry", "Farmers carry", mid ? "60 m" : "40 m", "Build toward 2 x 24 kg. Put them down before the grip gets sloppy.", 4),
      segment("sandbag-lunge", "Sandbag lunges", mid ? "30 m" : "20 m", "Light bag. Upright torso.", 4),
      wallBalls(4, "8", allow),
    ];
  }
  if (style === "build-late" || style === "peak") {
    const peak = style === "peak";
    const pairs: [string, string, string, string][] = [
      ["skierg", "SkiErg", peak ? "800 m" : "600 m", "One piece. Even split. Shoulder stops the set."],
      ["sled-push", "Sled push", peak ? "40 m" : "30 m", peak
        ? "Heaviest load that stays smooth. Race day is 50 m at 152 kg including the sled."
        : "Solid load, not a max. Race day is 50 m at 152 kg including the sled."],
      ["sled-pull", "Sled pull", peak ? "40 m" : "30 m", "Race day is 50 m at 103 kg including the sled. Stay tall."],
      ["burpee-broad-jump", "Burpee broad jumps", peak ? "50 m" : "40 m", "Break it into chunks if the landing gets loud."],
      ["row", "Row", peak ? "800 m" : "600 m", "Sit tall. Legs do the work."],
      ["farmers-carry", "Farmers carry", peak ? "120 m" : "80 m", "Toward 2 x 24 kg. Shake the hands out after."],
      ["sandbag-lunge", "Sandbag lunges", peak ? "60 m" : "40 m", "Toward 20 kg. Shorten the step if the knee complains."],
    ];
    const exercises: Exercise[] = [];
    const jog = peak ? "200 m" : "400 m";
    pairs.forEach((item, index) => {
      exercises.push(
        segment(
          `jog-${index + 1}`,
          "Easy jog",
          jog,
          "Conversational. This is the bridge between stations, not a second workout.",
        ),
      );
      exercises.push(segment(item[0], item[1], item[2], item[3]));
    });
    exercises.push(wallBalls(peak ? 3 : 4, peak ? "15" : "10", true));
    return exercises;
  }
  return [
    segment("skierg", "SkiErg", "500 m", "Smooth, one piece.", 1),
    segment("row", "Row", "500 m", "Smooth, one piece.", 1),
    segment("sled-push", "Sled push", "25 m", "Moderate. Save the heavy sled for another week.", 4),
    segment("sled-pull", "Sled pull", "25 m", "Moderate.", 4),
    segment("farmers-carry", "Farmers carry", "40 m", "Comfortable load.", 3),
    wallBalls(3, "8", true),
  ];
}

function stations(date: string, style: StationStyle, note: string): SessionPlan {
  const summary =
    style === "intro"
      ? "First look at all eight stations. Light loads."
      : style === "openers" || style === "base-short"
        ? "Short station touches. Not for time."
        : style === "build-late" || style === "peak"
          ? "Stations with an easy jog between them."
          : "Station practice at Life Time.";
  return session({
    date,
    kind: "stations",
    title: style === "intro" ? "Stations intro" : "Stations",
    venue: "Life Time",
    summary,
    coachNote: note,
    block: "Stations",
    exercises: stationExercises(style),
  });
}

function zone2(date: string, minutes: number): SessionPlan {
  return session({
    date,
    kind: "optional",
    title: "Peloton Zone 2",
    venue: "Peloton",
    summary: `${minutes} min optional Zone 2.`,
    coachNote:
      "Optional. Skip it if Thursday or the long run needs the legs more. Zone 2 means full sentences the whole time.",
    block: "Ride",
    exercises: [
      {
        key: "zone2-ride",
        name: "Zone 2 ride",
        log: "segment",
        sets: 1,
        pace: "Zone 2",
        cue: `${minutes} minutes, easy enough to talk. This is extra blood flow, not fitness you have to earn.`,
      },
    ],
  });
}

function roundBlocks(
  dateNote: string,
  rounds: { station: [string, string, string, string]; runCue: string }[],
): { name: string; exercises: Exercise[] }[] {
  return rounds.map((round, index) => ({
    name: `Round ${index + 1}`,
    exercises: [
      {
        key: `run-${index + 1}`,
        name: "Run 1 km",
        log: "segment",
        sets: 1,
        distance: "1 km",
        pace: RACE,
        restSec: 0,
        cue: round.runCue,
      },
      segment(round.station[0], round.station[1], round.station[2], round.station[3], 1, 120),
    ],
  }));
}

function benchmark(which: "jan2" | "jan30" | "feb27" | "apr3" | "apr17"): SessionPlan {
  if (which === "jan2") {
    return session({
      date: "2027-01-02",
      kind: "benchmark",
      title: "Benchmark",
      venue: "Life Time",
      summary: "1000 m ski, 1000 m row, 1 km easy.",
      coachNote:
        "First benchmark. Two stations and a short easy run so you have numbers to beat. The race guess is 1:30–1:50, and today is not that test. Rest 4 minutes after the ski and 3 minutes after the row. Stop the ski if the shoulder yanks.",
      block: "Test",
      exercises: [
        segment("skierg", "SkiErg", "1000 m", "Even pace. Record the time. Shoulder stops the piece.", 1, 240),
        segment("row", "Row", "1000 m", "Even pace. Record the time.", 1, 180),
        segment("easy-run", "Easy run", "1 km", "Easy pace, just a running mark. Not the repeat pace.", 1, 0),
      ],
    });
  }
  if (which === "jan30") {
    const rounds = roundBlocks("race pace", [
      { station: ["skierg", "SkiErg", "500 m", "Steady. Not an all-out."], runCue: "Race pace, about 6:05–6:20. Settle in the first 200 m." },
      { station: ["sled-push", "Sled push", "25 m", "Moderate, well under 152 kg including the sled."], runCue: "Same pace as round 1. Do not speed up because the first one felt fine." },
      { station: ["row", "Row", "500 m", "Steady."], runCue: "Race pace. If the legs are heavy, hold the pace rather than surging." },
      { station: ["burpee-broad-jump", "Burpee broad jumps", "20 m", "Step the burpee if you need to."], runCue: "Last one. Race pace, then you are done." },
    ]);
    return session({
      date: "2027-01-30",
      kind: "benchmark",
      title: "Benchmark",
      venue: "Life Time",
      summary: "4 rounds of 1 km at race pace plus a short station.",
      coachNote:
        "First time running and a station share a session. Rest 2 minutes between rounds. Farmers, lunges, and wall balls stay on Thursday. Record every split. " +
        SHOULDER_LATER,
      block: "Ignored",
      exercises: [],
      blocks: rounds,
    });
  }
  if (which === "feb27") {
    const rounds = roundBlocks("race pace", [
      { station: ["skierg", "SkiErg", "750 m", "Even. Stop for the shoulder."], runCue: "Race pace. This is a long day. Start conservative." },
      { station: ["sled-push", "Sled push", "40 m", "Heavier than January, still a load you can keep moving."], runCue: "Race pace off the sled. Shake the arms out on the run." },
      { station: ["sled-pull", "Sled pull", "40 m", "Toward 103 kg including the sled, not over it."], runCue: "Race pace. Short steps if the legs are dull." },
      { station: ["burpee-broad-jump", "Burpee broad jumps", "40 m", "Chunk it. Soft landings."], runCue: "Race pace. Breathing settles in the first minute." },
      { station: ["row", "Row", "750 m", "Even."], runCue: "Race pace. Do not sprint the last 200 m." },
      { station: ["farmers-carry", "Farmers carry", "80 m", "Toward 2 x 24 kg. Down before the grip fails."], runCue: "Last run. Race pace, then the farmers." },
    ]);
    rounds.push({
      name: "If you still have form",
      exercises: [
        segment("sandbag-lunge", "Sandbag lunges", "40 m", "Only if the knees are quiet. Otherwise skip and note it.", 1, 0),
        wallBalls(1, "20", true),
      ],
    });
    return session({
      date: "2027-02-27",
      kind: "benchmark",
      title: "Benchmark",
      venue: "Life Time",
      summary: "6 rounds of 1 km plus a longer station.",
      coachNote:
        "The big build test. Stop a station when form breaks. The point is the splits, not a heroic total. Lunges and wall balls are extra and optional at the end.",
      block: "Ignored",
      exercises: [],
      blocks: rounds,
    });
  }
  if (which === "apr3") {
    const stationsInOrder: [string, string, string, string][] = [
      ["skierg", "SkiErg", "500 m", "Half of race distance. Even."],
      ["sled-push", "Sled push", "25 m", "Near 152 kg including the sled if it stays smooth, otherwise the heaviest smooth load."],
      ["sled-pull", "Sled pull", "25 m", "Near 103 kg including the sled."],
      ["burpee-broad-jump", "Burpee broad jumps", "40 m", "Half of 80 m."],
      ["row", "Row", "500 m", "Half of race distance."],
      ["farmers-carry", "Farmers carry", "100 m", "2 x 24 kg if the grip allows, otherwise lighter."],
      ["sandbag-lunge", "Sandbag lunges", "50 m", "20 kg if you have it."],
      ["wall-ball", "Wall balls", "40 reps", "6 kg only if the shoulder is cleared. Otherwise squat to a target for 40 and note the substitute."],
    ];
    const blocks = stationsInOrder.map((item, index) => ({
      name: `Round ${index + 1}`,
      exercises: [
        {
          key: `run-${index + 1}`,
          name: "Run 1 km",
          log: "segment" as const,
          sets: 1,
          distance: "1 km",
          pace: RACE,
          cue: "Race pace, about 6:05–6:20. Eight of these. Do not bank time early.",
        },
        item[0] === "wall-ball"
          ? wallBalls(1, "40", true)
          : segment(item[0], item[1], item[2], item[3], 1, 0),
      ],
    }));
    return session({
      date: "2027-04-03",
      kind: "benchmark",
      title: "Benchmark simulation",
      venue: "Life Time",
      summary: "8 x 1 km at race pace, each with a half station.",
      coachNote:
        "First look at the whole shape. Stations are about half of race day, so the clock will be faster than 1:30–1:50. Do not chase a hero number. Record the total and every split. This is the dress rehearsal, not the race.",
      block: "Ignored",
      exercises: [],
      blocks,
    });
  }
  return session({
    date: "2027-04-17",
    kind: "benchmark",
    title: "Benchmark",
    venue: "Life Time",
    summary: "4 x 1 km at race pace, then two easy station openers.",
    coachNote:
      "Three weeks out. Sharp, not buried. The long simulation was April 3. Today confirms the run pace and lets you touch a ski and a rower. Stop while you still feel like you could have done more.",
    block: "Sharp",
    exercises: [
      {
        key: "km-repeat",
        name: "1 km at race pace",
        log: "segment",
        sets: 4,
        distance: "1 km",
        pace: RACE,
        restSec: 60,
        cue: "9:45–10:15 per mile, about 6:05–6:20. Even splits. 60 seconds rest, walking.",
      },
      segment("skierg", "SkiErg", "500 m", "Smooth opener. Not a test.", 1, 120),
      segment("row", "Row", "500 m", "Smooth opener. Then go home.", 1, 0),
    ],
  });
}

function raceDay(): SessionPlan {
  const order: [string, string, string, string][] = [
    ["skierg", "SkiErg", "1000 m", "1000 m. Record the split."],
    ["sled-push", "Sled push", "50 m", "50 m at 152 kg including the sled."],
    ["sled-pull", "Sled pull", "50 m", "50 m at 103 kg including the sled."],
    ["burpee-broad-jump", "Burpee broad jumps", "80 m", "80 m. Step the burpee if you need to."],
    ["row", "Row", "1000 m", "1000 m. Record the split."],
    ["farmers-carry", "Farmers carry", "200 m", "200 m with 2 x 24 kg."],
    ["sandbag-lunge", "Sandbag lunges", "100 m", "100 m with 20 kg."],
    ["wall-ball", "Wall balls", "100 reps", "100 reps at 6 kg, if the shoulder can throw."],
  ];
  const blocks = order.map((item, index) => ({
    name: `Run ${index + 1} then ${item[1]}`,
    exercises: [
      {
        key: `run-${index + 1}`,
        name: `Run ${index + 1} · 1 km`,
        log: "segment" as const,
        sets: 1,
        distance: "1 km",
        pace: RACE,
        cue: "Race pace is 9:45–10:15 per mile, about 6:05–6:20. Start calmer than you want.",
      },
      item[0] === "wall-ball"
        ? {
            ...wallBalls(1, "100", true),
            cue: "100 reps at 6 kg. If the shoulder will not throw, squat to a target, log the reps, and finish.",
          }
        : segment(item[0], item[1], item[2], item[3], 1, 0),
    ],
  }));
  return session({
    date: "2027-05-09",
    kind: "race",
    title: "Race day",
    venue: "Hyrox",
    summary: "Open men. 8 runs, 8 stations. Log the splits.",
    coachNote:
      "Same five physical-therapy exercises, then an 8–10 minute easy jog and two short strides. The guess going in is 1:30–1:50. Start the first run easier than that guess. Use the stopwatch on each piece and hit log when you finish it. Nothing to save yourself for after the wall balls.",
    block: "Ignored",
    exercises: [],
    blocks,
  });
}

type Middle = {
  label: string;
  note: string;
  tuesday: "easy" | "tempo" | "repeats";
  tueMiles?: number;
  strides?: boolean;
  repeatCount?: number;
  sunMiles: number;
  sunNote: string;
  stations: StationStyle;
  stationNote: string;
  benchmark?: "jan2" | "jan30" | "feb27" | "apr3" | "apr17";
  zone2?: number;
  strengthNote: string;
};

const KNEE = "Stop the long run if the knee gets sharp. The cap is 6 miles.";

const MIDDLE: Record<string, Middle> = {
  "2026-12-28": {
    label: "Base",
    note: "Saturday is the first benchmark: ski, row, and an easy kilometer. Sunday stays easy the day after.",
    tuesday: "easy",
    tueMiles: 4,
    sunMiles: 5,
    sunNote: "Saturday was a benchmark, and it was not a hard run. Keep this honest. Cut to 3 miles if the knee is talking. " + KNEE,
    stations: "base",
    stationNote: "A normal station day before the Saturday test. Leave the big effort for the benchmark.",
    benchmark: "jan2",
    strengthNote: SHOULDER + " Same movements as last week so the log has something to compare. Add load only if every set was easy.",
  },
  "2027-01-04": {
    label: "Base",
    note: "Normal base week. A stride or four on Tuesday if the legs feel springy.",
    tuesday: "easy",
    tueMiles: 4,
    strides: true,
    sunMiles: 5.5,
    sunNote: KNEE,
    stations: "base",
    stationNote: "Add a plate on the sled only if last week was smooth. Still far from race load.",
    strengthNote: SHOULDER + " Leave 2 reps in reserve on every set.",
  },
  "2027-01-11": {
    label: "Base",
    note: "MRI window is mid-January. Overhead work stays out no matter what the appointment says. Sunday touches 6 miles for the first time.",
    tuesday: "easy",
    tueMiles: 4.5,
    strides: true,
    sunMiles: 6,
    sunNote: "First 6-mile day, and also the longest these runs get. " + KNEE,
    stations: "base-plus",
    stationNote: "Slightly longer pieces. Wall balls are still a squat to a target.",
    strengthNote: SHOULDER + " The scan does not change today's session. No overhead work.",
  },
  "2027-01-18": {
    label: "Base",
    note: "Last base week. A little less running so the build starts fresh on January 25.",
    tuesday: "easy",
    tueMiles: 3.5,
    sunMiles: 5,
    sunNote: "Cutback. " + KNEE,
    stations: "base-short",
    stationNote: "Shorter on purpose. You are not losing fitness this week. You are arriving at the build with legs.",
    strengthNote: SHOULDER + " Last base strength session. Same lifts, do not invent a new one.",
  },
  "2027-01-25": {
    label: "Build",
    note: "Build starts. Saturday pairs running with stations for the first time. Tuesday stays easy so Saturday has legs.",
    tuesday: "easy",
    tueMiles: 3,
    strides: true,
    sunMiles: 4,
    sunNote: "The day after the benchmark. Short and easy. " + KNEE,
    stations: "build-early",
    stationNote: "First build station day. More volume than base, still not race load. Saturday is the test, so stop while the work is clean.",
    benchmark: "jan30",
    strengthNote: "Build strength. Add a little weight only if last week was RPE 7 or easier on every set. " + SHOULDER_LATER,
  },
  "2027-02-01": {
    label: "Build",
    note: "Tuesday is tempo. Thursday keeps building the stations.",
    tuesday: "tempo",
    sunMiles: 6,
    sunNote: KNEE,
    stations: "build-early",
    stationNote: "Same menu as last Thursday. Try to make the sled a little heavier only if the steps stayed short and smooth.",
    strengthNote: SHOULDER_LATER,
  },
  "2027-02-08": {
    label: "Build",
    note: "Tuesday is 1 km repeats at 8:45–9:05 per mile. Each rep is 1 km, about 5:25–5:40.",
    tuesday: "repeats",
    repeatCount: 5,
    sunMiles: 6,
    sunNote: KNEE,
    stations: "build-mid",
    stationNote: "Longer station pieces. If the MRI cleared the shoulder and it feels quiet, wall balls can be real throws today. If not, keep the squat.",
    strengthNote: SHOULDER_LATER + " Do not turn Monday into a max-out. Thursday and Tuesday need you.",
  },
  "2027-02-15": {
    label: "Build",
    note: "Tempo Tuesday. A slightly shorter Sunday so next week's benchmark is not on dead legs.",
    tuesday: "tempo",
    sunMiles: 5,
    sunNote: "Small cutback before the February 27 benchmark. " + KNEE,
    stations: "build-mid",
    stationNote: "Same as last week. Smoother, not faster.",
    strengthNote: SHOULDER_LATER,
  },
  "2027-02-22": {
    label: "Build",
    note: "Saturday is the longer benchmark. Tuesday and Thursday stay easier than a normal build week.",
    tuesday: "easy",
    tueMiles: 3,
    strides: true,
    sunMiles: 4,
    sunNote: "Day after the benchmark. Easy. " + KNEE,
    stations: "build-early",
    stationNote: "Leave something for Saturday. Technique and moderate loads.",
    benchmark: "feb27",
    strengthNote: SHOULDER_LATER + " Keep Monday light. The benchmark is the workout this week.",
  },
  "2027-03-01": {
    label: "Build",
    note: "Back to repeats. Middle of the build. Leave a rep in reserve on Monday.",
    tuesday: "repeats",
    repeatCount: 5,
    sunMiles: 6,
    sunNote: KNEE,
    stations: "build-mid",
    stationNote: "You have done this menu. Hold the shape and nudge the load.",
    strengthNote: SHOULDER_LATER,
  },
  "2027-03-08": {
    label: "Build",
    note: "Thursday adds an easy jog between stations. The jogs are easy on purpose.",
    tuesday: "tempo",
    sunMiles: 6,
    sunNote: KNEE,
    stations: "build-late",
    stationNote: "Go top to bottom. Jog, station, jog, station. The jog is conversational. This is the compromised-running skill the race asks for.",
    strengthNote: SHOULDER_LATER,
  },
  "2027-03-15": {
    label: "Build",
    note: "Same shape as last week. Make the station splits smoother, not a lot faster.",
    tuesday: "repeats",
    repeatCount: 5,
    sunMiles: 6,
    sunNote: KNEE,
    stations: "build-late",
    stationNote: "Same ladder as last Thursday. Compare the splits with March 11 if you logged them.",
    strengthNote: SHOULDER_LATER,
  },
  "2027-03-22": {
    label: "Build",
    note: "Last build week. Slightly less on Sunday. Peak starts March 29.",
    tuesday: "tempo",
    sunMiles: 5,
    sunNote: "Last build long run, a mile under the cap. " + KNEE,
    stations: "build-mid",
    stationNote: "No jog ladder today. Solid stations, then a quieter weekend before peak.",
    strengthNote: SHOULDER_LATER + " Last heavier Monday for a while. Peak strength is maintenance.",
  },
  "2027-03-29": {
    label: "Peak",
    note: "Peak starts. Wednesday Zone 2 is optional. Saturday is the big simulation, so Thursday is only openers.",
    tuesday: "easy",
    tueMiles: 3,
    strides: true,
    sunMiles: 3,
    sunNote: "The day after the simulation. Very easy, or a walk if the legs are cooked. " + KNEE,
    stations: "openers",
    stationNote: "Openers only. The simulation on Saturday is the session that counts.",
    benchmark: "apr3",
    zone2: 35,
    strengthNote: "Maintenance. Do not chase a new max in peak. " + SHOULDER_LATER,
  },
  "2027-04-05": {
    label: "Peak",
    note: "No benchmark this weekend. Tuesday can be repeats. Thursday is the heavier station day.",
    tuesday: "repeats",
    repeatCount: 5,
    sunMiles: 6,
    sunNote: "Last 6-mile run of the plan. " + KNEE,
    stations: "peak",
    stationNote: "Heavier stations, short easy jogs between them. This is the race shape without the full running load, because Tuesday and Sunday have the miles.",
    zone2: 35,
    strengthNote: "Maintenance. " + SHOULDER_LATER,
  },
  "2027-04-12": {
    label: "Peak",
    note: "Saturday is a short benchmark, three weeks out. Do not bury yourself. Tuesday and Thursday stay easy.",
    tuesday: "easy",
    tueMiles: 3,
    strides: true,
    sunMiles: 4,
    sunNote: "Easy after the short benchmark. " + KNEE,
    stations: "openers",
    stationNote: "Touch the stations. Save the effort for Saturday's 4 kilometers.",
    benchmark: "apr17",
    zone2: 30,
    strengthNote: "Maintenance, and a little less than last week. " + SHOULDER_LATER,
  },
  "2027-04-19": {
    label: "Peak",
    note: "Last peak week. Shorter repeats, shorter long run. Taper starts Monday the 26th.",
    tuesday: "repeats",
    repeatCount: 4,
    sunMiles: 4,
    sunNote: "Four easy miles. You are done extending the long run. " + KNEE,
    stations: "peak-light",
    stationNote: "A lighter station day. You already did the heavy one. Leave the week feeling like you could have done more.",
    zone2: 30,
    strengthNote: "Last normal strength session. Stay at weights you know. " + SHOULDER_LATER,
  },
};

function tuesdaySession(monday: string, spec: Middle): SessionPlan {
  const date = addDays(monday, 1);
  if (spec.tuesday === "tempo") {
    return tempoRun(date, "Tempo is 9:20–9:40 per mile for 2 miles, with an easy mile on each side.");
  }
  if (spec.tuesday === "repeats") {
    const count = spec.repeatCount ?? 5;
    return repeats(
      date,
      count,
      `${count} x 1 km at ${REPEAT}, with 90 seconds between. Easy mile to start and to finish.`,
    );
  }
  return easyRun(
    date,
    spec.tueMiles ?? 3,
    "Easy day. The quality is elsewhere this week.",
    Boolean(spec.strides),
  );
}

function middleWeek(monday: string, spec: Middle): WeekPlan {
  const sessions: SessionPlan[] = [
    strength(monday, spec.strengthNote),
    tuesdaySession(monday, spec),
  ];
  if (spec.zone2) sessions.push(zone2(addDays(monday, 2), spec.zone2));
  sessions.push(stations(addDays(monday, 3), spec.stations, spec.stationNote));
  if (spec.benchmark) sessions.push(benchmark(spec.benchmark));
  sessions.push(longRun(addDays(monday, 6), spec.sunMiles, spec.sunNote));
  return {
    weekOf: monday,
    phase: phaseOf(monday),
    label: spec.label,
    note: spec.note,
    sessions,
  };
}

function travelWeek(): WeekPlan {
  return {
    weekOf: "2026-12-14",
    phase: "base",
    label: "Travel week",
    note: "Tuesday through Thursday are off. You are traveling. Friday is an easy 3 miles plus strides. Saturday is the first look at the stations.",
    sessions: [
      strength(
        "2026-12-14",
        SHOULDER + " Travel week, so leave 2 or 3 reps in reserve. This session is the pattern the rest of the plan keeps: squat, hinge, lunge, row, a band pull-apart instead of any overhead press, a light carry, and a side plank for the hip.",
      ),
      easyRun(
        "2026-12-18",
        3,
        "Easy 3 miles, then strides. Wherever the trip allows a flat loop is fine. It does not have to be Life Time.",
        true,
      ),
      stations(
        "2026-12-19",
        "intro",
        "Stations intro at Life Time. Every station shows up, none of them at race load. Learn the shapes. The sled numbers on race day are 152 kg push and 103 kg pull, both including the sled. Today the sled is light. Wall balls are a squat to a target because of the shoulder.",
      ),
      longRun(
        "2026-12-20",
        4,
        "Four easy miles to close the travel week. " + KNEE + " No strides today.",
      ),
    ],
  };
}

function secondWeek(): WeekPlan {
  return {
    weekOf: "2026-12-21",
    phase: "base",
    label: "Base",
    note: "First normal week. Friday is Christmas, and nothing is scheduled. Eat, walk if you want, and do not turn a walk into a workout.",
    sessions: [
      strength(
        "2026-12-21",
        SHOULDER + " Same movements as December 14 so the log has a comparison. Add weight only if every set last time was RPE 6 or under.",
      ),
      easyRun(
        "2026-12-22",
        3.5,
        "Easy 3.5 miles at Life Time. Add 4 x 20 second strides only if the legs feel springy. If they do not, just run.",
      ),
      stations(
        "2026-12-24",
        "base-short",
        "Christmas Eve. Keep it short and go home. Technique, light sled, no wall-ball throw. There is no prize for being tired tonight.",
      ),
      longRun(
        "2026-12-27",
        4.5,
        "4.5 easy miles. " + KNEE + " A little longer than last Sunday, still well under the 6-mile cap.",
      ),
    ],
  };
}

function taperWeek(): WeekPlan {
  return {
    weekOf: "2027-04-26",
    phase: "taper",
    label: "Taper",
    note: "Volume comes down. Keep a little speed in the strides so race pace does not feel like a shock on May 9. No Wednesday ride.",
    sessions: [
      strength(
        "2027-04-26",
        "Two light sets. The strength is already built. " + SHOULDER_LATER,
        2,
      ),
      easyRun("2027-04-27", 3, "Easy 3 miles, then four relaxed strides so the legs remember faster.", true),
      stations(
        "2027-04-29",
        "openers",
        "One easy pass. Short pieces, not for time. You are rehearsing the order in your head, not training.",
      ),
      longRun("2027-05-02", 3, "Three easy miles. Not a long run in any real sense. " + KNEE),
    ],
  };
}

function raceWeek(): WeekPlan {
  return {
    weekOf: "2027-05-03",
    phase: "taper",
    label: "Race week",
    note: "Wake the body up. Do not train it. The race is Sunday, May 9.",
    sessions: [
      strength(
        "2027-05-03",
        "Two easy sets of the familiar lifts, then stop. You should leave fresher than you arrived. " + SHOULDER_LATER,
        2,
      ),
      easyRun("2027-05-04", 2, "Two easy miles and four strides. That is the whole run.", true),
      stations(
        "2027-05-06",
        "openers",
        "Two minutes of rhythm on the ski and the rower, a few light sled steps, and a carry. Stop well before you are tired.",
      ),
      raceDay(),
    ],
  };
}

function clean(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined || item === "") continue;
      out[key] = clean(item);
    }
    return out;
  }
  return value;
}

function writeYaml(file: string, value: unknown) {
  const header =
    "# Edit this file to change the plan. Reload it in the app (Plan → Reload plan files).\n" +
    "# Sessions you have already finished, or edited on the phone, are left alone.\n";
  writeFileSync(file, header + stringify(clean(value), { lineWidth: 96 }));
}

function main() {
  mkdirSync(WEEKS, { recursive: true });
  for (const file of readdirSync(WEEKS)) {
    if (file.endsWith(".yaml")) rmSync(path.join(WEEKS, file));
  }
  writeYaml(path.join(ROOT, "plan", "program.yaml"), program());

  const weeks = [travelWeek(), secondWeek(), taperWeek(), raceWeek()];
  for (const [monday, spec] of Object.entries(MIDDLE)) {
    weeks.push(middleWeek(monday, spec));
  }
  weeks.sort((a, b) => a.weekOf.localeCompare(b.weekOf));

  const seen = new Set<string>();
  for (const week of weeks) {
    if (seen.has(week.weekOf)) throw new Error(`Duplicate week ${week.weekOf}`);
    seen.add(week.weekOf);
    const ids = new Set<string>();
    for (const day of week.sessions) {
      if (ids.has(day.id)) throw new Error(`Duplicate session ${day.id}`);
      ids.add(day.id);
      const keys = new Set<string>();
      for (const block of day.blocks) {
        for (const exercise of block.exercises) {
          if (keys.has(exercise.key)) {
            throw new Error(`Duplicate exercise ${exercise.key} in ${day.id}`);
          }
          keys.add(exercise.key);
        }
      }
    }
    writeYaml(path.join(WEEKS, `${week.weekOf}.yaml`), week);
  }
  console.log(`Wrote ${weeks.length} weeks`);
}

main();
