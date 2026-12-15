import type { NFLGame, PickOutcome, SeasonSnapshot } from '../models'
import { toDate } from '../time'
import {
  applyGameOverrides,
  evaluateSeason,
  hasKickedOff,
  weekSummary,
  type PlayerWeekResult,
  type TiebreakStep,
  type SeasonEvaluation,
} from './engine'

/**
 * "What if the scores hold": the week's open games, read through the rules engine.
 *
 * Nothing here counts a strike, a life or a champion. Every answer comes from
 * evaluating a hypothetical copy of the snapshot in which some games have been
 * given a result, with `evaluateSeason` (see engine.ts). So play-it-out, the
 * tiebreak, voids, ties and everything else the league has settled apply by
 * construction, and a change to the rules changes this with no edit here.
 *
 * Provisional results are the games' current scores. A game under way is
 * treated as if it ended now (the leader wins; level is a tie, which costs a
 * life under `tieCountsAsMiss`). A game that has not started has no score, so
 * it has only scenarios, never a "holding" answer.
 */

export type SideResult = 'home' | 'away' | 'tie'
export type PickResult = 'win' | 'loss' | 'tie'
export type PickVerdict = 'safe' | 'life_lost' | 'eliminated' | 'reprieved'
export type GameState = 'not_started' | 'in_progress' | 'final' | 'postponed' | 'cancelled'

export interface Verdict {
  verdict: PickVerdict
  /** Lives left after this result. */
  livesAfter: number
}

export interface WhatIfRider {
  playerId: string
  /** `visible`: a pick we can read. `hidden`: sealed until the deadline. `missing`: no pick in time. */
  pickState: 'visible' | 'hidden' | 'missing'
  teamId: string | null
  gameId: string | null
  /** Lives before this week's result. */
  livesNow: number
  /** The engine's outcome for this week's pick as things stand (pending, void, missing, a result). */
  outcome: PickOutcome
  /** This week's pick has already cost a life (a missing pick, when the league counts it). */
  consumedLife: boolean
  /** What the pick's team winning, losing or tying would mean. Null when the game is decided or unknowable. */
  ifWin: Verdict | null
  ifLose: Verdict | null
  ifTie: Verdict | null
  /** What the score as it stands would mean (a game under way, with a score) or what it did mean (a final). */
  holding: (Verdict & { result: PickResult }) | null
}

export interface WhatIfGame {
  gameId: string
  homeTeamId: string
  awayTeamId: string
  kickoffAt: string
  state: GameState
  homeScore?: number
  awayScore?: number
  /** Riders with a readable pick in this game, by the team they picked. */
  riders: { playerId: string; teamId: string }[]
}

/**
 * What settled a final-week tiebreak, from the engine's own account: most lives
 * left, then season point margin, then final-week margin alone, then a dead
 * heat (the commissioner decides) or a recorded `commissioner-decision`.
 * `margin-pending` when a margin would be needed but a game has no score yet.
 */
export type TiebreakBasis = TiebreakStep | 'commissioner-decision' | 'margin-pending'

export interface WhatIfScenario {
  /** The result given to each open game in this scenario. */
  results: Record<string, SideResult>
  /** Everyone still in the league afterwards, in standings order. */
  remainingIds: string[]
  /** Players who go out this week. */
  eliminatedIds: string[]
  /** Players who would have gone out but everyone left did, so they play on. */
  reprievedIds: string[]
  championIds: string[]
  finalistIds: string[]
  /**
   * Players the final-week tiebreak is between when it would turn on a point
   * margin that does not exist yet (`margin-pending`): no champion is named.
   */
  undecidedIds: string[]
  /** Every survivor's pick is resolved. False while a hidden pick or unfinished game remains. */
  settled: boolean
  /** In the last week with several left: what separates them. Null otherwise. */
  tiebreak: TiebreakBasis | null
}

export interface WeekProjection {
  week: number
  phase: string
  /** Survivors whose pick is still pending (not started, in progress, hidden or postponed). */
  pendingCount: number
  /** True when there is something at stake to show: picks locked and at least one pending. */
  atStake: boolean
  riders: WhatIfRider[]
  /** Games that carry a survivor's pick, in kickoff order. */
  games: WhatIfGame[]
  /** The league if every open game ends as it stands. Null unless every open game is under way with a score. */
  ifScoresHold: WhatIfScenario | null
  /** Every home/away combination of the open games. Null when they cannot be listed (see `scenariosOmitted`). */
  scenarios: WhatIfScenario[] | null
  /** Why `scenarios` is null: more open games than `MAX_SCENARIO_GAMES`, a sealed pick, a postponed game, or none open. */
  scenariosOmitted: 'too-many-games' | 'sealed-pick' | 'postponed-game' | 'none-open' | null
}

