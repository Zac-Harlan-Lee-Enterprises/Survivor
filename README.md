# NFL Survivor League

One pick a week. Three lives. Last one standing wins.

A responsive React + TypeScript survivor-pool app that replaces the commissioner's spreadsheet. The **frontend is a static site built for GitHub Pages** (repository subpath and all); an **optional AWS serverless backend** adds real multi-user persistence, sign-in, headshot uploads and automatic results.

| Mode | Hosting | Data | Who it's for |
|------|---------|------|--------------|
| **Published** (what visitors see) | GitHub Pages | read-only scoreboard: real schedule, live scores, picks the commissioner has published | the league, on their phones |
| **Demo / static** (default) | GitHub Pages only | real roster, real picks, the real NFL schedule, live scores from ESPN, localStorage overlay (this browser only, not shared) | running the league, sharing a link |
| **Connected** | GitHub Pages + AWS (API Gateway, Lambda, DynamoDB, S3, Cognito) | authoritative, multi-user, audited | the real league |

## What's in the box

- **League Home** — who's still standing at a glance: headshot grid, lives, the bubble, the graveyard, this week's slate with each game's point spread, countdown to the next kickoff.
- **Player Dashboard** — big headshot, *Still Alive / On the Bubble / Eliminated / Champion*, lives meter, current pick, countdown, mini leaderboard.
- **Weekly Pick** — polished team cards with real logos (opponent, home/away, kickoff, availability), explicit *"You are riding with Green Bay in week 1."* confirmation, changeable until the deadline, huge tap targets on phones.
- **Leaderboard** — survivors first, then the desaturated **Survivor Graveyard**; champion spotlight with confetti.
- **Season Grid** — the spreadsheet reborn: players × weeks, cells coloured by win/loss/tie/pending/no-pick, elimination markers, hidden picks as locks; expandable cards on mobile.
- **My Season** — available / used / unavailable teams, pick history with outcomes, strategy nudges.
- **Player Profile** — a sports card: headshot, nickname, status, weeks survived, teams remaining.
- **Headstones** — lose your last life and your headshot becomes a headstone engraved with your cause of death (*"Died of the Seahawks, week 3. Complications: the Chargers (wk 1)…"*). The week somebody is eliminated, the new dead (and only they) get a funeral on the league page (the face crumbles, the stone rises); a week nobody is, every grave plays its funeral when you scroll to it. Then Death walks through: checking his pocket watch in a week nobody lost a life, dancing the week somebody does, and the profile carries a hand-written, fact-checked epitaph.
- **Death arrives** — when the week's last funeral is over, the page stops for him: the world drains to grey, the rain hangs in the air, and Death walks in (a rendered figure in a black suit, his hand on the silver knob of his cane), lifting the crows off the fresh stones and frosting them as he passes. He stops, his eyes find you, he turns to face you with both hands on the cane, and then he is gone. Rendered with the BibleGame figure engine by `scripts/art/death_scene.py`; skipped under reduced motion.
- **Commissioner** — players & headshots (drag-drop, crop, replace, remove), enter/correct any pick, correct any result, manual schedule entry, league rules, champion decisions, CSV import with a blocking report, full audit log — every change recorded.

Rules engine, import, API and UI are covered by 120+ unit/API tests and 51 Playwright critical-path tests (desktop + mobile), including axe WCAG A/AA checks on every screen.

## Local development

Requirements: Node ≥ 22 (`.nvmrc` says 26), `jq`. No AWS account needed for demo mode.

```bash
bash init.sh                 # npm ci, git hooks, dev server on http://localhost:5891/ (demo mode)
bash init.sh --with-pages    # + production build served exactly like GitHub Pages at http://localhost:5892/Survivor/
bash init.sh --stop
```

