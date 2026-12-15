import { describe, expect, it } from 'vitest'
import { evaluateSeason } from './engine'
import { projectWeek, ridersByGame } from './whatIf'
import { kickoffFor, scenario } from '../testing/scenario'

const W = 5
const K = kickoffFor(W)
const LOCKED = new Date(new Date(K).getTime() - 2 * 60_000) // after the deadline, before kickoff
const LATER_K = kickoffFor(W, 4)
const PLAYING = new Date(new Date(K).getTime() + 60 * 60_000)

/** Weeks 5–6 so week 5 is not the season's last. */
const base = () => scenario().weeks(W, W + 1)

describe('projectWeek: before kickoff', () => {
  const snap = base()
    .players('ann', 'bob', 'cat')
    .game(W, 'GB', 'CHI')
    .game(W, 'DEN', 'KC', { kickoff: LATER_K })
    .pick('ann', W, 'GB')
    .pick('bob', W, 'GB')
    .pick('cat', W, 'KC')
    .build()
  const p = projectWeek(snap, { now: LOCKED })

  it('is at stake once picks are locked and games are pending', () => {
    expect(p.phase).toBe('locked')
    expect(p.atStake).toBe(true)
    expect(p.pendingCount).toBe(3)
    expect(p.games.map((g) => g.state)).toEqual(['not_started', 'not_started'])
  })

  it('says what each result would mean for each rider, from the engine', () => {
    const ann = p.riders.find((r) => r.playerId === 'ann')!
    expect(ann.ifWin).toEqual({ verdict: 'safe', livesAfter: 3 })
    expect(ann.ifLose).toEqual({ verdict: 'life_lost', livesAfter: 2 })
    expect(ann.ifTie).toEqual({ verdict: 'life_lost', livesAfter: 2 })
    expect(ann.holding).toBeNull()
    const cat = p.riders.find((r) => r.playerId === 'cat')!
    expect(cat.teamId).toBe('KC')
    expect(cat.ifWin?.verdict).toBe('safe')
  })

  it('lists every home/away combination of the open games and no "holding" answer', () => {
    expect(p.ifScoresHold).toBeNull()
    expect(p.scenarios).toHaveLength(4)
    for (const s of p.scenarios!) expect(s.settled).toBe(true)
  })

  it('is not at stake before the deadline, when picks are still sealed', () => {
    const early = projectWeek(snap, { now: new Date(new Date(K).getTime() - 3 * 3_600_000) })
    expect(early.atStake).toBe(false)
  })

  it('does not change the snapshot it is given', () => {
    const copy = structuredClone(snap)
    projectWeek(snap, { now: LOCKED })
    expect(snap).toEqual(copy)
  })
})

describe('projectWeek: a last life', () => {
  it('a loss eliminates a player on one life; a win keeps them', () => {
    const snap = base()
      .player('ann', { livesOverride: 1 })
      .player('bob')
      .game(W, 'GB', 'CHI')
      .pick('ann', W, 'GB')
      .pick('bob', W, 'CHI')
      .build()
    const p = projectWeek(snap, { now: LOCKED })
    const ann = p.riders.find((r) => r.playerId === 'ann')!
    expect(ann.ifLose?.verdict).toBe('eliminated')
    expect(ann.ifLose?.livesAfter).toBe(0)
    expect(ann.ifWin?.verdict).toBe('safe')
    const greenBayWins = p.scenarios!.find((s) => Object.values(s.results)[0] === 'home')!
    expect(greenBayWins.eliminatedIds).toEqual([])
    expect(greenBayWins.remainingIds.sort()).toEqual(['ann', 'bob'])
    const chicagoWins = p.scenarios!.find((s) => Object.values(s.results)[0] === 'away')!
    expect(chicagoWins.eliminatedIds).toEqual(['ann'])
  })
})

