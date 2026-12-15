import { describe, expect, it } from 'vitest'
import { SeasonSnapshotSchema, type NFLGame } from '@/domain'
import fixture from './fixtures/demo-season.json'
import { errorMessage, syncFailureText } from '@/lib/errors'
import type { EspnClient } from '../nfl/espnClient'
import { createDemoNFLProvider } from './repositories'
import { DemoStore, DEMO_STORAGE_KEY } from './store'

/**
 * ZT-12: every pick in a season snapshot points at a game in it. The schema
 * rejects a snapshot that breaks that, and the demo schedule writers refuse a
 * change that would break it, so a saved demo state is never reseeded for it.
 */

const SEASON = 2026
const WEEK = 1
const base = () => SeasonSnapshotSchema.parse(fixture)
const week1 = () => base().games.filter((g) => g.week === WEEK)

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

function harness(storage: Storage | null = null, snapshot = base()) {
  const store = new DemoStore(snapshot, storage)
  const espn: EspnClient = {
    fetchWeek: async () => {
      throw new Error('not used')
    },
  }
  const ctx = {
    store,
    clock: { now: () => new Date('2026-09-09T16:00:00.000Z'), isPinned: () => true },
    viewer: () => ({ playerId: 'commissioner', isCommissioner: true }),
    assetBase: '/',
  }
  return { store, provider: createDemoNFLProvider(ctx, espn) }
}

const everyPickHasItsGame = (s: ReturnType<typeof base>) => {
  const ids = new Set(s.games.map((g) => g.id))
  return s.picks.every((p) => ids.has(p.gameId))
}

describe('SeasonSnapshotSchema: a pick must point at a game in the snapshot', () => {
  it('accepts the real fixture, whose every pick points at a game', () => {
    expect(everyPickHasItsGame(base())).toBe(true)
    expect(base().picks.length).toBeGreaterThan(0)
  })

  it('rejects a snapshot with a pick aimed at a game that is not in it', () => {
    const raw = structuredClone(fixture) as typeof fixture
    raw.picks[0]!.gameId = 'no-such-game'
    const r = SeasonSnapshotSchema.safeParse(raw)
    expect(r.success).toBe(false)
    expect(JSON.stringify(r.error?.issues)).toContain('no-such-game')
  })

  it('rejects a snapshot whose game was removed from under a pick', () => {
    const raw = structuredClone(fixture) as typeof fixture
    const gone = raw.picks[0]!.gameId
    raw.games = raw.games.filter((g) => g.id !== gone)
    expect(SeasonSnapshotSchema.safeParse(raw).success).toBe(false)
  })
})

