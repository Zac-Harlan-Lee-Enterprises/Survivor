# Survivor rules — as implemented

All rules live in `src/domain/rules/` and are covered by `src/domain/rules/*.test.ts`. League settings (`LeagueSettings`) make the configurable parts explicit; defaults match the league's spec.

<!-- The app's /rules page renders exactly what sits between the two markers
     below (src/features/rules/RulesPage.tsx). Anything outside them is a note
     for whoever maintains the engine, not for league members. Move a section
     across a marker to change who reads it. -->

<!-- begin-player-rules -->

## Core

- Each active player picks **one team to win** each week.
- **Win** → no life lost. **Loss or tie** → one life lost (`tieCountsAsMiss`, default on).
- Players start with `defaultLives` (3); a commissioner may set a per-player `livesOverride`.
- The **third miss eliminates** the player in that week. Later weeks are `not_required` and can never add strikes.
- A team **cannot be reused** once it has been *consumed*: its game kicked off or resolved (win/loss/tie). A pick that is still changeable does not consume the team yet; a voided pick returns the team.
- Different players may pick the same team.

## Weeks, deadlines, missing picks

- A week's **deadline is a fixed lead time before its FIRST non-cancelled kickoff** (`pickLockMinutesBeforeFirstKickoff`, default 5 minutes). The whole league locks at that one moment, so nobody can watch an early result before committing — a Monday-night pick is as locked as a Sunday-morning one.
- Only the **current week** (first week that is not final) accepts picks.
- No pick while the week is open → `pending`. No pick once the deadline passed → `missing` → one life (`missingPickCountsAsMiss`).
- A week with **no schedule data** (provider outage) is `not_required`: nobody is struck by a data problem.
- A week whose games are **all cancelled** requires nothing.
- Teams on **bye** play no game that week and cannot be picked. The league page lists them under the week's slate; use the week selector to look ahead.

## Game situations

| Game status | Pick outcome |
|-------------|--------------|
| `final`, picked team won | `win` |
| `final`, picked team lost | `loss` |
| `final`, tie | `tie` (life lost by default) |
| `scheduled` / `in_progress` | `pending` |
| `postponed` | `pending`; the week is not settled until it resolves |
| `cancelled` | `void` (no life, team returned) — or `missing` when `cancelledGamePolicy = 'miss'` |

Kickoff changes are result observations; a rescheduled game keeps its id (`<year>-w<ww>-<away>-at-<home>`).

## Champions

- When a settled week leaves **exactly one** player alive (out of ≥ 2 participants), they are **champion**; later weeks are `not_required`.
- **There is one winner. Nobody goes out together.** If a week would knock out *everyone* still alive, nobody goes out that week: every one of them carries on, on their last life, and keeps picking until exactly one of them survives a week. That player wins. (`simultaneousEliminationPolicy = 'play-it-out'`.)
- The season ends after week 18, so playing it out stops there. If more than one player is still standing after week 18, or everyone left goes out together in it, the **tiebreaker** decides, in this order:
  **most lives left**, then the **biggest season point margin** (add up what every team you picked won by, and take away what every team you picked lost by; a tie, a cancelled game or a missed week counts zero), then the **biggest point margin in week 18** alone. Anyone who survives week 18 beats anyone who went out in it. Only a dead heat on all three goes to the commissioner.
- A recorded commissioner decision (`SeasonDecision`) is for a dead heat or a dispute. It overrides the result and is audited.
- No champion is crowned while the deciding week still has pending games.

## Visibility

- Your own pick is always visible to you.
- Everyone else's picks are hidden until the week's deadline passes (`hidePicksUntilLocked`), at which point the whole league is revealed at once. The UI shows "Locked in 🔒" until then. Enforced in the demo adapter and on the API (`redactSnapshot`).
- **The commissioner is not exempt.** A commissioner who is also competing would otherwise see every rival's pick while their own was still changeable — an information advantage, and exactly what this rule exists to prevent. Administration reads picks through a separate commissioner-only call (`listAllPicks`, `GET /seasons/:id/picks/all`), and the admin panel keeps them collapsed behind a deliberate reveal that warns when the commissioner is still alive. A commissioner who must enter picks will inevitably see them; the design makes that an explicit act rather than a side effect of browsing.

## Results processing

- Observations (provider or commissioner) pass through `applyGameResult`: identical observations are no-ops, any accepted change bumps `resultVersion` once, a commissioner-sourced result locks the game against provider updates until explicitly released.
- Commissioner **league overrides** (`LeagueGameOverride`) sit on top of the stored game and win, including for the week's deadline and for when picks are revealed.
- Everything re-evaluates from picks + results, so a correction never leaves stale strikes behind.

## Time and timezone

Every timestamp is stored in UTC. Kickoffs and deadlines are rendered in the
league's own timezone (`displayTimeZone`, currently `America/Chicago`) with the
zone abbreviation shown, so everyone quotes the same clock wherever they are.

<!-- end-player-rules -->

## Simultaneous eliminations (engine)

`simultaneousEliminationPolicy` decides a settled week that eliminates everyone who entered it alive, and a final week that ends with two or more alive:

- `co-champions` (the schema default): they share the title.
- `commissioner-decides`: they are tied finalists until a `SeasonDecision` names the winner.
- `play-it-out` (this league): before the final week, nobody is eliminated. Each of them goes back to their last life (`strikes = livesTotal - 1`), that week's history keeps its loss and is marked `reprieved`, and the season goes on. In the final week, `breakTie` decides among the survivors (or, if nobody survived it, among everyone who entered it): lives left, then `seasonMargin` (sum of `pickMargin` over every non-void pick), then the final week's margin. A dead heat on all three leaves tied finalists for a `SeasonDecision`.

A recorded `SeasonDecision` overrides every policy.

## Determinism

`evaluateSeason` has no clock or randomness of its own: `now` is an argument. The same snapshot + `now` always produces the same evaluation (tested).

## What-if from provisional scores (engine notes)

`projectWeek` (`src/domain/rules/whatIf.ts`) answers "what would the current scores mean". It evaluates a copy of the snapshot in which open games have been given a result, so every rule above applies unchanged.

- Provisional results: a game under way ends as it stands (the leader wins; level is a tie). A game that has not started has no score and is only ever a scenario.
- Scenarios are home or away wins only (a tie appears per player, not as a league ending), and are listed for at most 4 open games.
- League outcome "if the scores hold" exists only when every open game is under way with a score, no pick is sealed and no game is postponed.
- A cancelled game means what `cancelledGamePolicy` says: `void` (no life) or `missing` (a life). The projection reads the engine's outcome and does not assume either.
- A missing pick costs a life only when `missingPickCountsAsMiss` is set; the projection reads whether the engine charged it.
- A sealed pick is never read, and a postponed game has no scenario.
- A scenario's score is kept only if it agrees with the result given, so a point margin is never invented. The final-week tiebreak step is the engine's own (`SeasonEvaluation.tiebreak`, with `contenders` the players still level when the deciding step began: lives, then season margin, then final-week margin, then a dead heat for the commissioner, or a recorded commissioner decision); `margin-pending` is shown when a margin would be needed but a game has no score yet.
