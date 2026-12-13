import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { STORY } from '../../scripts/story'
import { beforeAll, describe, expect, it } from 'vitest'

/**
 * Runs the real generator (bundled with esbuild, as `npm run fixtures:generate`
 * does) against a planted STORY, a fixed clock and a temp output dir. The test
 * hooks only work together with FIXTURE_OUT_DIR, so they cannot touch the real
 * fixture.
 */
const root = process.cwd()
const work = mkdtempSync(join(tmpdir(), 'gen-test-'))
const schedule = JSON.parse(readFileSync('scripts/data/nfl-2026-schedule.json', 'utf8')) as {
  weeks: Array<{ week: { week: number }; games: Array<{ homeTeamId: string }> }>
}
// Any one player; the planted story gives only this one a week 15 entry.
const PLAYER = Object.keys(STORY)[0]!
const team15 = schedule.weeks.find((w) => w.week.week === 15)!.games[0]!.homeTeamId

async function bundle(name: string, week15: string): Promise<string> {
  const planted = join(work, `${name}-story.ts`)
  writeFileSync(
    planted,
    `import { STORY as REAL, sealed, isSealed } from ${JSON.stringify(resolve(root, 'scripts/story.ts'))}
export { sealed, isSealed }
// A story of its own, independent of what the real STORY holds today: the real
// entries for week 15 and later and every sealed entry are dropped, so a sealed
// pick recorded for anyone in the real STORY cannot change these tests.
const clean = Object.fromEntries(
  Object.entries(REAL).map(([p, weeks]) => [
    p,
    Object.fromEntries(
      Object.entries(weeks).filter(([w, e]) => Number(w) < 15 && !(e && isSealed(e))),
    ),
  ]),
)
export const STORY = { ...clean, ${JSON.stringify(PLAYER)}: { ...clean[${JSON.stringify(PLAYER)}], 15: ${week15} } }
`,
  )
  const out = join(work, `${name}.mjs`)
  await build({
    entryPoints: [resolve(root, 'scripts/generate-demo-fixtures.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
    plugins: [
      {
        name: 'plant-story',
        setup(b) {
          b.onResolve({ filter: /^\.\/story$/ }, () => ({ path: planted }))
        },
      },
    ],
  })
  return out
}

function run(script: string, now: string, pending?: object) {
  const outDir = mkdtempSync(join(work, 'out-'))
  mkdirSync(outDir, { recursive: true })
  const env: Record<string, string> = {
    ...(process.env as Record<string, string>),
    FIXTURE_OUT_DIR: outDir,
    FIXTURE_NOW: now,
  }
  if (pending) {
    const f = join(work, `pending-${Math.random()}.json`)
    writeFileSync(f, JSON.stringify(pending))
    env.FIXTURE_PENDING = f
  }
  const r = spawnSync('node', [script], { cwd: root, env, encoding: 'utf8' })
  const file = join(outDir, 'demo-season.json')
  let fixture: {
    picks: Array<{ playerId: string; week: number; teamId: string }>
    hiddenPicks: Array<{ playerId: string; week: number }>
  } | null = null
  try {
    fixture = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    /* not written */
  }
  return { status: r.status, stderr: r.stderr, fixture }
}

const BEFORE = '2026-12-16T00:00:00.000Z'
const IN_MARGIN = '2026-12-18T01:15:00.000Z' // locked at 01:10, but promotion waits 10 min
const EDGE_BEFORE = '2026-12-18T01:19:59.999Z' // 10 min minus 1 ms
const EDGE_EXACT = '2026-12-18T01:20:00.000Z' // exactly 10 min
const EDGE_AFTER = '2026-12-18T01:20:00.001Z'
const AFTER = '2026-12-18T01:25:00.000Z'
const LONG_AFTER = '2026-12-19T00:00:00.000Z'

describe('generate-demo-fixtures', () => {
  let planted: string
  let sealedScript: string
  beforeAll(async () => {
    planted = await bundle('planted', `['${team15}', 'P', '2026-12-14T15:00:00.000Z']`)
    sealedScript = await bundle('sealed', `sealed('2026-12-14T15:00:00.000Z')`)
  }, 60_000)

  it('exits non-zero when STORY holds a team for an open week', () => {
    const r = run(planted, BEFORE)
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('SEAL GUARD')
    expect(r.fixture).toBeNull()
  })

  it('writes only the stub for a sealed pick before the deadline, even with a local team', () => {
    const r = run(sealedScript, BEFORE, { [PLAYER]: { '15': team15 } })
    expect(r.status).toBe(0)
    expect(r.fixture?.hiddenPicks).toContainEqual({ playerId: PLAYER, week: 15 })
    expect(r.fixture?.picks.some((p) => p.week === 15)).toBe(false)
  })

  it('keeps the stub inside the 10-minute margin after the deadline', () => {
    const r = run(sealedScript, IN_MARGIN, { [PLAYER]: { '15': team15 } })
    expect(r.status).toBe(0)
    expect(r.fixture?.picks.some((p) => p.week === 15)).toBe(false)
  })

  it('promotes at exactly 10 minutes, not 1 ms earlier', () => {
    const pending = { [PLAYER]: { '15': team15 } }
    expect(run(sealedScript, EDGE_BEFORE, pending).fixture?.picks.some((p) => p.week === 15)).toBe(
      false,
    )
    expect(run(sealedScript, EDGE_EXACT, pending).fixture?.picks.some((p) => p.week === 15)).toBe(
      true,
    )
    expect(run(sealedScript, EDGE_AFTER, pending).fixture?.picks.some((p) => p.week === 15)).toBe(
      true,
    )
  })

  it('refuses FIXTURE_NOW and FIXTURE_PENDING when the output is the real fixture directory', () => {
    const real = 'src/data/demo/fixtures/demo-season.json'
    const before = readFileSync(real, 'utf8')
    for (const out of [
      'src/data/demo/fixtures',
      './src/data/demo/fixtures/',
      resolve(root, 'src/data/demo/fixtures'),
    ]) {
      const r = spawnSync('node', [sealedScript], {
        cwd: root,
        env: { ...process.env, FIXTURE_OUT_DIR: out, FIXTURE_NOW: LONG_AFTER },
        encoding: 'utf8',
      })
      expect(r.status).toBe(1)
      expect(r.stderr).toContain('Refusing FIXTURE_NOW')
    }
    const link = join(work, 'real-fixtures-link')
    symlinkSync(resolve(root, 'src/data/demo/fixtures'), link)
    const viaLink = spawnSync('node', [sealedScript], {
      cwd: root,
      env: { ...process.env, FIXTURE_OUT_DIR: link, FIXTURE_NOW: LONG_AFTER },
      encoding: 'utf8',
    })
    expect(viaLink.status).toBe(1)
    expect(viaLink.stderr).toContain('Refusing FIXTURE_NOW')
    for (const variant of ['src/data/demo/FIXTURES', 'Src/data/demo/fixtures']) {
      const r2 = spawnSync('node', [sealedScript], {
        cwd: root,
        env: { ...process.env, FIXTURE_OUT_DIR: variant, FIXTURE_NOW: LONG_AFTER },
        encoding: 'utf8',
      })
      // On a case-insensitive disk the variant IS the real directory and is refused;
      // on a case-sensitive one it is a different (new) directory and the run is a test run.
      if (
        existsSync(resolve(root, variant)) &&
        realpathSync.native(resolve(root, variant)).toLowerCase() ===
          realpathSync.native(resolve(root, 'src/data/demo/fixtures')).toLowerCase()
      ) {
        expect(r2.status, variant).toBe(1)
        expect(r2.stderr).toContain('Refusing FIXTURE_NOW')
      }
    }
    const r = spawnSync('node', [sealedScript], {
      cwd: root,
      env: { ...process.env, FIXTURE_PENDING: '/tmp/x.json' },
      encoding: 'utf8',
    })
    expect(r.status).toBe(1)
    expect(readFileSync(real, 'utf8')).toBe(before)
  })

  it('promotes the local team once the margin has passed', () => {
    const r = run(sealedScript, AFTER, { [PLAYER]: { '15': team15 } })
    expect(r.status).toBe(0)
    expect(r.fixture?.picks).toContainEqual(
      expect.objectContaining({ playerId: PLAYER, week: 15, teamId: team15 }),
    )
    expect(r.fixture?.hiddenPicks.some((h) => h.week === 15)).toBe(false)
  })

  it('fails with a plain message when a locked week has no local team', () => {
    const r = run(sealedScript, LONG_AFTER)
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('pending-picks.json')
    expect(r.stderr).toContain('no team for it')
  })
})