describe('putSchedule keeps every pick pointing at a game', () => {
  it('refuses a game id that already belongs to a game in another week', async () => {
    const h = harness()
    const other = base().games.find((g) => g.week === WEEK + 1)!
    const incoming: NFLGame[] = week1().map((g, i) => (i === 0 ? { ...g, id: other.id } : g))
    await expect(h.provider.putSchedule!(SEASON, WEEK, incoming)).rejects.toThrow(
      /already belongs to another game/,
    )
    expect(h.store.snapshot().games).toEqual(base().games)
  })

  it('refuses a game id repeated inside one write', async () => {
    const h = harness()
    const [a, b, ...rest] = week1()
    const err = await h.provider.putSchedule!(SEASON, WEEK, [
      a!,
      { ...b!, id: a!.id },
      ...rest,
    ]).catch((e: unknown) => e)
    expect((err as Error).message).toMatch(/already belongs to another game/)
    // The schedule form shows errorMessage(err): the refusal, no provider wording.
    expect(errorMessage(err)).toBe((err as Error).message)
    expect(errorMessage(err)).not.toMatch(/provider unavailable/i)
  })

  it('shows a real provider outage as one, and a non-refusal error is not mistaken', () => {
    expect(syncFailureText(new Error('offline'))).toMatch(/^Provider unavailable: offline/)
  })

  it('refuses a replace that leaves a pick with no game, and changes nothing', async () => {
    const h = harness()
    const before = base()
    const pickedTeam = before.picks.find((p) => p.week === WEEK)!.teamId
    const incoming = week1().filter(
      (g) => g.homeTeamId !== pickedTeam && g.awayTeamId !== pickedTeam,
    )
    await expect(h.provider.putSchedule!(SEASON, WEEK, incoming)).rejects.toThrow(
      /would point at nothing/,
    )
    const after = h.store.snapshot()
    expect(after.games).toEqual(before.games)
    expect(after.picks).toEqual(before.picks)
    expect(everyPickHasItsGame(after)).toBe(true)
  })

  /** Week 1 re-entered with a new id for every game. */
  const renamed = () => week1().map((g) => ({ ...g, id: `new-${g.id}` }))
  /** A pick in another week, aimed at any real game, on the given team. */
  const otherWeekPick = (s: ReturnType<typeof base>, teamId: string) => ({
    ...s.picks.find((p) => p.week === WEEK)!,
    id: 'other-week-pick',
    week: WEEK + 1,
    teamId,
    gameId: s.games.find((g) => g.week === WEEK + 1)!.id,
  })

  it('moves a pick onto its team game when the new schedule gives that game a new id', async () => {
    const h = harness()
    const incoming = renamed()
    await h.provider.putSchedule!(SEASON, WEEK, incoming)
    const snap = h.store.snapshot()
    for (const p of snap.picks.filter((x) => x.week === WEEK)) {
      const game = incoming.find((g) => g.homeTeamId === p.teamId || g.awayTeamId === p.teamId)!
      expect(p.gameId).toBe(game.id)
    }
    expect(everyPickHasItsGame(snap)).toBe(true)
  })

  it('leaves a pick in another week on its own game', async () => {
    const start = base()
    const teamInWeek1 = start.picks.find((p) => p.week === WEEK)!.teamId
    const other = otherWeekPick(start, teamInWeek1)
    start.picks.push(other)
    const h = harness(null, start)
    await h.provider.putSchedule!(SEASON, WEEK, renamed())
    expect(h.store.snapshot().picks.find((p) => p.id === other.id)?.gameId).toBe(other.gameId)
  })

  it('does not refuse for a pick in another week whose team is not in the new slate', async () => {
    const start = base()
    const pickedTeams = new Set(start.picks.filter((p) => p.week === WEEK).map((p) => p.teamId))
    const free = week1().find(
      (g) => !pickedTeams.has(g.homeTeamId) && !pickedTeams.has(g.awayTeamId),
    )!
    expect(free).toBeDefined()
    start.picks.push(otherWeekPick(start, free.homeTeamId))
    const h = harness(null, start)
    const incoming = week1().filter((g) => g.id !== free.id)
    await expect(h.provider.putSchedule!(SEASON, WEEK, incoming)).resolves.toEqual({
      saved: incoming.length,
    })
  })

  it('refuses to move a pick off a game that is final, and changes nothing', async () => {
    const start = base()
    const picked = start.picks.find((p) => p.week === WEEK)!
    start.games = start.games.map((g) => (g.id === picked.gameId ? { ...g, status: 'final' } : g))
    const h = harness(null, start)
    const err = await h.provider.putSchedule!(SEASON, WEEK, renamed()).catch((e: unknown) => e)
    expect((err as Error).message).toMatch(/started or finished/)
    expect(h.store.snapshot().games).toEqual(start.games)
    expect(h.store.snapshot().picks.find((p) => p.id === picked.id)?.gameId).toBe(picked.gameId)
  })

  it('refuses to move a pick off a game whose kickoff has passed', async () => {
    const start = base()
    const picked = start.picks.find((p) => p.week === WEEK)!
    start.games = start.games.map((g) =>
      g.id === picked.gameId ? { ...g, kickoffAt: '2026-09-01T00:00:00.000Z' } : g,
    )
    const h = harness(null, start)
    await expect(h.provider.putSchedule!(SEASON, WEEK, renamed())).rejects.toThrow(
      /started or finished/,
    )
  })

  it('keeps a pick on a final game when the new schedule keeps that game id', async () => {
    const start = base()
    const picked = start.picks.find((p) => p.week === WEEK)!
    start.games = start.games.map((g) => (g.id === picked.gameId ? { ...g, status: 'final' } : g))
    const h = harness(null, start)
    await h.provider.putSchedule!(SEASON, WEEK, week1())
    expect(h.store.snapshot().picks.find((p) => p.id === picked.id)?.gameId).toBe(picked.gameId)
  })

  it('does not refuse for a final-game pick in another week', async () => {
    const start = base()
    const other = otherWeekPick(start, start.picks.find((p) => p.week === WEEK)!.teamId)
    start.picks.push(other)
    start.games = start.games.map((g) => (g.id === other.gameId ? { ...g, status: 'final' } : g))
    const h = harness(null, start)
    await expect(h.provider.putSchedule!(SEASON, WEEK, renamed())).resolves.toBeDefined()
    expect(h.store.snapshot().picks.find((p) => p.id === other.id)?.gameId).toBe(other.gameId)
  })

  it('moves a pick off a cancelled game to its team new game', async () => {
    const start = base()
    const picked = start.picks.find((p) => p.week === WEEK)!
    start.games = start.games.map((g) =>
      g.id === picked.gameId ? { ...g, status: 'cancelled' } : g,
    )
    const h = harness(null, start)
    const incoming = renamed()
    await h.provider.putSchedule!(SEASON, WEEK, incoming)
    const moved = h.store.snapshot().picks.find((p) => p.id === picked.id)!
    const game = incoming.find(
      (g) => g.homeTeamId === picked.teamId || g.awayTeamId === picked.teamId,
    )!
    expect(moved.gameId).toBe(game.id)
  })

  it('accepts a replace that keeps every pick covered', async () => {
    const h = harness()
    const incoming = week1().map((g) => ({ ...g, kickoffAt: '2026-09-13T18:30:00.000Z' }))
    await expect(h.provider.putSchedule!(SEASON, WEEK, incoming)).resolves.toEqual({
      saved: incoming.length,
    })
    expect(everyPickHasItsGame(h.store.snapshot())).toBe(true)
  })
})

