import { beforeEach, describe, expect, it, vi } from 'vitest'
import { evaluateSeason, findStanding, SeasonSnapshotSchema, type NFLGame } from '@/domain'
import fixture from './fixtures/demo-season.json'
import type { EspnClient } from '../nfl/espnClient'
import { createDemoNFLProvider } from './repositories'
import { DemoStore } from './store'

/**
 * Live-score sync in demo mode. Two starting points matter:
 *   - an established league whose schedule already came from the provider
 *     (what the app ships), where syncing only moves scores; and
 *   - a league still on a placeholder schedule, where the first sync replaces
 *     the slate and must re-link picks to the real games.
 */

const SEASON = 2026
const WEEK = 1
const OBSERVED = new Date('2026-09-13T21:00:00.000Z')
const base = () => SeasonSnapshotSchema.parse(fixture)

/** The real week 1 games the seeded picks depend on. */
const realWeek1 = () => base().games.filter((g) => g.week === WEEK)
/** Derived, so adding a player to the league does not break these tests. */
const week1PickCount = () => base().picks.filter((p) => p.week === WEEK).length
const playersOn = (teamId: string) =>
  base()
    .picks.filter((p) => p.week === WEEK && p.teamId === teamId)
    .map((p) => {
      const name = base().profiles.find((pr) => pr.playerId === p.playerId)?.displayName
      return `${name} (${teamId})`
    })

function withScores(games: NFLGame[], edits: Record<string, Partial<NFLGame>>): NFLGame[] {
  return games.map((g) => (edits[g.id] ? { ...g, ...edits[g.id] } : g))
}

function harness(
  games: NFLGame[],
  snapshot = base(),
  liveDetail: Record<string, string> = {},
  storage: Storage | null = null,
) {
  const store = new DemoStore(snapshot, storage)
  const espn: EspnClient = {
    fetchWeek: vi.fn(async () => ({
      seasonYear: SEASON,
      week: {
        seasonYear: SEASON,
        week: WEEK,
        label: 'Week 1',
        byeTeamIds: [],
        source: 'provider' as const,
      },
      games,
      skipped: 0,
      liveDetail,
      lines: {},
    })),
  }
  const ctx = {
    store,
    clock: { now: () => OBSERVED, isPinned: () => true },
    viewer: () => ({ playerId: 'zac-harlan', isCommissioner: true }),
    assetBase: '/',
  }
  return { store, provider: createDemoNFLProvider(ctx, espn), espn }
}