describe('projectWeek: scores in progress', () => {
  const snap = (score: [number, number]) =>
    base()
      .player('ann', { livesOverride: 1 })
      .players('bob')
      .game(W, 'GB', 'CHI', { status: 'in_progress', score })
      .pick('ann', W, 'GB')
      .pick('bob', W, 'CHI')
      .build()

  it('treats the leader as the winner if the score holds', () => {
    const p = projectWeek(snap([20, 10]), { now: PLAYING })
    expect(p.games[0]?.state).toBe('in_progress')
    const ann = p.riders.find((r) => r.playerId === 'ann')!
    const bob = p.riders.find((r) => r.playerId === 'bob')!
    expect(ann.holding).toMatchObject({ result: 'win', verdict: 'safe' })
    expect(bob.holding).toMatchObject({ result: 'loss', verdict: 'life_lost', livesAfter: 2 })
    expect(p.ifScoresHold?.remainingIds.sort()).toEqual(['ann', 'bob'])
    expect(p.ifScoresHold?.eliminatedIds).toEqual([])
  })

  it('a trailing player on a last life would be eliminated if it holds', () => {
    const p = projectWeek(snap([10, 20]), { now: PLAYING })
    expect(p.riders.find((r) => r.playerId === 'ann')!.holding).toMatchObject({
      result: 'loss',
      verdict: 'eliminated',
    })
    // bob wins, ann is out: bob is the last one standing.
    expect(p.ifScoresHold).toMatchObject({ eliminatedIds: ['ann'], championIds: ['bob'] })
  })

  it('a level game is a tie, which costs a life', () => {
    const p = projectWeek(snap([14, 14]), { now: PLAYING })
    expect(p.riders.find((r) => r.playerId === 'bob')!.holding).toMatchObject({
      result: 'tie',
      verdict: 'life_lost',
    })
  })

  it('a tie costs nothing when the league says so', () => {
    const s = base()
      .withSettings({ tieCountsAsMiss: false })
      .players('ann')
      .game(W, 'GB', 'CHI', { status: 'in_progress', score: [7, 7] })
      .pick('ann', W, 'GB')
      .build()
    const p = projectWeek(s, { now: PLAYING })
    expect(p.riders[0]?.holding).toMatchObject({ result: 'tie', verdict: 'safe' })
  })

  it('a game under way without a score has scenarios but no holding answer', () => {
    const s = base()
      .players('ann')
      .game(W, 'GB', 'CHI', { status: 'in_progress' })
      .pick('ann', W, 'GB')
      .build()
    const p = projectWeek(s, { now: PLAYING })
    expect(p.riders[0]?.holding).toBeNull()
    expect(p.ifScoresHold).toBeNull()
    expect(p.scenarios).toHaveLength(2)
  })

  it('a game past kickoff the provider has not reported is under way, not scheduled', () => {
    const s = base().players('ann').game(W, 'GB', 'CHI').pick('ann', W, 'GB').build()
    expect(projectWeek(s, { now: PLAYING }).games[0]?.state).toBe('in_progress')
  })

  it('a finished game reports what it did mean', () => {
    const s = base()
      .players('ann', 'bob')
      .game(W, 'GB', 'CHI', { final: 'CHI' })
      .game(W, 'DEN', 'KC', { kickoff: LATER_K })
      .pick('ann', W, 'GB')
      .pick('bob', W, 'DEN')
      .build()
    const p = projectWeek(s, { now: PLAYING })
    expect(p.riders.find((r) => r.playerId === 'ann')!.holding).toMatchObject({
      result: 'loss',
      verdict: 'life_lost',
    })
    expect(p.pendingCount).toBe(1)
    expect(p.scenarios).toHaveLength(2)
  })
})

