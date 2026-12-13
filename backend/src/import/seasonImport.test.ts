import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  applyGameResults,
  evaluateSeason,
  SeasonSnapshotSchema,
  type GameResultUpdate,
  type SeasonSnapshot,
} from '@domain/index'
import { K } from '../lib/keys'
import { LeagueRepo } from '../lib/repo'
import { MemoryStore } from '../lib/store'
import { FINALS } from '../../../tests/unit/seasonFacts'
import { importSeason } from './seasonImport'

/**
 * The published site's season, imported into the connected-mode table, must
 * give the same standings. The source is the real shipped season file.
 */

const fixture: SeasonSnapshot = SeasonSnapshotSchema.parse(
  JSON.parse(
    readFileSync(
      new URL('../../../src/data/demo/fixtures/demo-season.json', import.meta.url),
      'utf8',
    ),
  ),
)
const AT = '2026-12-13T15:00:00.000Z'
const NOW = new Date('2026-12-12T18:00:00.000Z') // Saturday of week 14, picks locked

function expected() {
  const updates: GameResultUpdate[] = Object.entries(FINALS).flatMap(([gameId, [away, home]]) => {
    const g = fixture.games.find((x) => x.id === gameId)
    if (!g) return []
    return [
      {
        gameId,
        status: 'final' as const,
        homeScore: home,
        awayScore: away,
        winnerTeamId: home > away ? g.homeTeamId : away > home ? g.awayTeamId : null,
        source: 'provider' as const,
        observedAt: AT,
      },
    ]
  })
  const { games } = applyGameResults(fixture.games, updates)
  return evaluateSeason({ ...fixture, games }, { now: NOW })
}

async function load(repo: LeagueRepo) {
  const league = (await repo.getLeague('league'))!
  const season = (await repo.getSeason('league', league.currentSeasonId))!
  return repo.loadSnapshot(league, season)
}

const rawKey = (playerId: string, week: number): [string, string] => {
  const k = K.pick('2026', playerId, week)
  return [k.PK, k.SK]
}

const base = { leagueId: 'league', seasonId: '2026', at: AT, finals: FINALS }

