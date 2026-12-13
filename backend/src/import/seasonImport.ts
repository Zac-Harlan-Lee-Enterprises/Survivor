import {
  applyGameResults,
  type GameResultUpdate,
  type NFLGame,
  type PlayerImage,
  type SeasonSnapshot,
} from '@domain/index'
import { imageKey } from '../lib/images'
import type { LeagueRepo } from '../lib/repo'

/**
 * Season import: loads an existing season (roster, headshots, schedule, picks,
 * results) into the connected-mode table so the standings the API computes are
 * the standings the published site shows.
 *
 * Ground rules, each one tested in seasonImport.test.ts:
 *   - SAFE TO RE-RUN. Nothing already in the table is overwritten: a pick a
 *     member entered since the first run, a commissioner correction, a result
 *     that has moved on, all survive a second run. Only missing rows are added.
 *   - NO EMAILS IN THE SOURCE. The snapshot carries none; addresses come from a
 *     separate map the commissioner holds outside the repository.
 *   - STANDINGS ARE NEVER STORED. Only the facts (picks, results) are written;
 *     the engine derives the rest, so there is nothing to keep in step.
 */

export interface SeasonImportOptions {
  /** Ids to store under (the snapshot's own ids are rewritten). */
  leagueId: string
  seasonId: string
  /** playerId -> email, held outside the repository. Members without one cannot sign in. */
  emails?: Record<string, string>
  /** Final scores keyed by game id, as [away, home]. */
  finals?: Record<string, [number, number]>
  /** When the import ran. */
  at: string
  /** Writes one headshot object; omitted in tests and when headshots are already in the bucket. */
  uploadObject?: (key: string, source: string, contentType: string) => Promise<void>
  /** Resolves a snapshot variant path (e.g. "headshots/ann-thumb.webp") for upload. */
  variantSource?: (variantPath: string) => string
}

export interface SeasonImportReport {
  league: string
  season: string
  members: number
  membersWithoutEmail: string[]
  games: number
  gamesAlreadyThere: number
  picks: number
  picksAlreadyThere: number
  picksRepointed: number
  resultsApplied: number
  headshotsUploaded: number
}

export async function importSeason(
  repo: LeagueRepo,
  source: SeasonSnapshot,
  options: SeasonImportOptions,
): Promise<SeasonImportReport> {
  const { leagueId, seasonId } = options
  const emails = Object.fromEntries(
    Object.entries(options.emails ?? {}).map(([k, v]) => [k, v.trim().toLowerCase()]),
  )
  const report: SeasonImportReport = {
    league: leagueId,
    season: seasonId,
    members: 0,
    membersWithoutEmail: [],
    games: 0,
    gamesAlreadyThere: 0,
    picks: 0,
    picksAlreadyThere: 0,
    picksRepointed: 0,
    resultsApplied: 0,
    headshotsUploaded: 0,
  }

  // League and season are the same facts every time: safe to write again.
  await repo.putLeague({ ...source.league, id: leagueId, currentSeasonId: seasonId })
  await repo.putSeason({ ...source.season, id: seasonId, leagueId })

  for (const m of source.memberships) {
    const existing = await repo.getMembership(leagueId, seasonId, m.playerId)
    if (!existing) await repo.putMembership({ ...m, leagueId, seasonId })
    const profile = source.profiles.find((p) => p.playerId === m.playerId)
    const stored = await repo.getProfile(m.playerId)
    const email = emails[m.playerId] ?? stored?.email
    if (!email) report.membersWithoutEmail.push(m.playerId)
    // A profile the member has edited since is theirs; only fill what is missing.
    await repo.putProfile({
      playerId: m.playerId,
      displayName: profile?.displayName ?? m.playerId,
      imageId: null,
      ...(stored ?? profile ?? {}),
      email,
    })
    report.members += 1
  }

  for (const image of source.images) {
    if ((await repo.listImages([image.playerId])).length > 0) continue
    // Only uploaded photos move to the bucket; the built-in SVG avatar is not one.
    if (image.contentType === 'image/svg+xml') continue
    const stored: PlayerImage = { ...image, variants: { ...image.variants } }
    for (const variant of ['thumb', 'medium'] as const) {
      const key = imageKey(image.id, variant, image.contentType)
      if (options.uploadObject && options.variantSource) {
        await options.uploadObject(
          key,
          options.variantSource(image.variants[variant]),
          image.contentType,
        )
        report.headshotsUploaded += 1
      }
      stored.variants[variant] = key
    }
    await repo.putImage(stored)
    const profile = await repo.getProfile(image.playerId)
    if (profile && !profile.imageId) await repo.putProfile({ ...profile, imageId: image.id })
  }

  for (const w of source.weeks) await repo.putWeek(w)
  for (const g of source.games) {
    const there = await repo.getGame(g.seasonYear, g.week, g.id)
    if (there) report.gamesAlreadyThere += 1
    else await repo.saveGame(g, null)
    report.games += 1
  }

  if (options.finals) report.resultsApplied = await applyFinals(repo, source, options)

  const all = await repo.listGames(source.season.year)
  const existingPicks = await repo.listPicks(seasonId)
  for (const p of source.picks) {
    report.picks += 1
    if (existingPicks.some((e) => e.playerId === p.playerId && e.week === p.week)) {
      report.picksAlreadyThere += 1
      continue
    }
    // Point the pick at the game its team really plays that week (the schedule
    // may have been replaced since the pick was recorded).
    const game = all.find(
      (g) => g.week === p.week && (g.homeTeamId === p.teamId || g.awayTeamId === p.teamId),
    )
    if (game && game.id !== p.gameId) report.picksRepointed += 1
    await repo.forcePick({ ...p, leagueId, seasonId, gameId: game?.id ?? p.gameId })
  }

  await repo.recordAudit({
    id: `import-${options.at}`,
    leagueId,
    at: options.at,
    actorPlayerId: null,
    type: 'season.imported',
    summary: `Season imported: ${report.members} members, ${report.picks - report.picksAlreadyThere} picks, ${report.games - report.gamesAlreadyThere} games, ${report.resultsApplied} results`,
  })
  return report
}

async function applyFinals(
  repo: LeagueRepo,
  source: SeasonSnapshot,
  options: SeasonImportOptions,
): Promise<number> {
  const finals = options.finals ?? {}
  const updates: GameResultUpdate[] = []
  const games = await repo.listGames(source.season.year)
  const byId = new Map(games.map((g) => [g.id, g]))
  for (const [gameId, [away, home]] of Object.entries(finals)) {
    const game = byId.get(gameId)
    if (!game) continue
    updates.push({
      gameId,
      status: 'final',
      homeScore: home,
      awayScore: away,
      winnerTeamId: home > away ? game.homeTeamId : away > home ? game.awayTeamId : null,
      source: 'provider',
      observedAt: options.at,
    })
  }
  const batch = applyGameResults(games, updates)
  let applied = 0
  for (const g of batch.changed as NFLGame[]) {
    const prev = byId.get(g.id)!
    await repo.saveGame(g, prev.resultVersion)
    applied += 1
  }
  return applied
}