describe('projectWeek: odd cases', () => {
  it('a cancelled game voids the pick: nothing at stake, no scenario', () => {
    const s = base()
      .players('ann', 'bob')
      .game(W, 'GB', 'CHI', { status: 'cancelled' })
      .game(W, 'DEN', 'KC')
      .pick('ann', W, 'GB')
      .pick('bob', W, 'DEN')
      .build()
    const p = projectWeek(s, { now: LOCKED })
    expect(p.games.find((g) => g.riders[0]?.playerId === 'ann')?.state).toBe('cancelled')
    expect(p.riders.find((r) => r.playerId === 'ann')?.ifLose).toBeNull()
    // Only bob's game is open.
    expect(p.pendingCount).toBe(1)
    expect(p.scenarios).toHaveLength(2)
  })

  it('a postponed game has no scenarios', () => {
    const s = base()
      .players('ann')
      .game(W, 'GB', 'CHI', { status: 'postponed' })
      .pick('ann', W, 'GB')
      .build()
    const p = projectWeek(s, { now: LOCKED })
    expect(p.games[0]?.state).toBe('postponed')
    expect(p.scenarios).toBeNull()
    expect(p.ifScoresHold).toBeNull()
  })

  it('a missing pick has already cost a life and carries no scenario', () => {
    const s = base().players('ann', 'bob').game(W, 'GB', 'CHI').pick('ann', W, 'GB').build()
    const p = projectWeek(s, { now: LOCKED })
    const bob = p.riders.find((r) => r.playerId === 'bob')!
    expect(bob.pickState).toBe('missing')
    expect(bob.livesNow).toBe(2)
    expect(bob.ifLose).toBeNull()
    expect(p.pendingCount).toBe(1)
  })

  it('a sealed pick is never read and blocks league outcomes', () => {
    const s = base().players('ann', 'bob').game(W, 'GB', 'CHI').pick('ann', W, 'GB').build()
    s.hiddenPicks = [{ playerId: 'bob', week: W }]
    const p = projectWeek(s, { now: LOCKED })
    const bob = p.riders.find((r) => r.playerId === 'bob')!
    expect(bob).toMatchObject({ pickState: 'hidden', teamId: null, ifWin: null })
    expect(p.games[0]?.riders.map((r) => r.playerId)).toEqual(['ann'])
    expect(p.scenarios).toBeNull()
    expect(p.pendingCount).toBe(2)
  })

  it('too many open games to list: riders still answered, league outcomes not', () => {
    let b = base().players('a', 'b', 'c', 'd', 'e')
    const picks: [string, string, string][] = [
      ['a', 'GB', 'CHI'],
      ['b', 'DEN', 'KC'],
      ['c', 'DAL', 'PHI'],
      ['d', 'NE', 'NYJ'],
      ['e', 'SF', 'SEA'],
    ]
    for (const [pl, home, away] of picks) b = b.game(W, home, away).pick(pl, W, home)
    const p = projectWeek(b.build(), { now: LOCKED })
    expect(p.scenarios).toBeNull()
    expect(p.riders.every((r) => r.ifLose?.verdict === 'life_lost')).toBe(true)
  })

  it('the engine, not this module, decides: it matches a full evaluation of the same result', () => {
    const open = base()
      .players('ann', 'bob')
      .game(W, 'GB', 'CHI')
      .pick('ann', W, 'GB')
      .pick('bob', W, 'CHI')
      .build()
    const done = base()
      .players('ann', 'bob')
      .game(W, 'GB', 'CHI', { final: 'CHI' })
      .pick('ann', W, 'GB')
      .pick('bob', W, 'CHI')
      .build()
    const real = evaluateSeason(done, { now: PLAYING })
    const p = projectWeek(open, { now: LOCKED })
    const chicago = p.scenarios!.find((s) => Object.values(s.results)[0] === 'away')!
    expect(chicago.remainingIds).toEqual(
      real.standings.filter((s) => s.status === 'alive').map((s) => s.playerId),
    )
    expect(p.riders.find((r) => r.playerId === 'ann')!.ifLose?.livesAfter).toBe(
      real.standings.find((s) => s.playerId === 'ann')!.livesRemaining,
    )
  })
})

