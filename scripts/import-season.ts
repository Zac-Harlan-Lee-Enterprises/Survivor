/**
 * import-season — loads the season in src/data/demo/fixtures/demo-season.json
 * (the roster, headshots, schedule, picks and results the published site
 * shows) into the connected-mode DynamoDB table and S3 bucket, so members find
 * their record intact when they first sign in.
 *
 *   # See what it would do. Touches nothing, needs no AWS account:
 *   npm run api:import -- --dry-run --emails ../emails.json --results espn
 *
 *   # The real thing (a human, once, after `sam deploy`; safe to run again):
 *   TABLE_NAME=… IMAGES_BUCKET=… AWS_REGION=… \
 *     npm run api:import -- --emails ../emails.json --results espn --headshots public
 *
 *   # Which playerIds need an email:
 *   npm run api:import -- --emails-template
 *
 * Emails: a JSON object { "<playerId>": "<address>" } kept OUTSIDE this
 * repository (it is public). A path inside the repository is refused unless git
 * ignores it. --results espn reads each week's finals from the same public ESPN
 * scoreboard the published site reads; --results <file.json> takes
 * { "<gameId>": [awayScore, homeScore] }; --results none loads no results.
 * Re-running never overwrites a pick, profile or result already in the table.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { z } from 'zod'
import { evaluateSeason } from '../src/domain/rules/engine'
import { SeasonSnapshotSchema } from '../src/domain/models'
import { isInside } from '../backend/src/import/paths'
import { importSeason } from '../backend/src/import/seasonImport'
import { LeagueRepo } from '../backend/src/lib/repo'
import { MemoryStore, type TableStore } from '../backend/src/lib/store'
import { createEspnProvider } from '../backend/src/providers/espn'
import { syncWeek } from '../backend/src/sync'

const args = process.argv.slice(2)
const flag = (name: string) => args.includes(`--${name}`)
const value = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}

// The bundle sits in node_modules/.tmp, so the repository is found through git,
// not from this file's location (and not by assuming the working directory).
const root = (() => {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
  } catch {
    return process.cwd()
  }
})()
const source = SeasonSnapshotSchema.parse(
  JSON.parse(readFileSync(resolve(root, 'src/data/demo/fixtures/demo-season.json'), 'utf8')),
)

if (flag('emails-template')) {
  console.log(
    JSON.stringify(Object.fromEntries(source.memberships.map((m) => [m.playerId, ''])), null, 2),
  )
  process.exit(0)
}

function readEmails(path: string | undefined): Record<string, string> {
  if (!path) return {}
  const full = resolve(process.cwd(), path)
  if (isInside(root, full)) {
    let ignored = false
    try {
      execFileSync('git', ['check-ignore', '-q', full], { cwd: root })
      ignored = true
    } catch {
      /* not ignored */
    }
    if (!ignored) {
      console.error(
        `Refusing ${path}: it is inside this public repository and git does not ignore it.`,
      )
      process.exit(2)
    }
  }
  try {
    return z.record(z.string(), z.string()).parse(JSON.parse(readFileSync(full, 'utf8')))
  } catch {
    // Say nothing about the contents: they are addresses.
    console.error(
      `Could not read ${path}: it must be a JSON object of { "<playerId>": "<email>" }.`,
    )
    process.exit(2)
  }
}

const dryRun = flag('dry-run')
const leagueId = value('league-id') ?? 'league'
const seasonId = value('season-id') ?? String(source.season.year)
const emails = Object.fromEntries(
  Object.entries(readEmails(value('emails'))).filter(([, v]) => v.trim() !== ''),
)
const resultsArg = value('results') ?? 'espn'

let store: TableStore
let uploadObject: ((key: string, file: string, contentType: string) => Promise<void>) | undefined
if (dryRun) {
  store = new MemoryStore()
} else {
  const table = process.env.TABLE_NAME
  if (!table) {
    console.error('TABLE_NAME is required (stack output TableName), or use --dry-run.')
    process.exit(2)
  }
  const { DynamoStore } = await import('../backend/src/lib/dynamo')
  store = new DynamoStore(table)
  const bucket = process.env.IMAGES_BUCKET
  const dir = value('headshots')
  if (dir) {
    if (!bucket) {
      console.error('IMAGES_BUCKET is required with --headshots.')
      process.exit(2)
    }
    const { PutObjectCommand, S3Client } = await import('@aws-sdk/client-s3')
    const s3 = new S3Client({})
    uploadObject = async (key, file, contentType) => {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: readFileSync(file),
          ContentType: contentType,
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      )
    }
  }
}

const repo = new LeagueRepo(store)
const at = new Date().toISOString()
const finals =
  resultsArg === 'espn' || resultsArg === 'none'
    ? undefined
    : z
        .record(z.string(), z.tuple([z.number().int(), z.number().int()]))
        .parse(JSON.parse(readFileSync(resolve(process.cwd(), resultsArg), 'utf8')))

const report = await importSeason(repo, source, {
  leagueId,
  seasonId,
  emails,
  finals,
  at,
  uploadObject,
  variantSource: (p) => resolve(process.cwd(), value('headshots') ?? 'public', p),
})

const weeksFailed: number[] = []
if (resultsArg === 'espn') {
  const provider = createEspnProvider()
  for (let week = source.season.startWeek; week <= source.season.endWeek; week++) {
    try {
      const r = await syncWeek({ repo, provider, now: () => new Date() }, source.season.year, week)
      console.log(`week ${week}: ${r.changed} results, ${r.created} new games`)
    } catch (err) {
      weeksFailed.push(week)
      console.warn(`week ${week}: ESPN unavailable (${err instanceof Error ? err.message : err})`)
    }
  }
}

const stored = (await repo.getLeague(leagueId))!
const loaded = await repo.loadSnapshot(stored, (await repo.getSeason(leagueId, seasonId))!)
const standings = evaluateSeason(loaded, { now: new Date() }).standings
const standingsSummary = {
  alive: standings.filter((s) => s.status !== 'eliminated').map((s) => s.playerId),
  eliminated: standings.filter((s) => s.status === 'eliminated').length,
}
console.log(JSON.stringify({ ...report, dryRun, weeksFailed, standingsSummary }, null, 2))
if (report.membersWithoutEmail.length > 0)
  console.log(
    `${report.membersWithoutEmail.length} members have no email yet (they cannot sign in until you re-run with it).`,
  )
if (dryRun) console.log('Dry run: nothing was written anywhere.')
else
  console.log(
    `Imported into league '${leagueId}', season '${seasonId}'. Next: create the Cognito users.`,
  )
