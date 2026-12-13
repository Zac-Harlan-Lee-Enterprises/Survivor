import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import seed from '../../src/data/demo/fixtures/demo-season.json'

/**
 * The repo is public. A league member's name should appear where the game shows
 * it (the seeded data) and nowhere else: not in unit tests, not in the feature
 * registry, not in the progress log. Tests use made-up players.
 */
const NAMES: string[] = seed.profiles.map((p: { displayName: string }) => p.displayName)

/**
 * Seed-driven specs that look the real roster up by display name (the browser
 * finds a row by the name the page prints). Each still names members and is on
 * this list so the list can only shrink: a file that no longer names anyone
 * must come off it (the last test below).
 */
const SEED_DRIVEN = [
  'tests/e2e/commissioner.spec.ts',
  'tests/e2e/graveyard.spec.ts',
  'tests/e2e/helpers.ts',
  'tests/e2e/player.spec.ts',
  'tests/unit/epitaphFacts.test.ts',
  'tests/unit/leagueMessageFacts.test.ts',
]

const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean)
const scanned = tracked.filter(
  (f) =>
    /\.(test|spec)\.tsx?$/.test(f) ||
    /^tests\/.*\.ts$/.test(f) ||
    f === 'feature_list.json' ||
    f === 'claude-progress.txt',
)
const named = (f: string) => NAMES.filter((n) => readFileSync(f, 'utf8').includes(n))

describe('no real member is named outside the seeded data', () => {
  it('knows the roster it is guarding', () => {
    expect(NAMES.length).toBeGreaterThan(20)
    expect(scanned).toContain('feature_list.json')
    expect(scanned).toContain('claude-progress.txt')
    expect(scanned).toContain('src/domain/rules/engine.test.ts')
  })

  it('tests, feature_list.json and claude-progress.txt name nobody', () => {
    const offenders = scanned
      .filter((f) => f !== 'tests/unit/noRealNames.test.ts' && !SEED_DRIVEN.includes(f))
      .map((f) => ({ f, names: named(f).length }))
      .filter((x) => x.names > 0)
      .map((x) => x.f)
    expect(offenders, 'use made-up players here').toEqual([])
  })

  it('the seed-driven list only holds files that still name someone', () => {
    const stale = SEED_DRIVEN.filter((f) => !tracked.includes(f) || named(f).length === 0)
    expect(stale, 'remove from SEED_DRIVEN').toEqual([])
  })
})