describe('syncResults refuses to orphan a pick', () => {
  it('rejects, and changes nothing, when the new slate lacks a picked team', async () => {
    // A placeholder week is the one a sync replaces wholesale.
    const start = base()
    start.weeks = start.weeks.map((w) => (w.week === WEEK ? { ...w, source: 'synthetic' } : w))
    const store = new DemoStore(start, null)
    const pickedTeam = base().picks.find((p) => p.week === WEEK)!.teamId
    const partial = week1().filter(
      (g) => g.homeTeamId !== pickedTeam && g.awayTeamId !== pickedTeam,
    )
    const espn: EspnClient = {
      fetchWeek: async () => ({
        seasonYear: SEASON,
        week: {
          seasonYear: SEASON,
          week: WEEK,
          label: 'Week 1',
          byeTeamIds: [],
          source: 'provider',
        },
        games: partial,
        skipped: 0,
        liveDetail: {},
        lines: {},
      }),
    }
    const provider = createDemoNFLProvider(
      {
        store,
        clock: { now: () => new Date('2026-09-13T21:00:00.000Z'), isPinned: () => true },
        viewer: () => ({ playerId: 'commissioner', isCommissioner: true }),
        assetBase: '/',
      },
      espn,
    )
    const err = await provider.syncResults!(SEASON, WEEK).catch((e: unknown) => e)
    expect((err as Error).message).toMatch(/would point at nothing/)
    // The commissioner sees the refusal itself, not a provider outage.
    expect(syncFailureText(err)).toBe((err as Error).message)
    expect(syncFailureText(err)).toMatch(/^Not applied/)
    expect(syncFailureText(err)).not.toMatch(/provider unavailable/i)
    expect(store.snapshot().games).toEqual(base().games)
    expect(everyPickHasItsGame(store.snapshot())).toBe(true)
  })
})

describe('a saved demo state after a schedule replace', () => {
  it('reloads as saved and is not reseeded', async () => {
    const storage = memoryStorage()
    const h = harness(storage)
    const marker = '2026-09-13T18:30:00.000Z'
    await h.provider.putSchedule!(
      SEASON,
      WEEK,
      week1().map((g) => ({ ...g, kickoffAt: marker })),
    )
    expect(storage.getItem(DEMO_STORAGE_KEY)).not.toBeNull()

    const reloaded = new DemoStore(base(), storage).snapshot()
    expect(reloaded.games.filter((g) => g.week === WEEK).every((g) => g.kickoffAt === marker)).toBe(
      true,
    )
    expect(everyPickHasItsGame(reloaded)).toBe(true)
  })

  it('loads as the fresh seed when the stored state holds a pick with no game', () => {
    const storage = memoryStorage()
    const raw = structuredClone(fixture) as typeof fixture
    raw.picks[0]!.gameId = 'gone'
    storage.setItem(
      DEMO_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        snapshot: raw,
        audit: [],
        overrides: [],
        sessionPlayerId: null,
      }),
    )
    const loaded = new DemoStore(base(), storage).snapshot()
    expect(loaded.picks.some((p) => p.gameId === 'gone')).toBe(false)
    expect(loaded.picks).toEqual(base().picks)
  })

  it('still reloads as saved after a refused replace', async () => {
    const storage = memoryStorage()
    const h = harness(storage)
    const picked = base().picks.find((p) => p.week === WEEK)!.teamId
    await h.provider.putSchedule!(
      SEASON,
      WEEK,
      week1().filter((g) => g.homeTeamId !== picked && g.awayTeamId !== picked),
    ).catch(() => undefined)
    h.store.update((d) => {
      d.snapshot.league.name = 'kept'
    })
    expect(new DemoStore(base(), storage).snapshot().league.name).toBe('kept')
  })
})