describe('projectWeek: league settings that change what a game means', () => {
  const cancelled = (policy: 'void' | 'miss') =>
    base()
      .withSettings({ cancelledGamePolicy: policy })
      .players('ann', 'bob')
      .game(W, 'GB', 'CHI', { status: 'cancelled' })
      .game(W, 'DEN', 'KC')
      .pick('ann', W, 'GB')
      .pick('bob', W, 'DEN')
      .build()

  it('a cancelled game is void under the default policy: no life lost', () => {
    const ann = projectWeek(cancelled('void'), { now: LOCKED }).riders.find(
      (r) => r.playerId === 'ann',
    )!
    expect(ann).toMatchObject({ outcome: 'void', consumedLife: false, livesNow: 3 })
  })

  it('a cancelled game counts as a missed pick when the league says so', () => {
    const p = projectWeek(cancelled('miss'), { now: LOCKED })
    const ann = p.riders.find((r) => r.playerId === 'ann')!
    expect(ann).toMatchObject({ outcome: 'missing', consumedLife: true, livesNow: 2 })
    expect(p.pendingCount).toBe(1)
    expect(p.scenarios).toHaveLength(2)
  })

  it('a missing pick costs nothing when the league does not count it', () => {
    const s = base()
      .withSettings({ missingPickCountsAsMiss: false })
      .players('ann', 'bob')
      .game(W, 'GB', 'CHI')
      .pick('ann', W, 'GB')
      .build()
    const bob = projectWeek(s, { now: LOCKED }).riders.find((r) => r.playerId === 'bob')!
    expect(bob).toMatchObject({ pickState: 'missing', consumedLife: false, livesNow: 3 })
  })
})

describe('projectWeek: nothing open', () => {
  it('agrees with evaluateSeason when every game is final', () => {
    const s = base()
      .players('ann', 'bob')
      .game(W, 'GB', 'CHI', { final: 'CHI' })
      .pick('ann', W, 'GB')
      .pick('bob', W, 'CHI')
      .build()
    const p = projectWeek(s, { now: PLAYING })
    const real = evaluateSeason(s, { now: PLAYING })
    expect(p.pendingCount).toBe(0)
    expect(p.atStake).toBe(false)
    expect(p.scenarios).toBeNull()
    for (const r of p.riders) {
      const st = real.standings.find((x) => x.playerId === r.playerId)!
      expect(r.holding?.livesAfter ?? r.livesNow).toBe(st.livesRemaining)
    }
  })
})

describe('projectWeek: everyone left loses at once', () => {
  const build = (policy: 'play-it-out' | 'co-champions' | 'commissioner-decides') =>
    base()
      .withSettings({ simultaneousEliminationPolicy: policy })
      .player('ann', { livesOverride: 1 })
      .player('bob', { livesOverride: 1 })
      .game(W, 'GB', 'CHI', { status: 'in_progress', score: [3, 10] })
      .game(W, 'DEN', 'KC', { status: 'in_progress', score: [0, 7] })
      .pick('ann', W, 'GB')
      .pick('bob', W, 'DEN')
      .build()

  it('play-it-out: nobody goes out, both play on', () => {
    const p = projectWeek(build('play-it-out'), { now: PLAYING })
    expect(p.ifScoresHold).toMatchObject({
      eliminatedIds: [],
      reprievedIds: expect.arrayContaining(['ann', 'bob']),
      championIds: [],
    })
    expect(p.ifScoresHold?.remainingIds.sort()).toEqual(['ann', 'bob'])
    expect(p.riders[0]?.holding?.verdict).toBe('eliminated')
  })

  it('co-champions: both are crowned', () => {
    const p = projectWeek(build('co-champions'), { now: PLAYING })
    expect(p.ifScoresHold?.championIds.sort()).toEqual(['ann', 'bob'])
  })

  it('commissioner decision: both are finalists', () => {
    const p = projectWeek(build('commissioner-decides'), { now: PLAYING })
    expect(p.ifScoresHold?.championIds).toEqual([])
    expect(p.ifScoresHold?.finalistIds.sort()).toEqual(['ann', 'bob'])
  })
})

