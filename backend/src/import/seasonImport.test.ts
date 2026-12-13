import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  applyGameResults,
  evaluateSeason,
  SeasonSnapshotSchema,
  type GameResultUpdate,
  type SeasonSnapshot,
} from '@domain/index'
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

const base = { leagueId: 'league', seasonId: '2026', at: AT, finals: FINALS }

describe('season import', () => {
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
})