describe('demo live-score sync — established league (ships with the real schedule)', () => {
  let h: ReturnType<typeof harness>
  beforeEach(() => {
    h = harness(realWeek1())
  })

  it('adds nothing and changes nothing when the provider repeats what we hold', async () => {
    const r = await h.provider.syncResults!(SEASON, WEEK)
    expect(r.created).toBe(0)
    expect(r.changed).toBe(0)
    expect(r.relinkedPicks).toBe(0)
    expect(r.orphanedPicks).toEqual([])
    expect(r.skipped).toBe(realWeek1().length)
  })

  it('applies live scores and finals, then is idempotent on a repeat sync', async () => {
    const live = withScores(realWeek1(), {
      '2026-w01-NO-at-DET': { status: 'in_progress', homeScore: 14, awayScore: 10 },
      '2026-w01-ARI-at-LAC': {
        status: 'final',
        homeScore: 27,
        awayScore: 20,
        winnerTeamId: 'LAC',
      },
    })
    const scored = harness(live)
    const first = await scored.provider.syncResults!(SEASON, WEEK)
    expect(first.changed).toBe(2)

    expect(scored.store.snapshot().games.find((g) => g.id === '2026-w01-ARI-at-LAC')).toMatchObject(
      {
        status: 'final',
        winnerTeamId: 'LAC',
        resultVersion: 1,
      },
    )

    // All three Chargers backers survive; the Lions game is still pending.
    const ev = evaluateSeason(scored.store.snapshot(), { now: OBSERVED })
    for (const id of ['zac-harlan', 'nate-adams', 'stacey-markendorff']) {
      expect(findStanding(ev, id)?.livesRemaining, id).toBe(3)
      expect(findStanding(ev, id)?.currentOutcome, id).toBe('win')
    }
    expect(findStanding(ev, 'dave-johnson')?.currentOutcome).toBe('pending')

    const second = await scored.provider.syncResults!(SEASON, WEEK)
    expect(second.changed).toBe(0)
    expect(second.skipped).toBe(live.length)
    expect(
      scored.store.snapshot().games.find((g) => g.id === '2026-w01-ARI-at-LAC')?.resultVersion,
    ).toBe(1)
  })

  /**
   * Where a game is up to is display detail, not a result: it moves every few
   * seconds, so it rides back on the summary and is never written to a game.
   */
  it('hands back the live clock without storing it on the game', async () => {
    const live = withScores(realWeek1(), {
      '2026-w01-NO-at-DET': { status: 'in_progress', homeScore: 14, awayScore: 10 },
    })
    const scored = harness(live, base(), { '2026-w01-NO-at-DET': '3rd 5:21' })
    const r = await scored.provider.syncResults!(SEASON, WEEK)

    expect(r.liveDetail).toEqual({ '2026-w01-NO-at-DET': '3rd 5:21' })
    const stored = scored.store.snapshot().games.find((g) => g.id === '2026-w01-NO-at-DET')
    expect(stored).toMatchObject({ status: 'in_progress', homeScore: 14, awayScore: 10 })
    expect(JSON.stringify(stored)).not.toContain('5:21')
  })

  /**
   * The league page polls itself while games are on. Auditing a poll that
   * changed nothing would bury the real entries by Sunday evening.
   */
  it('records an audit entry only when the sync actually changed something', async () => {
    const before = h.store.get().audit.length
    await h.provider.syncResults!(SEASON, WEEK)
    expect(h.store.get().audit.length, 'a no-op poll writes nothing').toBe(before)

    const scored = harness(
      withScores(realWeek1(), {
        '2026-w01-NO-at-DET': { status: 'in_progress', homeScore: 7, awayScore: 0 },
      }),
    )
    const was = scored.store.get().audit.length
    await scored.provider.syncResults!(SEASON, WEEK)
    expect(scored.store.get().audit.length).toBe(was + 1)
  })

  it('costs a life when a picked team loses, without touching anyone else', async () => {
    const live = withScores(realWeek1(), {
      '2026-w01-NO-at-DET': { status: 'final', homeScore: 13, awayScore: 27, winnerTeamId: 'NO' },
    })
    const scored = harness(live)
    await scored.provider.syncResults!(SEASON, WEEK)
    const ev = evaluateSeason(scored.store.snapshot(), { now: OBSERVED })
    // Dave Johnson and James Parker both rode the Lions.
    expect(findStanding(ev, 'dave-johnson')?.livesRemaining).toBe(2)
    expect(findStanding(ev, 'james-parker')?.livesRemaining).toBe(2)
    expect(findStanding(ev, 'sheila-acker')?.livesRemaining).toBe(3)
  })

  it('never overwrites a result the commissioner entered by hand', async () => {
    h.store.update((d) => {
      const g = d.snapshot.games.find((x) => x.id === '2026-w01-ARI-at-LAC')!
      Object.assign(g, {
        status: 'final',
        homeScore: 30,
        awayScore: 3,
        winnerTeamId: 'LAC',
        resultSource: 'commissioner',
        resultVersion: 5,
      })
    })
    const contradicting = withScores(realWeek1(), {
      '2026-w01-ARI-at-LAC': { status: 'final', homeScore: 10, awayScore: 24, winnerTeamId: 'ARI' },
    })
    const provider = harness(contradicting, h.store.snapshot()).provider
    // Point the new provider at the same store as the edit above.
    const same = createDemoNFLProvider(
      {
        store: h.store,
        clock: { now: () => OBSERVED },
        viewer: () => ({ playerId: 'zac-harlan', isCommissioner: true }),
        assetBase: '/',
      },
      {
        fetchWeek: async () => ({
          seasonYear: SEASON,
          week: {
            seasonYear: SEASON,
            week: WEEK,
            label: 'Week 1',
            byeTeamIds: [],
            source: 'provider' as const,
          },
          games: contradicting,
          skipped: 0,
          liveDetail: {},
          lines: {},
        }),
      },
    )
    void provider
    await same.syncResults!(SEASON, WEEK)
    const g = h.store.snapshot().games.find((x) => x.id === '2026-w01-ARI-at-LAC')!
    expect(g.winnerTeamId, 'commissioner result must win').toBe('LAC')
    expect(g.homeScore).toBe(30)
  })

  it('surfaces provider failures without corrupting the schedule', async () => {
    h.espn.fetchWeek = vi.fn(async () => {
      throw new Error('offline')
    })
    const before = h.store.snapshot().games.filter((g) => g.week === WEEK).length
    await expect(h.provider.syncResults!(SEASON, WEEK)).rejects.toThrow(/offline/)
    expect(h.store.snapshot().games.filter((g) => g.week === WEEK)).toHaveLength(before)
  })
})