describe('projectWeek: the last week', () => {
  const last = () =>
    scenario().weeks(18, 18).withSettings({ simultaneousEliminationPolicy: 'play-it-out' })
  const k18 = kickoffFor(18)
  const lockedNow = new Date(new Date(k18).getTime() - 2 * 60_000)
  const playing = new Date(new Date(k18).getTime() + 3_600_000)

  it('lives left settle it before margin does', () => {
    const s = last()
      .player('ann')
      .player('bob', { livesOverride: 2 })
      .game(18, 'GB', 'CHI', { status: 'in_progress', score: [30, 3] })
      .game(18, 'DEN', 'KC', { status: 'in_progress', score: [10, 9] })
      .pick('ann', 18, 'GB')
      .pick('bob', 18, 'DEN')
      .build()
    const p = projectWeek(s, { now: playing })
    expect(p.ifScoresHold).toMatchObject({ tiebreak: 'lives', championIds: ['ann'] })
  })

  it('level on lives, the point margin decides, once the scores are known', () => {
    const s = last()
      .players('ann', 'bob')
      .game(18, 'GB', 'CHI', { status: 'in_progress', score: [30, 3] })
      .game(18, 'DEN', 'KC', { status: 'in_progress', score: [10, 9] })
      .pick('ann', 18, 'GB')
      .pick('bob', 18, 'DEN')
      .build()
    const p = projectWeek(s, { now: playing })
    expect(p.ifScoresHold).toMatchObject({ tiebreak: 'season-margin', championIds: ['ann'] })
  })

  it('level on lives and margin is a dead heat for the commissioner', () => {
    const s = last()
      .players('ann', 'bob')
      .game(18, 'GB', 'CHI', { status: 'in_progress', score: [10, 3] })
      .game(18, 'DEN', 'KC', { status: 'in_progress', score: [17, 10] })
      .pick('ann', 18, 'GB')
      .pick('bob', 18, 'DEN')
      .build()
    const p = projectWeek(s, { now: playing })
    expect(p.ifScoresHold).toMatchObject({ tiebreak: 'dead-heat', championIds: [] })
    expect(p.ifScoresHold?.finalistIds.sort()).toEqual(['ann', 'bob'])
  })

  it('before kickoff the margin is not known, so it is not claimed', () => {
    const s = last()
      .players('ann', 'bob')
      .game(18, 'GB', 'CHI')
      .game(18, 'DEN', 'KC')
      .pick('ann', 18, 'GB')
      .pick('bob', 18, 'DEN')
      .build()
    const p = projectWeek(s, { now: lockedNow })
    const both = p.scenarios!.find((x) => Object.values(x.results).every((r) => r === 'home'))!
    expect(both.tiebreak).toBe('margin-pending')
    const split = p.scenarios!.find((x) => x.championIds.length === 1)!
    expect(split.tiebreak).toBe('lives')
  })

  it('a score that contradicts a scenario is not used to invent its margin', () => {
    const s = last()
      .players('ann', 'bob')
      .game(18, 'GB', 'CHI', { status: 'in_progress', score: [30, 3] })
      .game(18, 'DEN', 'KC', { status: 'in_progress', score: [10, 9] })
      .pick('ann', 18, 'GB')
      .pick('bob', 18, 'DEN')
      .build()
    const p = projectWeek(s, { now: playing })
    const ids = p.games.map((g) => g.gameId)
    const gb = p.games.find((g) => g.homeTeamId === 'GB')!.gameId
    const den = p.games.find((g) => g.homeTeamId === 'DEN')!.gameId
    expect(ids).toHaveLength(2)
    // Both leaders lose: level on lives (two each). The leads they held (+27, +1)
    // are not results of that scenario, so no margin may be read from them.
    const bothLose = p.scenarios!.find(
      (x) => x.results[gb] === 'away' && x.results[den] === 'away',
    )!
    expect(bothLose.tiebreak).toBe('margin-pending')
    expect(bothLose.championIds).toEqual([])
    // Both leaders win: the scores agree with the result, so the margin is real.
    const bothWin = p.scenarios!.find((x) => x.results[gb] === 'home' && x.results[den] === 'home')!
    expect(bothWin.tiebreak).toBe('season-margin')
    expect(bothWin.championIds).toEqual(['ann'])
  })

  it('tiebreak step: final-week margin settles it when lives and season margin are level', () => {
    const s = scenario()
      .weeks(17, 18)
      .withSettings({ simultaneousEliminationPolicy: 'play-it-out' })
      .players('ann', 'bob')
      .game(17, 'GB', 'CHI', { final: 'GB', score: [20, 10] }) // ann +10
      .game(17, 'DEN', 'KC', { final: 'DEN', score: [16, 10] }) // bob +6
      .game(18, 'DAL', 'PHI', { status: 'in_progress', score: [13, 10] }) // ann +3: 13 in all
      .game(18, 'NE', 'NYJ', { status: 'in_progress', score: [17, 10] }) // bob +7: 13 in all
      .pick('ann', 17, 'GB')
      .pick('bob', 17, 'DEN')
      .pick('ann', 18, 'DAL')
      .pick('bob', 18, 'NE')
      .build()
    const now = new Date(new Date(kickoffFor(18)).getTime() + 3_600_000)
    const p = projectWeek(s, { now })
    expect(p.ifScoresHold).toMatchObject({
      tiebreak: 'final-week-margin',
      championIds: ['bob'],
    })
  })

  it('tiebreak step: a recorded commissioner decision is reported as such', () => {
    const s = last()
      .players('ann', 'bob')
      .game(18, 'GB', 'CHI', { status: 'in_progress', score: [10, 3] })
      .game(18, 'DEN', 'KC', { status: 'in_progress', score: [17, 10] })
      .pick('ann', 18, 'GB')
      .pick('bob', 18, 'DEN')
      .decide(['bob'])
      .build()
    const p = projectWeek(s, { now: playing })
    expect(p.ifScoresHold).toMatchObject({
      tiebreak: 'commissioner-decision',
      championIds: ['bob'],
    })
  })

  it('no tiebreak is reported when the week is not decided by one', () => {
    const s = last()
      .players('ann', 'bob')
      .game(18, 'GB', 'CHI', { status: 'in_progress', score: [30, 3] })
      .game(18, 'DEN', 'KC', { status: 'in_progress', score: [3, 10] })
      .pick('ann', 18, 'GB')
      .pick('bob', 18, 'DEN')
      .build()
    // bob loses a life, ann does not: both are alive in the last week, so it is
    // still the tiebreak (lives), never a bare last-one-standing.
    expect(projectWeek(s, { now: playing }).ifScoresHold?.tiebreak).toBe('lives')
    const early = base()
      .players('ann', 'bob')
      .game(W, 'GB', 'CHI', { status: 'in_progress', score: [30, 3] })
      .game(W, 'DEN', 'KC', { status: 'in_progress', score: [3, 10] })
      .pick('ann', W, 'GB')
      .pick('bob', W, 'DEN')
      .build()
    expect(projectWeek(early, { now: PLAYING }).ifScoresHold?.tiebreak).toBeNull()
  })
})

