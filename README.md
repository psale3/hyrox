# Hyrox

A phone-first training log for one athlete: open it at the gym, do today's session, write down the sets, and watch the weeks count down to Hyrox on May 9, 2027.

There is no password screen. A published copy sits behind Cursor sign-in. Locally, the app pretends a signed-in viewer so you can click through it.

## How the pieces fit

```
iPhone (home-screen app)
  Today, Plan, Progress
        │  fetch /api/…
        ▼
Next.js route handlers
  requireIdentity()  →  Cursor sign-in, or the local dev viewer
        │
        ▼
Postgres
  sessions, set_logs, strava tokens and activities
```

The plan does not live in the React components. It lives in YAML:

- `plan/program.yaml` is the race, the phases, the paces, the eight stations, and the five warmup exercises.
- `plan/weeks/*.yaml` is one file per week. The first two weeks are written out in full. Later weeks come from the same generator, then sit in files so a single Thursday can be changed on its own.

On startup the server copies those files into Postgres. A session that has been finished, or edited on the phone, is left alone. Logs only exist in the database, so they survive a new phone.

`scripts/generate-plan.ts` built the first version of the week files. Running it again overwrites every week, so day-to-day edits belong in the YAML (or in `PUT /api/sessions/:id`), not in a re-run of the script.

Strava is optional. The client id `305993` is public and lives in `src/lib/constants.ts`. The client secret is read from the environment variable `STRAVA_CLIENT_SECRET` and is never written into the repo. If that variable is empty, the rest of the app still works and Progress says Strava is not connected.

## Run it locally

Postgres has to be running, then:

```bash
cp .env.example .env.local
# set DATABASE_URL, and STRAVA_CLIENT_SECRET only if you want Strava
npm install
npm test
npm run dev
```

Open http://127.0.0.1:3000. Today follows the phone's calendar, not the server clock.

## API

Every route except `GET /api/health` requires a signed-in viewer. On the published app, a browser session is enough. A script or coach sends `x-cursor-app-token: <Cursor API key>` on each request; the host turns that into the identity this app checks. There is no `?token=` query.

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/health` | Database reachable? |
| GET | `/api/today?date=YYYY-MM-DD` | Today's session (the unfinished one, if there are two), any other sessions that day, warmup, and the week note |
| GET | `/api/plan` | Phases, week notes, and every session |
| POST | `/api/plan/reload` | Re-read the YAML. Skips finished or edited sessions |
| GET | `/api/program` | Race, paces, stations, warmup |
| GET | `/api/sessions?from=&to=` | Sessions in a date range |
| POST | `/api/sessions` | Add a session. Body: `{ "date", "kind", "title?" }` |
| GET | `/api/sessions/:id` | One session, its set logs, last-time hints, matched run |
| PUT | `/api/sessions/:id` | Replace title, notes, and exercises. Marks it edited |
| DELETE | `/api/sessions/:id?force=1` | Delete. `force=1` also deletes logs |
| POST | `/api/sessions/:id/sets` | Upsert one set: `{ exerciseKey, setIndex, weight?, reps?, distance?, distanceUnit?, durationSec? }` |
| POST | `/api/sessions/:id/complete` | `{ "rpe": 1-10, "note": "" }` |
| POST | `/api/sessions/:id/reopen` | Clear the finish |
| POST | `/api/sessions/:id/warmup` | `{ "done": true }` |
| GET | `/api/progress?today=YYYY-MM-DD` | Countdown, volume, stations, benchmarks, Strava |
| GET | `/api/strava/status` | Connected or not, without returning tokens |
| GET | `/api/strava/connect` | Start OAuth, or explain that the secret is missing |
| GET | `/api/strava/callback` | Strava redirects here |
| POST | `/api/strava/sync` | Pull runs and match them to planned run days |
| POST | `/api/strava/disconnect` | Forget the tokens |

Kinds are `strength`, `run`, `stations`, `long-run`, `benchmark`, `race`, and `optional`.

## Strava

1. Add an app secret named exactly `STRAVA_CLIENT_SECRET`. Do not put the value in a file in this repo.
2. In the Strava API settings, set **Authorization Callback Domain** to the hostname of this app and nothing else: no `https://`, no path. The app sends Strava back to `https://<that-hostname>/api/strava/callback`.
3. For a local trial, the domain is `localhost` and the callback is `http://localhost:3000/api/strava/callback`. Strava keeps one callback domain, so local and the published host cannot both be registered at once.
4. The requested scope is `read,activity:read_all`.

A matched run shows distance, pace, and heart rate on the session and on Progress. Tokens stay in Postgres and are not sent to the phone.

## On an iPhone

In Safari, Share → Add to Home Screen. The manifest and icons make it open full screen. The service worker caches the shell for a bad gym signal; set logs are not cached and always go to the server.

## Layout of the code

| Path | Role |
| --- | --- |
| `src/app` | Pages and route handlers. Pages are thin. |
| `src/components` | The phone UI: today, the logger, the plan, progress |
| `src/lib` | Database, plan loading, logging rules, Strava, progress math |
| `cursor/identity.ts` | Cursor's sign-in helper. Don't edit it; publish keeps it current |
| `cursor/identity.dev.ts` | The fake local viewer. Not a real person |
| `migrations` | Postgres tables |
| `plan` | The training plan, as data |