export interface ProjectOptions {
  now: Date | string
  /** Defaults to the engine's current week. */
  week?: number
}

/** More open games than this and the league outcomes are not listed (2^n scenarios). */
export const MAX_SCENARIO_GAMES = 4

function stateOf(game: NFLGame, now: Date): GameState {
  switch (game.status) {
    case 'final':
      return 'final'
    case 'cancelled':
      return 'cancelled'
    case 'postponed':
      return 'postponed'
    case 'in_progress':
      return 'in_progress'
    case 'scheduled':
      return hasKickedOff(game, now) ? 'in_progress' : 'not_started'
  }
}

function hasScores(g: NFLGame): boolean {
  return g.homeScore !== undefined && g.awayScore !== undefined
}

/** The result a game's current score would settle on. Null without a score. */
function leaderOf(g: NFLGame): SideResult | null {
  if (!hasScores(g)) return null
  if (g.homeScore! > g.awayScore!) return 'home'
  if (g.homeScore! < g.awayScore!) return 'away'
  return 'tie'
}

/** Copy of the snapshot in which the given games have ended as stated. */
function withResults(
  snapshot: SeasonSnapshot,
  games: NFLGame[],
  results: Record<string, SideResult>,
): SeasonSnapshot {
  return {
    ...snapshot,
    gameOverrides: [],
    games: games.map((g) => {
      const r = results[g.id]
      if (!r) return g
      // Scores that contradict the result given would invent a margin: drop them.
      const kept = leaderOf(g) === r
      return {
        ...g,
        homeScore: kept ? g.homeScore : undefined,
        awayScore: kept ? g.awayScore : undefined,
        status: 'final' as const,
        winnerTeamId: r === 'home' ? g.homeTeamId : r === 'away' ? g.awayTeamId : null,
      }
    }),
  }
}

function verdictOf(h: PlayerWeekResult | undefined): Verdict | null {
  if (!h) return null
  const verdict: PickVerdict = h.eliminatedHere
    ? 'eliminated'
    : h.reprieved
      ? 'reprieved'
      : h.consumedLife
        ? 'life_lost'
        : 'safe'
  return { verdict, livesAfter: h.livesAfter }
}

function pickResultFor(side: SideResult, game: NFLGame, teamId: string): PickResult {
  if (side === 'tie') return 'tie'
  const winner = side === 'home' ? game.homeTeamId : game.awayTeamId
  return winner === teamId ? 'win' : 'loss'
}

function sideFor(result: PickResult, game: NFLGame, teamId: string): SideResult {
  if (result === 'tie') return 'tie'
  const pickedHome = game.homeTeamId === teamId
  return (result === 'win') === pickedHome ? 'home' : 'away'
}

function scenarioFrom(
  ev: SeasonEvaluation,
  games: NFLGame[],
  week: number,
  results: Record<string, SideResult>,
): WhatIfScenario {
  const entered = ev.standings
    .map((s) => ({ s, h: s.history.find((x) => x.week === week) }))
    .filter((x) => x.h && x.h.outcome !== 'not_required')
  const out = entered.filter((x) => x.h!.eliminatedHere)
  const reprieved = entered.filter((x) => x.h!.reprieved)
  const remaining = ev.standings.filter(
    (s) =>
      s.status === 'alive' ||
      s.status === 'champion' ||
      s.status === 'co-champion' ||
      s.status === 'finalist',
  )

  // The tiebreak is the engine's own account of how it settled (ev.tiebreak); this
  // only notes when the margin it leaned on is not known yet.
  let tiebreak: TiebreakBasis | null = null
  let undecidedIds: string[] = []
  if (ev.tiebreak) {
    const { step, candidates } = ev.tiebreak
    if (step === 'lives' || step === 'commissioner-decision') tiebreak = step
    else {
      const byId = new Map(games.map((g) => [g.id, g]))
      // Past the lives step, only the candidates level at the top on lives are still
      // in the tiebreak; a player with fewer lives cannot win it, whatever the margins.
      const livesOf = (id: string) => {
        const s = ev.standings.find((x) => x.playerId === id)
        return s ? Math.max(s.livesTotal - s.strikes, 0) : 0
      }
      const mostLives = Math.max(...candidates.map(livesOf))
      const level = candidates.filter((id) => livesOf(id) === mostLives)
      const known = level.every((id) => {
        const pick = ev.standings
          .find((s) => s.playerId === id)
          ?.history.find((x) => x.week === week)?.pick
        const g = pick ? byId.get(pick.gameId) : undefined
        return g ? hasScores(g) : true
      })
      tiebreak = known ? step : 'margin-pending'
      // The engine counts a missing score as a margin of 0 and may name a winner on
      // it. That winner is not real: report the candidates as undecided.
      if (!known) undecidedIds = level
    }
  }

  return {
    results,
    remainingIds: remaining.map((s) => s.playerId),
    eliminatedIds: out.map((x) => x.s.playerId),
    reprievedIds: reprieved.map((x) => x.s.playerId),
    championIds: undecidedIds.length > 0 ? [] : ev.championIds,
    finalistIds: undecidedIds.length > 0 ? [] : ev.finalistIds,
    undecidedIds,
    settled: weekSummary(ev, week)?.settled ?? false,
    tiebreak,
  }
}