describe('projectWeek: a margin that does not exist yet', () => {
  // Week 17 is final with different margins (ann +10, bob +1). Week 18 has not been
  // played, so the engine, counting a missing score as 0, would crown ann on week 17.
  const snap = () =>
    scenario()
      .weeks(17, 18)
      .withSettings({ simultaneousEliminationPolicy: 'play-it-out' })
      .players('ann', 'bob')
      .game(17, 'GB', 'CHI', { final: 'GB', score: [20, 10] })
      .game(17, 'DEN', 'KC', { final: 'DEN', score: [11, 10] })
      .game(18, 'DAL', 'PHI')
      .game(18, 'NE', 'NYJ')
      .pick('ann', 17, 'GB')
      .pick('bob', 17, 'DEN')
      .pick('ann', 18, 'DAL')
      .pick('bob', 18, 'NE')
      .build()
  const locked = new Date(new Date(kickoffFor(18)).getTime() - 2 * 60_000)

  it('names no champion, and says who it is between', () => {
    const p = projectWeek(snap(), { now: locked })
    const both = p.scenarios!.find((x) => Object.values(x.results).every((r) => r === 'home'))!
    expect(both.tiebreak).toBe('margin-pending')
    expect(both.championIds).toEqual([])
    expect(both.finalistIds).toEqual([])
    expect([...both.undecidedIds].sort()).toEqual(['ann', 'bob'])
  })

  it('the engine on the same snapshot does crown ann on the missing margin (why this matters)', () => {
    const hypo = snap()
    hypo.games = hypo.games.map((g) =>
      g.week === 18 ? { ...g, status: 'final' as const, winnerTeamId: g.homeTeamId } : g,
    )
    expect(evaluateSeason(hypo, { now: locked }).championIds).toEqual(['ann'])
  })

  it('a lives decision is still a decision, with nobody undecided', () => {
    const s = scenario()
      .weeks(17, 18)
      .withSettings({ simultaneousEliminationPolicy: 'play-it-out' })
      .player('ann')
      .player('bob', { livesOverride: 2 })
      .game(17, 'GB', 'CHI', { final: 'GB', score: [20, 10] })
      .game(17, 'DEN', 'KC', { final: 'DEN', score: [11, 10] })
      .game(18, 'DAL', 'PHI')
      .game(18, 'NE', 'NYJ')
      .pick('ann', 17, 'GB')
      .pick('bob', 17, 'DEN')
      .pick('ann', 18, 'DAL')
      .pick('bob', 18, 'NE')
      .build()
    const p = projectWeek(s, { now: locked })
    const both = p.scenarios!.find((x) => Object.values(x.results).every((r) => r === 'home'))!
    expect(both.tiebreak).toBe('lives')
    expect(both.championIds).toEqual(['ann'])
    expect(both.undecidedIds).toEqual([])
  })

  it('names as undecided only the players level on lives, not one with fewer', () => {
    const s = scenario()
      .weeks(17, 18)
      .withSettings({ simultaneousEliminationPolicy: 'play-it-out' })
      .player('ann', { livesOverride: 2 })
      .player('bob')
      .player('cat')
      .game(17, 'GB', 'CHI', { final: 'GB', score: [20, 10] })
      .game(17, 'DEN', 'KC', { final: 'DEN', score: [11, 10] })
      .game(17, 'LAR', 'SEA', { final: 'LAR', score: [13, 10] })
      .game(18, 'DAL', 'PHI')
      .game(18, 'NE', 'NYJ')
      .game(18, 'MIA', 'BUF')
      .pick('ann', 17, 'GB')
      .pick('bob', 17, 'DEN')
      .pick('cat', 17, 'LAR')
      .pick('ann', 18, 'DAL')
      .pick('bob', 18, 'NE')
      .pick('cat', 18, 'MIA')
      .build()
    const p = projectWeek(s, { now: locked })
    const all = p.scenarios!.find((x) => Object.values(x.results).every((r) => r === 'home'))!
    expect(all.tiebreak).toBe('margin-pending')
    expect(all.championIds).toEqual([])
    expect([...all.undecidedIds].sort()).toEqual(['bob', 'cat'])
  })

  it('does not wait on the unscored game of a player with fewer lives', () => {
    const s = scenario()
      .weeks(17, 18)
      .withSettings({ simultaneousEliminationPolicy: 'play-it-out' })
      .player('ann', { livesOverride: 2 })
      .player('bob')
      .player('cat')
      .game(17, 'GB', 'CHI', { final: 'GB', score: [20, 10] })
      .game(17, 'DEN', 'KC', { final: 'DEN', score: [11, 10] })
      .game(17, 'LAR', 'SEA', { final: 'LAR', score: [13, 10] })
      .game(18, 'DAL', 'PHI')
      .game(18, 'NE', 'NYJ', { final: 'NE', score: [20, 10] })
      .game(18, 'MIA', 'BUF', { final: 'MIA', score: [13, 10] })
      .pick('ann', 17, 'GB')
      .pick('bob', 17, 'DEN')
      .pick('cat', 17, 'LAR')
      .pick('ann', 18, 'DAL')
      .pick('bob', 18, 'NE')
      .pick('cat', 18, 'MIA')
      .build()
    const p = projectWeek(s, { now: locked })
    const all = p.scenarios!.find((x) => Object.values(x.results).every((r) => r === 'home'))!
    // Bob and Cat are level on lives and both their games are scored: the margin is
    // known, whatever Ann's open game does.
    expect(all.tiebreak).not.toBe('margin-pending')
    expect(all.undecidedIds).toEqual([])
    expect(all.championIds).toHaveLength(1)
  })

  it('says why the scenario list is missing', () => {
    const sealed = base().players('ann', 'bob').game(W, 'GB', 'CHI').pick('ann', W, 'GB').build()
    sealed.hiddenPicks = [{ playerId: 'bob', week: W }]
    expect(projectWeek(sealed, { now: LOCKED }).scenariosOmitted).toBe('sealed-pick')
    const postponed = base()
      .players('ann')
      .game(W, 'GB', 'CHI', { status: 'postponed' })
      .pick('ann', W, 'GB')
      .build()
    expect(projectWeek(postponed, { now: LOCKED }).scenariosOmitted).toBe('postponed-game')
    expect(
      projectWeek(base().players('ann').game(W, 'GB', 'CHI').pick('ann', W, 'GB').build(), {
        now: LOCKED,
      }).scenariosOmitted,
    ).toBeNull()
  })
})

