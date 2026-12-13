/**
 * Fails loudly if a pick with a team exists, for a week whose deadline has not
 * passed, in the demo fixture or in the build output. Run by `npm run build`
 * (so a deploy cannot publish one) and usable alone: `npm run sealed:check`.
 *
 *   sealed:check [dir]   dir defaults to dist; a missing dir skips the bundle scan
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
  SeasonSnapshotSchema,
  describeEarlyPicks,
  findEarlyPicks,
  unlockedWeeks,
} from '../src/domain'
import { canonicalFixtureText } from './fixtureText'
import { findEarlyPickIdsInText } from './sealScan'

function jsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return jsFiles(full)
    return /\.(m?js|json|html|map|css)$/.test(name) ? [full] : []
  })
}

const now = new Date()
const fixturePath = resolve(process.cwd(), 'src/data/demo/fixtures/demo-season.json')
const rawFixture = readFileSync(fixturePath, 'utf8')
if (canonicalFixtureText(rawFixture) !== rawFixture) {
  console.error(
    'SEAL GUARD (fixture): demo-season.json is not exactly what the generator writes. ' +
      'It carries a key or value the schema would strip but the bundle would ship. Run: npm run fixtures:generate',
  )
  process.exit(1)
}
const snapshot = SeasonSnapshotSchema.parse(JSON.parse(rawFixture))

const early = findEarlyPicks(snapshot, now)
if (early.length > 0) {
  console.error(`SEAL GUARD (fixture): ${describeEarlyPicks(early)}`)
  process.exit(1)
}

const arg = process.argv[2]
const dir = resolve(process.cwd(), arg ?? 'dist')
if (arg !== undefined && !existsSync(dir)) {
  console.error(
    `SEAL GUARD: build output ${dir} does not exist, so it cannot be scanned. Build first.`,
  )
  process.exit(1)
}
if (existsSync(dir)) {
  const weeks = [...unlockedWeeks(snapshot, now).keys()]
  const bad: string[] = []
  for (const file of jsFiles(dir)) {
    const hits = findEarlyPickIdsInText(readFileSync(file, 'utf8'), weeks)
    if (hits.length > 0) bad.push(`${file}: ${hits.length} pick record(s) of an unlocked week`)
  }
  if (bad.length > 0) {
    console.error(`SEAL GUARD (build output):\n${bad.join('\n')}`)
    process.exit(1)
  }
  console.log(
    `seal guard ok: fixture and ${dir} hold no team for unlocked weeks ${weeks.join(', ') || '(none)'}`,
  )
} else {
  console.log('seal guard ok: fixture clean (no build output to scan)')
}