describe('demo live-score sync — league still on a placeholder schedule', () => {
  /** A league seeded before the real fixtures were available. */
  function placeholderSnapshot() {
    const snap = base()
    snap.weeks = snap.weeks.map((w) => (w.week === WEEK ? { ...w, source: 'synthetic' } : w))
    // Replace week 1 with invented matchups carrying different ids.
    snap.games = [
      ...snap.games.filter((g) => g.week !== WEEK),
      ...realWeek1().map((g, i) => ({
        ...g,
        id: `placeholder-${i}`,
        kickoffAt: '2026-09-13T17:00:00.000Z',
      })),
    ]
    snap.picks = snap.picks.map((p) =>
      p.week === WEEK ? { ...p, gameId: `placeholder-stale-${p.playerId}` } : p,
    )
    return snap
  }

  it('replaces the placeholder slate and re-links every pick to the real game', async () => {
    const h = harness(realWeek1(), placeholderSnapshot())
    expect(h.store.snapshot().weeks.find((w) => w.week === WEEK)?.source).toBe('synthetic')

    const r = await h.provider.syncResults!(SEASON, WEEK)
    expect(r.created).toBe(realWeek1().length)
    expect(r.relinkedPicks).toBe(week1PickCount())
    expect(r.orphanedPicks).toEqual([])

    const snap = h.store.snapshot()
    expect(snap.weeks.find((w) => w.week === WEEK)?.source).toBe('provider')
    const ids = new Set(snap.games.filter((g) => g.week === WEEK).map((g) => g.id))
    expect(ids.has('placeholder-0')).toBe(false)
    for (const pick of snap.picks.filter((p) => p.week === WEEK)) {
      expect(ids.has(pick.gameId), `${pick.playerId} -> ${pick.gameId}`).toBe(true)
    }
    expect(snap.picks.find((p) => p.playerId === 'maya-israel')?.gameId).toBe('2026-w01-CLE-at-JAX')
  })

  it('reports a pick whose team is absent from the provider slate instead of dropping it', async () => {
    const partial = realWeek1().filter((g) => g.homeTeamId !== 'SEA' && g.awayTeamId !== 'SEA')
    const h = harness(partial, placeholderSnapshot())
    const r = await h.provider.syncResults!(SEASON, WEEK)
    // Everyone riding the Seahawks is reported, not silently dropped.
    expect(r.orphanedPicks.sort()).toEqual(playersOn('SEA').sort())
  })
})

describe('demo saved state survives a schedule replace that orphans a pick', () => {
  function memoryStorage(): Storage {
    const m = new Map<string, string>()
    return {
      get length() {
        return m.size
      },
      clear: () => m.clear(),
      getItem: (k) => m.get(k) ?? null,
      key: (i) => [...m.keys()][i] ?? null,
      removeItem: (k) => void m.delete(k),
      setItem: (k, v) => void m.set(k, v),
    }
  }

  it('reloads the saved state instead of reseeding when a pick keeps a gameId that no longer exists', async () => {
    const storage = memoryStorage()
    const partial = realWeek1().filter((g) => g.homeTeamId !== 'SEA' && g.awayTeamId !== 'SEA')
    const placeholder = base()
    placeholder.weeks = placeholder.weeks.map((w) =>
      w.week === WEEK ? { ...w, source: 'synthetic' } : w,
    )
    const h = harness(partial, placeholder, {}, storage)
    const r = await h.provider.syncResults!(SEASON, WEEK)
    expect(r.orphanedPicks.length).toBeGreaterThan(0)

    // The orphaned pick still names a game the snapshot no longer holds.
    const snap = h.store.snapshot()
    const gameIds = new Set(snap.games.map((g) => g.id))
    expect(snap.picks.some((p) => p.week === WEEK && !gameIds.has(p.gameId))).toBe(true)

    // A fresh load from the same storage keeps the saved state, not a reseed.
    const reloaded = new DemoStore(base(), storage)
    expect(reloaded.snapshot().weeks.find((w) => w.week === WEEK)?.source).toBe('provider')
    expect(reloaded.snapshot().games.filter((g) => g.week === WEEK)).toHaveLength(partial.length)
  })
})
