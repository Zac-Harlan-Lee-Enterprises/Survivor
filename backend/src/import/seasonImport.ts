import {
  applyGameResults,
  type GameResultUpdate,
  type NFLGame,
  type PlayerImage,
  type SeasonSnapshot,
} from '@domain/index'
import { imageKey } from '../lib/images'
import type { LeagueRepo } from '../lib/repo'
import { ConditionFailed } from '../lib/store'

/**
 * Season import: loads an existing season (roster, headshots, schedule, picks,
 * results) into the connected-mode table so the standings the API computes are
 * the standings the published site shows.
 *
 * Ground rules, each one tested in seasonImport.test.ts:
 *   - SAFE TO RE-RUN. Rows already in the table are not overwritten: the league
 *     and season (so commissioner changes to settings or status stay), each
 *     member's profile fields, a pick a member entered since, a commissioner
 *     correction, a result that has moved on. Only missing rows are added. One
 *     consequence: a pick the commissioner deleted leaves a tombstone
 *     (LeagueRepo.deletePick) that the import honours, so it stays deleted. Weeks
 *     (bye lists) are written only when absent too: a commissioner's manual
 *     schedule entry or the provider's later version is newer than the file.
 *   - A RUN THAT STOPS HALFWAY IS NOT VISIBLE. The league row is written last, so
 *     until a run completes the API finds no league and serves nothing; run it
 *     again. Results are applied only to games that have none yet, and a game
 *     another writer changed meanwhile is skipped, not fatal. A headshot is
 *     imported once ever (a marker), so one the member removed stays removed.
 *   - NO EMAILS IN THE SOURCE. The snapshot carries none; addresses come from a
 *     separate map the commissioner holds outside the repository, and an address
 *     already stored is kept (it may already be linked to a sign-in).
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
  /** Members whose stored address differs from the file; the stored one was kept. */
  emailsKept: string[]
  games: number
  gamesAlreadyThere: number
  picks: number
  picksAlreadyThere: number
  /** Imported picks skipped because the commissioner deleted them since. */
  picksDeleted: number
  picksRepointed: number
  resultsApplied: number
  headshotsUploaded: number
  /** Weeks, league, season and index rows a conditional write found already there (kept, not overwritten). */
  rowsKept: number
}