describe('season import', () => {
  it('refuses duplicate, malformed and unknown emails, case-insensitively, before writing anything', async () => {
    for (const emails of [
      { 'zac-harlan': 'a@example.com', 'maya-israel': ' A@Example.com ' },
      { 'zac-harlan': 'not-an-email' },
      { nobody: 'a@example.com' },
    ] as Record<string, string>[]) {
      const store = new MemoryStore()
      const repo = new LeagueRepo(store)
      const err = await importSeason(repo, fixture, { ...base, emails }).catch((e: Error) => e)
      expect(err).toBeInstanceOf(Error)
      expect((err as Error).message).toContain('nothing was written')
      expect((err as Error).message).not.toContain('example.com') // names members, not addresses
      expect(await repo.getLeague('league')).toBeNull()
    }
  })

  it('refuses an address already stored for another member', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    await importSeason(repo, fixture, { ...base, emails: { 'zac-harlan': 'a@example.com' } })
    await expect(
      importSeason(repo, fixture, { ...base, emails: { 'maya-israel': 'A@example.com' } }),
    ).rejects.toThrow(/same address/)
  })

  it('keeps an address already stored: the file cannot replace it after a sign-in linked it', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    await importSeason(repo, fixture, { ...base, emails: { 'zac-harlan': 'first@example.com' } })
    const again = await importSeason(repo, fixture, {
      ...base,
      emails: { 'zac-harlan': 'other@example.com' },
    })
    expect(again.emailsKept).toEqual(['zac-harlan'])
    expect((await repo.getProfile('zac-harlan'))?.email).toBe('first@example.com')
  })

  it('never links a sign-in when two profiles share an address', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    await importSeason(repo, fixture, base)
    for (const id of ['zac-harlan', 'maya-israel']) {
      await repo.putProfile({ ...(await repo.getProfile(id))!, email: 'same@example.com' })
    }
    expect(
      await repo.findPlayerByEmail('Same@Example.com', ['zac-harlan', 'maya-israel']),
    ).toBeNull()
  })

  it('leaves commissioner changes to the league and season alone on a re-run', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    await importSeason(repo, fixture, base)
    const league = (await repo.getLeague('league'))!
    await repo.putLeague({ ...league, settings: { ...league.settings, defaultLives: 5 } })
    const season = (await repo.getSeason('league', '2026'))!
    await repo.putSeason({ ...season, status: 'complete' })
    await importSeason(repo, fixture, base)
    expect((await repo.getLeague('league'))!.settings.defaultLives).toBe(5)
    expect((await repo.getSeason('league', '2026'))!.status).toBe('complete')
  })

  it('keeps a pick the commissioner deleted deleted, and brings back one that was never deleted', async () => {
    const store = new MemoryStore()
    const repo = new LeagueRepo(store)
    await importSeason(repo, fixture, base)
    const [gone, other] = [fixture.picks[0]!, fixture.picks[1]!]
    await repo.deletePick('2026', gone.playerId, gone.week, AT)
    // Lost some other way (not through deletePick): the import restores it.
    await store.delete(...rawKey(other.playerId, other.week))
    const again = await importSeason(repo, fixture, base)
    const have = (await repo.listPicks('2026')).map((x) => `${x.playerId}:${x.week}`)
    expect(have).not.toContain(`${gone.playerId}:${gone.week}`)
    expect(have).toContain(`${other.playerId}:${other.week}`)
    expect(again.picksDeleted).toBe(1)
    // A commissioner who sets the pick again after deleting it gets that pick, not the import's.
    await repo.forcePick({
      ...gone,
      leagueId: 'league',
      seasonId: '2026',
      teamId: 'KC',
      version: 5,
    })
    await importSeason(repo, fixture, base)
    expect(
      (await repo.listPicks('2026')).find(
        (x) => x.playerId === gone.playerId && x.week === gone.week,
      ),
    ).toMatchObject({ teamId: 'KC', version: 5 })
  })

  it("a pick written between the import's read and its write is not clobbered", async () => {
    const store = new MemoryStore()
    const repo = new LeagueRepo(store)
    await importSeason(repo, fixture, base)
    const p = fixture.picks[0]!
    await store.delete(...rawKey(p.playerId, p.week))
    const real = repo.listPicks.bind(repo)
    repo.listPicks = async (id) => {
      const before = await real(id)
      await repo.forcePick({ ...p, leagueId: 'league', seasonId: '2026', teamId: 'KC', version: 9 })
      return before
    }
    await importSeason(repo, fixture, base)
    repo.listPicks = real
    expect(
      (await repo.listPicks('2026')).find((x) => x.playerId === p.playerId && x.week === p.week),
    ).toMatchObject({ teamId: 'KC', version: 9 })
  })

  it('does not overwrite a week the commissioner or provider has since changed', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    await importSeason(repo, fixture, base)
    const w = (await repo.listWeeks(2026)).find((x) => x.week === 3)!
    await repo.putWeek({ ...w, byeTeamIds: ['KC'], source: 'manual' })
    await importSeason(repo, fixture, base)
    expect((await repo.listWeeks(2026)).find((x) => x.week === 3)).toMatchObject({
      byeTeamIds: ['KC'],
      source: 'manual',
    })
  })

  it('reproduces the published standings exactly', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    const report = await importSeason(repo, fixture, base)
    expect(report.members).toBe(30)
    expect(report.picks).toBe(fixture.picks.length)
    expect(report.resultsApplied).toBeGreaterThan(150)

    const want = expected()
    const got = evaluateSeason(await load(repo), { now: NOW })
    const summary = (e: typeof want) =>
      e.standings.map((s) => ({
        id: s.playerId,
        status: s.status,
        strikes: s.strikes,
        livesRemaining: s.livesRemaining,
        used: s.teamsUsed,
        eliminatedWeek: s.eliminatedWeek,
      }))
    expect(summary(got)).toEqual(summary(want))
    expect(got.currentWeek).toBe(want.currentWeek)
    // The published leaderboard: three alive, everyone else out.
    expect(got.standings.filter((s) => s.status !== 'eliminated')).toHaveLength(3)
    expect(got.standings.filter((s) => s.status === 'eliminated')).toHaveLength(27)
  })

  it('is safe to run twice: nothing a member or the commissioner did since is overwritten', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    await importSeason(repo, fixture, base)
    // A member enters week 15 through the app, the commissioner corrects week 14, a result is re-scored.
    const mine = {
      ...fixture.picks[0]!,
      id: 'pick-new',
      leagueId: 'league',
      seasonId: '2026',
      week: 15,
      teamId: 'SF',
      version: 3,
    }
    await repo.forcePick({ ...mine, playerId: fixture.picks[0]!.playerId, source: 'player' })
    const week14 = fixture.picks.find((p) => p.week === 14)!
    await repo.forcePick({
      ...week14,
      leagueId: 'league',
      seasonId: '2026',
      teamId: 'KC',
      version: 2,
      source: 'commissioner',
    })
    const second = await importSeason(repo, fixture, base)
    expect(second.picksAlreadyThere).toBeGreaterThanOrEqual(fixture.picks.length)
    expect(second.resultsApplied).toBe(0)
    const picks = await repo.listPicks('2026')
    expect(picks.find((p) => p.week === 15)).toMatchObject({ teamId: 'SF', source: 'player' })
    expect(picks.find((p) => p.week === 14 && p.playerId === week14.playerId)).toMatchObject({
      teamId: 'KC',
      source: 'commissioner',
    })
  })

  it('links members by the emails it is given and names the ones it was not given', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    const report = await importSeason(repo, fixture, {
      ...base,
      emails: { 'zac-harlan': ' Commish@Example.COM ' },
    })
    expect(report.membersWithoutEmail).toHaveLength(29)
    expect((await repo.getProfile('zac-harlan'))?.email).toBe('commish@example.com')
    expect(await repo.findPlayerByEmail('commish@example.com', ['zac-harlan'])).toBe('zac-harlan')
    // The source file carries no address, so none can be committed by accident.
    expect(JSON.stringify(fixture)).not.toMatch(/@/)
  })

  it('rewrites headshot variants to bucket keys and uploads them', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    const uploaded: string[] = []
    const report = await importSeason(repo, fixture, {
      ...base,
      uploadObject: async (key, src) => void uploaded.push(`${key} <- ${src}`),
      variantSource: (p) => `public/${p}`,
    })
    expect(report.headshotsUploaded).toBe(60)
    expect(report.rowsKept).toBe(0)
    const img = (await repo.listImages(['maya-israel']))[0]!
    expect(img.variants).toEqual({
      thumb: 'images/img-maya-israel/thumb.webp',
      medium: 'images/img-maya-israel/medium.webp',
    })
    expect(uploaded).toContain(
      'images/img-maya-israel/thumb.webp <- public/headshots/maya-israel-thumb.webp',
    )
    expect((await repo.getProfile('maya-israel'))?.imageId).toBe('img-maya-israel')
  })

  it('re-points a pick at the game its team really plays', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    const stale = {
      ...fixture,
      picks: fixture.picks.map((p, i) => (i === 0 ? { ...p, gameId: 'old-id' } : p)),
    }
    const report = await importSeason(repo, stale, base)
    expect(report.picksRepointed).toBe(1)
    const p = (await repo.listPicks('2026')).find(
      (x) => x.playerId === fixture.picks[0]!.playerId && x.week === fixture.picks[0]!.week,
    )
    expect(p?.gameId).toBe(fixture.picks[0]!.gameId)
  })

  it('does not revert a result that moved on after the file was cut', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    await importSeason(repo, fixture, base)
    const [id] = Object.keys(FINALS).filter((k) => fixture.games.some((g) => g.id === k))
    const game = (await repo.getGame(2026, fixture.games.find((g) => g.id === id)!.week, id!))!
    await repo.saveGame(
      { ...game, homeScore: 99, resultVersion: game.resultVersion + 1 },
      game.resultVersion,
    )
    const again = await importSeason(repo, fixture, base)
    expect(again.resultsApplied).toBe(0)
    // Every week, plus the league, season and their two index rows, was found and kept.
    expect(again.rowsKept).toBe(fixture.weeks.length + 4)
    const after = await repo.getGame(2026, game.week, id!)
    expect(after).toMatchObject({ homeScore: 99, resultVersion: game.resultVersion + 1 })
  })

  it('a game another writer changes mid-import is skipped, and the import still finishes', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    const real = repo.saveGame.bind(repo)
    let bumped = false
    repo.saveGame = async (g, expected) => {
      if (!bumped && expected !== null) {
        bumped = true
        // the sync lands first: same game, version moves on
        await real({ ...g, homeScore: 7, resultVersion: expected + 5 }, null)
      }
      return real(g, expected)
    }
    const report = await importSeason(repo, fixture, base)
    expect(bumped).toBe(true)
    expect(report.picks).toBe(fixture.picks.length)
    expect((await repo.listPicks('2026')).length).toBe(fixture.picks.length)
    expect(await repo.getLeague('league')).not.toBeNull()
  })

  it('a run that dies halfway leaves no league to serve, and a second run completes it', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    const real = repo.importPick.bind(repo)
    let n = 0
    repo.importPick = async (p) => {
      if (++n === 5) throw new Error('boom')
      return real(p)
    }
    await expect(importSeason(repo, fixture, base)).rejects.toThrow('boom')
    expect(await repo.getLeague('league')).toBeNull()
    repo.importPick = real
    await importSeason(repo, fixture, base)
    expect(await repo.getLeague('league')).not.toBeNull()
    expect((await repo.listPicks('2026')).length).toBe(fixture.picks.length)
  })

  it('a headshot the member removed stays removed on a re-run', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    const uploads: string[] = []
    const opts = {
      ...base,
      uploadObject: async (key: string) => void uploads.push(key),
      variantSource: (p: string) => p,
    }
    await importSeason(repo, fixture, opts)
    const img = (await repo.listImages(['maya-israel']))[0]!
    // what DELETE /players/:id/image does
    await repo.deleteImage('maya-israel', img.id)
    await repo.putProfile({ ...(await repo.getProfile('maya-israel'))!, imageId: null })
    uploads.length = 0
    await importSeason(repo, fixture, opts)
    expect(await repo.listImages(['maya-israel'])).toEqual([])
    expect((await repo.getProfile('maya-israel'))?.imageId).toBeNull()
    expect(uploads.some((k) => k.includes('img-maya-israel'))).toBe(false)
  })

  it('refuses ids that could collide with key prefixes, and a source with overrides or a decision', async () => {
    const store = new MemoryStore()
    const repo = new LeagueRepo(store)
    await expect(importSeason(repo, fixture, { ...base, seasonId: '2026#x' })).rejects.toThrow(
      /ids may only/,
    )
    await expect(
      importSeason(repo, { ...fixture, decision: { seasonId: 'x' } as never }, base),
    ).rejects.toThrow(/does not carry/)
    await expect(importSeason(repo, fixture, { ...base, seasonId: '-2026' })).rejects.toThrow(
      /ids may only/,
    )
    await expect(importSeason(repo, fixture, { ...base, leagueId: 'League' })).rejects.toThrow(
      /ids may only/,
    )
    await expect(
      importSeason(repo, { ...fixture, hiddenPicks: [{ playerId: 'ann', week: 1 }] }, base),
    ).rejects.toThrow(/sealed picks/)
    await expect(
      importSeason(repo, { ...fixture, gameOverrides: [{ gameId: 'x' } as never] }, base),
    ).rejects.toThrow(/does not carry/)
    // Every refusal happens before the first write: the table is still empty.
    expect(store.size()).toBe(0)
  })

  it('a run that dies between the two rows of the season or league is repaired by the next run', async () => {
    for (const index of [K.seasonIndex('2026'), K.leagueIndex('league')]) {
      const store = new MemoryStore()
      const repo = new LeagueRepo(store)
      const real = store.put.bind(store)
      store.put = async (item, opts) => {
        if (item.PK === index.PK && item.SK === index.SK) throw new Error('boom')
        return real(item, opts)
      }
      await expect(importSeason(repo, fixture, base)).rejects.toThrow('boom')
      store.put = real
      await importSeason(repo, fixture, base)
      expect(await repo.findSeason('2026')).not.toBeNull()
      expect((await repo.listLeagues()).map((l) => l.id)).toEqual(['league'])
    }
  })

  it('never overwrites a week, the league or the season even when the import reads stale data', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    await importSeason(repo, fixture, base)
    const w = (await repo.listWeeks(2026)).find((x) => x.week === 3)!
    await repo.putWeek({ ...w, byeTeamIds: ['KC'], source: 'manual' })
    const league = (await repo.getLeague('league'))!
    await repo.putLeague({ ...league, name: 'Renamed' })
    const season = (await repo.getSeason('league', '2026'))!
    await repo.putSeason({ ...season, status: 'complete' })
    // Every existence check the import could make says "nothing there".
    repo.listWeeks = async () => []
    repo.getLeague = async () => null
    repo.getSeason = async () => null
    await importSeason(repo, fixture, base)
    expect(
      (await new LeagueRepo(repo['store']).listWeeks(2026)).find((x) => x.week === 3),
    ).toMatchObject({
      byeTeamIds: ['KC'],
      source: 'manual',
    })
    const fresh = new LeagueRepo(repo['store'])
    expect((await fresh.getLeague('league'))!.name).toBe('Renamed')
    expect((await fresh.getSeason('league', '2026'))!.status).toBe('complete')
  })

  it('a crash after the headshot marker and before the image row cannot bring a removed photo back', async () => {
    const store = new MemoryStore()
    const repo = new LeagueRepo(store)
    const real = repo.putImage.bind(repo)
    repo.putImage = async () => {
      throw new Error('boom')
    }
    await expect(importSeason(repo, fixture, base)).rejects.toThrow('boom')
    expect(await repo.imageWasImported('maya-israel', 'img-maya-israel')).toBe(true)
    repo.putImage = real
    await importSeason(repo, fixture, base)
    expect(await repo.listImages(['maya-israel'])).toEqual([])
  })

  it('a pick deleted just before a re-import does not come back, even if the import misses the tombstone', async () => {
    const repo = new LeagueRepo(new MemoryStore())
    await importSeason(repo, fixture, base)
    const gone = fixture.picks[0]!
    await repo.deletePick('2026', gone.playerId, gone.week, AT)
    // The first look at the tombstone is stale; the write's own check then loses the race.
    const real = repo.isPickDeleted.bind(repo)
    let looks = 0
    repo.isPickDeleted = async (...a) => (++looks === 1 ? false : real(...a))
    const again = await importSeason(repo, fixture, base)
    expect(again.picksDeleted).toBe(1)
    expect(
      (await repo.listPicks('2026')).some(
        (x) => x.playerId === gone.playerId && x.week === gone.week,
      ),
    ).toBe(false)
  })
})