describe('ridersByGame', () => {
  it('names who rode each side and leaves sealed picks out', () => {
    const s = base()
      .players('ann', 'bob', 'cat')
      .game(W, 'GB', 'CHI')
      .pick('ann', W, 'GB')
      .pick('bob', W, 'GB')
      .pick('cat', W, 'CHI')
      .build()
    s.hiddenPicks = [{ playerId: 'cat', week: W }]
    const ev = evaluateSeason(s, { now: LOCKED })
    const m = ridersByGame(ev, W, s.hiddenPicks)
    expect([...m.values()]).toEqual([[{ teamId: 'GB', playerIds: ['ann', 'bob'] }]])
  })

  it('does not count a player who was already out that week', () => {
    const s = scenario()
      .weeks(W - 1, W + 1)
      .player('ann', { livesOverride: 1 })
      .players('bob', 'cat')
      .game(W - 1, 'DEN', 'KC', { final: 'KC', kickoff: kickoffFor(W - 1) })
      .game(W, 'GB', 'CHI')
      .pick('ann', W - 1, 'DEN')
      .pick('bob', W - 1, 'KC')
      .pick('cat', W - 1, 'KC')
      .pick('ann', W, 'GB')
      .pick('bob', W, 'GB')
      .pick('cat', W, 'GB')
      .build()
    const ev = evaluateSeason(s, { now: LOCKED })
    const m = ridersByGame(ev, W, [])
    expect([...m.values()].flat().flatMap((x) => x.playerIds)).toEqual(['bob', 'cat'])
  })
})