/**
 * What this week's open games mean for the survivors, and for the league.
 * Pure: a function of the snapshot, the clock and the week.
 */
export function projectWeek(snapshot: SeasonSnapshot, options: ProjectOptions): WeekProjection {
  const now = toDate(options.now)
  const base = evaluateSeason(snapshot, { now })
  const week = options.week ?? base.currentWeek
  const phase = weekSummary(base, week)?.phase ?? 'no-data'
  const all = applyGameOverrides(snapshot.games, snapshot.gameOverrides ?? [])
  const byId = new Map(all.map((g) => [g.id, g]))
  const sealed = new Set((snapshot.hiddenPicks ?? []).map((h) => `${h.playerId}:${h.week}`))

  // Survivors who entered the week alive. Anyone already out is not at stake.
  const entered = base.standings
    .filter((s) => s.status === 'alive')
    .map((s) => ({ s, h: s.history.find((x) => x.week === week) }))
    .filter((x) => x.h && x.h.outcome !== 'not_required')

  interface Ride {
    playerId: string
    teamId: string
    game: NFLGame
  }
  const rides: Ride[] = []
  for (const { s, h } of entered) {
    const g = h!.pick && h!.game ? (byId.get(h!.game.id) ?? h!.game) : null
    if (h!.pick && g) rides.push({ playerId: s.playerId, teamId: h!.pick.teamId, game: g })
  }

  // Forced evaluations: each open game that carries a pick, ended each way.
  const openIds = [
    ...new Set(
      rides
        .filter((r) => {
          const st = stateOf(r.game, now)
          return st !== 'final' && st !== 'cancelled'
        })
        .map((r) => r.game.id),
    ),
  ]
  const decidable = (id: string) => {
    const st = stateOf(byId.get(id)!, now)
    return st === 'not_started' || st === 'in_progress'
  }
  const forced = new Map<string, Map<SideResult, SeasonEvaluation>>()
  for (const id of openIds.filter(decidable)) {
    const m = new Map<SideResult, SeasonEvaluation>()
    for (const side of ['home', 'away', 'tie'] as SideResult[]) {
      m.set(side, evaluateSeason(withResults(snapshot, all, { [id]: side }), { now }))
    }
    forced.set(id, m)
  }
  const verdictIn = (ev: SeasonEvaluation | undefined, playerId: string) =>
    verdictOf(
      ev?.standings.find((s) => s.playerId === playerId)?.history.find((x) => x.week === week),
    )

  const riders: WhatIfRider[] = entered.map(({ s, h }) => {
    const ride = rides.find((r) => r.playerId === s.playerId)
    const base0 = {
      playerId: s.playerId,
      livesNow: s.livesRemaining,
      outcome: h!.outcome,
      consumedLife: h!.consumedLife,
      ifWin: null,
      ifLose: null,
      ifTie: null,
      holding: null,
    }
    if (!ride) {
      return {
        ...base0,
        pickState: sealed.has(`${s.playerId}:${week}`) ? ('hidden' as const) : ('missing' as const),
        teamId: null,
        gameId: null,
      }
    }
    const g = ride.game
    const out: WhatIfRider = {
      ...base0,
      pickState: 'visible',
      teamId: ride.teamId,
      gameId: g.id,
    }
    const f = forced.get(g.id)
    if (f) {
      for (const [key, res] of [
        ['ifWin', 'win'],
        ['ifLose', 'loss'],
        ['ifTie', 'tie'],
      ] as const) {
        out[key] = verdictIn(f.get(sideFor(res, g, ride.teamId)), s.playerId)
      }
      const lead = stateOf(g, now) === 'in_progress' ? leaderOf(g) : null
      if (lead) {
        const result = pickResultFor(lead, g, ride.teamId)
        const v = verdictIn(f.get(lead), s.playerId)
        if (v) out.holding = { ...v, result }
      }
    } else if (stateOf(g, now) === 'final' && h) {
      const v = verdictOf(h)
      if (v) {
        out.holding = {
          ...v,
          result: h.outcome === 'win' ? 'win' : h.outcome === 'tie' ? 'tie' : 'loss',
        }
      }
    }
    return out
  })

  const games: WhatIfGame[] = [...new Map(rides.map((r) => [r.game.id, r.game])).values()]
    .sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt))
    .map((g) => ({
      gameId: g.id,
      homeTeamId: g.homeTeamId,
      awayTeamId: g.awayTeamId,
      kickoffAt: g.kickoffAt,
      state: stateOf(g, now),
      homeScore: g.homeScore,
      awayScore: g.awayScore,
      riders: rides
        .filter((r) => r.game.id === g.id)
        .map((r) => ({ playerId: r.playerId, teamId: r.teamId })),
    }))

  const pendingCount = entered.filter((x) => x.h!.outcome === 'pending').length

  // League outcomes. Every open game must be decidable (a postponed game has no scenario).
  const open = openIds.map((id) => byId.get(id)!)
  let ifScoresHold: WhatIfScenario | null = null
  let scenarios: WhatIfScenario[] | null = null
  const sealedAny = riders.some((r) => r.pickState === 'hidden')
  const scenariosOmitted: WeekProjection['scenariosOmitted'] =
    open.length === 0
      ? 'none-open'
      : !openIds.every(decidable)
        ? 'postponed-game'
        : sealedAny
          ? 'sealed-pick'
          : open.length > MAX_SCENARIO_GAMES
            ? 'too-many-games'
            : null
  if (open.length > 0 && openIds.every(decidable) && !sealedAny) {
    const hold: Record<string, SideResult> = {}
    let holdable = true
    for (const g of open) {
      const lead = stateOf(g, now) === 'in_progress' ? leaderOf(g) : null
      if (lead) hold[g.id] = lead
      else holdable = false
    }
    const run = (results: Record<string, SideResult>) => {
      const hypo = withResults(snapshot, all, results)
      return scenarioFrom(evaluateSeason(hypo, { now }), hypo.games, week, results)
    }
    if (holdable) ifScoresHold = run(hold)
    if (open.length <= MAX_SCENARIO_GAMES) {
      scenarios = []
      for (let mask = 0; mask < 1 << open.length; mask++) {
        const results: Record<string, SideResult> = {}
        open.forEach((g, i) => (results[g.id] = mask & (1 << i) ? 'away' : 'home'))
        scenarios.push(run(results))
      }
    }
  }

  return {
    week,
    phase,
    pendingCount,
    atStake: phase === 'locked' && pendingCount > 0,
    riders,
    games,
    ifScoresHold,
    scenarios,
    scenariosOmitted,
  }
}

/**
 * Who picked which side of which game, for marking the slate. Reads each
 * player's engine history; picks sealed before the deadline are never named.
 * Players who were already out that week are not counted.
 */
export function ridersByGame(
  evaluation: SeasonEvaluation,
  week: number,
  hidden: { playerId: string; week: number }[],
): Map<string, { teamId: string; playerIds: string[] }[]> {
  const sealed = new Set(hidden.map((h) => `${h.playerId}:${h.week}`))
  const out = new Map<string, Map<string, string[]>>()
  for (const s of evaluation.standings) {
    if (sealed.has(`${s.playerId}:${week}`)) continue
    const h = s.history.find((x) => x.week === week)
    if (!h || !h.pick || !h.game || h.outcome === 'not_required') continue
    const sides = out.get(h.game.id) ?? new Map<string, string[]>()
    sides.set(h.pick.teamId, [...(sides.get(h.pick.teamId) ?? []), s.playerId])
    out.set(h.game.id, sides)
  }
  return new Map(
    [...out].map(([gameId, sides]) => [
      gameId,
      [...sides].map(([teamId, playerIds]) => ({ teamId, playerIds })),
    ]),
  )
}