Running locally gives you the full commissioner experience: sign in as any league member (no passwords in demo mode), with **Zac Harlan** as commissioner. The **published** build hides every write control — no sign-in, no Pick tab, no make/change-pick buttons — because in demo mode a visitor's pick would only ever reach their own browser, and offering the button would make people think they had entered when they had not. Connected mode is interactive everywhere, because picks really are shared. The demo clock is pinned to the Wednesday before week 1, so the season always opens in the same state: every pick in, nothing kicked off. The commissioner's Settings tab can move the clock forward, and *Reset demo data* wipes localStorage.

Headshots come from your own photos: drop one image per player into `photos/` (named after them) and run `npm run headshots:import`.

Useful scripts (`npm run …`): `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `validate` (all of CI), `fixtures:generate`, `sealed:check`, `import:report`, `api:build`, `knip`.

## Deploying the frontend to GitHub Pages

1. Push to GitHub. In **Settings → Pages → Build and deployment** choose **GitHub Actions**.
2. Merge to `main`. `.github/workflows/deploy-pages.yml` lints, typechecks, tests, builds with the base path derived from the repository name (`owner/Survivor` → `/Survivor/`; `owner.github.io` → `/`), and deploys.
3. Open `https://<owner>.github.io/<repo>/`.

Deep links survive refreshes: routing is hash-based, and a build-time `404.html` rewrites clean URLs like `/Survivor/leaderboard` to `/Survivor/#/leaderboard`. Details: [docs/github-pages.md](docs/github-pages.md).

## Connected mode (AWS)

`infra/template.yaml` (AWS SAM) creates one DynamoDB table, one S3 bucket, a Cognito user pool (Authorization Code + PKCE), an HTTP API with a JWT authorizer and two Lambdas. Deploy, seed the league, set the repository *variables* (`VITE_DATA_MODE=connected`, `VITE_API_BASE_URL`, …) and redeploy the site. Step by step: [docs/aws-connected-mode.md](docs/aws-connected-mode.md). Cost for a small league: a few cents a month.

Every `VITE_*` value is compiled into the public bundle. **No secrets ever go there** — the NFL provider key (if any) lives in AWS.

## NFL data

The app ships the **real NFL schedule**, cached from ESPN's public scoreboard by `npm run schedule:fetch` so builds stay deterministic and offline-capable. **Live scores** refresh from the same feed straight in the browser (the endpoint is CORS-open, so this works on GitHub Pages with no backend): Commissioner → Results → *Refresh live scores*, and automatically once a game is in progress. Result processing is idempotent and versioned, a result the commissioner enters by hand is never overwritten, and the league keeps running if the feed is down. See [docs/nfl-provider.md](docs/nfl-provider.md).

## Migrating from the spreadsheet

Export the sheet as CSV (players as rows, `Week 1…Week 18` columns, `*` after a losing pick), then either paste it into **Commissioner → Import** or run `npm run import:report -- sheet.csv --out report.md`. The report lists ambiguous cells, unknown teams, reused teams, missing picks, bye conflicts and loss markers that contradict results. Nothing is guessed. See [docs/import-report.md](docs/import-report.md).

## Repository map

```
src/domain      pure rules engine, models (zod), CSV import      ← shared with Lambda
src/data        Services interfaces; demo + api adapters
src/app         router (HashRouter), providers, hooks, queries
src/features    the eight experiences
src/components  headshots, lives meter, team monograms, UI primitives
backend/        AWS Lambda API + results sync (esbuild bundles)
infra/          SAM template, seed example
scripts/        fixtures, headshots, static server, import CLI, hooks, guard
tests/          architecture rules, unit, guardrails, Playwright e2e
docs/           deep documentation
```

Agent-facing docs: [AGENTS.md](AGENTS.md).

## Licence / assets

Team logos are fetched from ESPN's public CDN by `npm run logos:fetch` and served from `public/team-logos/`; they are third-party marks used here for a private league's own scoreboard, so check your own position before publishing more widely. If a logo is missing the UI falls back to a team-coloured monogram. Player headshots are the commissioner's own photos, imported by `npm run headshots:import`.