export async function importSeason(
  repo: LeagueRepo,
  source: SeasonSnapshot,
  options: SeasonImportOptions,
): Promise<SeasonImportReport> {
  const { leagueId, seasonId } = options
  for (const id of [leagueId, seasonId])
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id))
      throw new Error('league and season ids may only use a-z, 0-9 and "-"')
  if (source.gameOverrides.length > 0 || source.decision)
    throw new Error(
      'The source has game overrides or a season decision; this import does not carry them.',
    )
  // A sealed pick (ZT-9) is a stub in hiddenPicks: the file has no pick for it, so
  // importing would leave connected mode with no pick, scored missing after the
  // deadline. Refuse rather than warn; promote the sealed picks first.
  if ((source.hiddenPicks ?? []).length > 0)
    throw new Error(
      'The source still has sealed picks (hiddenPicks stubs) with no pick text; promote them into the season file first, then import.',
    )
  const emails = checkEmails(
    options.emails ?? {},
    source.memberships.map((m) => m.playerId),
  )
  // Also against addresses already stored for other members, before anything is written.
  const final = new Map<string, string>()
  for (const m of source.memberships) {
    // An address already stored wins: it may already be linked to a sign-in.
    const email = (await repo.getProfile(m.playerId))?.email ?? emails[m.playerId]
    if (!email) continue
    const clash = final.get(email.trim().toLowerCase())
    if (clash)
      throw new Error(
        `Emails refused, nothing was written:\n  ${m.playerId}: same address as ${clash}`,
      )
    final.set(email.trim().toLowerCase(), m.playerId)
  }
  const report: SeasonImportReport = {
    league: leagueId,
    season: seasonId,
    members: 0,
    membersWithoutEmail: [],
    emailsKept: [],
    games: 0,
    gamesAlreadyThere: 0,
    picks: 0,
    picksAlreadyThere: 0,
    picksDeleted: 0,
    picksRepointed: 0,
    resultsApplied: 0,
    headshotsUploaded: 0,
    rowsKept: 0,
  }

  for (const m of source.memberships) {
    const existing = await repo.getMembership(leagueId, seasonId, m.playerId)
    if (!existing) await repo.putMembership({ ...m, leagueId, seasonId })
    const profile = source.profiles.find((p) => p.playerId === m.playerId)
    const stored = await repo.getProfile(m.playerId)
    const email = stored?.email ?? emails[m.playerId]
    if (stored?.email && emails[m.playerId] && stored.email !== emails[m.playerId])
      report.emailsKept.push(m.playerId)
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
    if (await repo.imageWasImported(image.playerId, image.id)) continue
    // Only uploaded photos move to the bucket; the built-in SVG avatar is not one.
    if (image.contentType === 'image/svg+xml') continue
    // The "imported once" marker goes FIRST: a crash after it loses a photo (upload it by
    // hand), a crash before it would let a member's later removal be undone by a re-run.
    await repo.markImageImported(image.playerId, image.id, options.at)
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

  // If absent, atomically: a week the provider or commissioner wrote meanwhile is kept.
  for (const w of source.weeks) if (!(await repo.putWeekIfAbsent(w))) report.rowsKept += 1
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
    if (await repo.isPickDeleted(seasonId, p.playerId, p.week)) {
      report.picksDeleted += 1
      continue
    }
    // Point the pick at the game its team really plays that week (the schedule
    // may have been replaced since the pick was recorded).
    const game = all.find(
      (g) => g.week === p.week && (g.homeTeamId === p.teamId || g.awayTeamId === p.teamId),
    )
    if (game && game.id !== p.gameId) report.picksRepointed += 1
    try {
      // If-not-exists: a pick that appears between the read above and this write wins.
      await repo.importPick({ ...p, leagueId, seasonId, gameId: game?.id ?? p.gameId })
    } catch (err) {
      if (!(err instanceof ConditionFailed)) throw err
      // Either a pick appeared, or the tombstone did (a delete raced this write).
      if (await repo.isPickDeleted(seasonId, p.playerId, p.week)) report.picksDeleted += 1
      else report.picksAlreadyThere += 1
    }
  }

  // Last, so a run that stops early leaves no league for the API to serve. Each row
  // (the league, the season, and each one's index row) is written only if absent, on its
  // own, so a re-run repairs a pair that was cut in half and never overwrites a
  // commissioner's change, even on a stale read.
  report.rowsKept += await repo.putSeasonIfAbsent({ ...source.season, id: seasonId, leagueId })
  report.rowsKept += await repo.putLeagueIfAbsent({
    ...source.league,
    id: leagueId,
    currentSeasonId: seasonId,
  })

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

/**
 * Normalises the emails and refuses anything that would link a sign-in to the
 * wrong member: a malformed address, a playerId that is not in the roster, or
 * one address given to two members. Errors name playerIds, never addresses.
 */
export function checkEmails(raw: Record<string, string>, roster: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  const owner = new Map<string, string>()
  const problems: string[] = []
  for (const [playerId, value] of Object.entries(raw)) {
    const email = value.trim().toLowerCase()
    if (email === '') continue
    if (!roster.includes(playerId)) problems.push(`${playerId}: not in the roster`)
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      problems.push(`${playerId}: not an email address`)
    else if (owner.has(email)) problems.push(`${playerId}: same address as ${owner.get(email)}`)
    else {
      owner.set(email, playerId)
      out[playerId] = email
    }
  }
  if (problems.length > 0)
    throw new Error(`Emails refused, nothing was written:\n  ${problems.join('\n  ')}`)
  return out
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
    // Only a game with no result yet: a result that has moved on since the file was cut stays.
    if (!game || game.status !== 'scheduled') continue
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
    try {
      await repo.saveGame(g, prev.resultVersion)
      applied += 1
    } catch (err) {
      // Someone else (the sync, the commissioner) wrote this game meanwhile: theirs stands.
      if (!(err instanceof ConditionFailed)) throw err
    }
  }
  return applied
}
