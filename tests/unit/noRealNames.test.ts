import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import seed from '../../src/data/demo/fixtures/demo-season.json'

/**
 * The repo is public. A league member's name should appear where the game shows
 * it (the seeded data) and nowhere else: not in tests, the feature registry, the
 * progress log, the docs or the scripts. Tests use made-up players.
 *
 * What is matched, whole-word and case-insensitively: every full display name,
 * every first name, and every player id (which also catches slugs such as
 * `pick-<id>-<week>`). A failure prints file and line only, never the name.
 *
 * Exempt by design: the seed fixture and its generator (they are the data).
 */
const NAMES: string[] = seed.profiles.map((p: { displayName: string }) => p.displayName)
const IDS: string[] = seed.profiles.map((p: { playerId: string }) => p.playerId)
const FIRST_NAMES = [...new Set(NAMES.map((n) => n.split(' ')[0]!))]

/**
 * First names that are also something else, so a bare first-name match would
 * hit unrelated text: a team code (kansas city) and a common word ("don't").
 * Their full names and ids are still caught.
 */
const FIRST_NAME_COLLISIONS = ['KC', 'Don']

/** The GitHub organisation slug starts with the owner's name; it is not a person. */
const ORGANISATION = /zac-harlan-lee-enterprises/gi

/**
 * Files that truly read the seeded league, or hold data keyed by its ids, and
 * so must name its members. Each says why. The list can only shrink: a listed
 * file that no longer names anyone fails the last test.
 */
const EXEMPT: Record<string, string> = {
  'src/data/demo/fixtures.test.ts': 'checks the seed itself, row by row',
  'src/lib/citations.test.ts': 'citations.ts greets two members by their ids',
  'src/lib/epitaphs.ts': 'the epitaph table is keyed by seeded player id and written about them',
  'tests/e2e/commissioner.spec.ts': 'finds roster rows by the name the page prints',
  'tests/e2e/graveyard.spec.ts': 'finds seeded graves by the name the page prints',
  'tests/e2e/helpers.ts':
    'shared constants naming the seeded player and owner (the exempt specs below also look rows up by the printed name)',
  'tests/e2e/player.spec.ts': 'finds roster rows by the name the page prints',
  'tests/unit/epitaphFacts.test.ts': 'asserts the seeded picks behind each epitaph',
  'tests/unit/leagueMessageFacts.test.ts': 'asserts the seeded picks behind the weekly note',
  'tests/unit/seasonFacts.ts': 'reads the seeded results by member for the fact tests',
  'public/headshots/manifest.json':
    'the photo manifest is keyed by seeded player (ZT-8 decides publishing)',
  'scripts/import-headshots.mjs': 'hand-tuned photo crops keyed by seeded player id',
  'SECURITY.md': "the owner's own public security contact, kept on purpose",
}

const SKIP = new Set([
  'src/data/demo/fixtures/demo-season.json',
  'scripts/generate-demo-fixtures.ts',
])
const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean)
const TEXT = /\.(ts|tsx|mjs|cjs|js|py|sh|md|txt|json|yml|yaml|html)$/
const scanned = tracked.filter(
  (f) =>
    TEXT.test(f) &&
    !SKIP.has(f) &&
    f !== 'tests/unit/noRealNames.test.ts' &&
    (/\.(test|spec)\.tsx?$/.test(f) ||
      /^(tests|docs|scripts|backend\/src|\.github)\//.test(f) ||
      [
        'README.md',
        'SECURITY.md',
        'AGENTS.md',
        'CLAUDE.md',
        'feature_list.json',
        'claude-progress.txt',
        'src/lib/epitaphs.ts',
        'public/headshots/manifest.json',
      ].includes(f)) &&
    f !== 'scripts/data/nfl-2026-schedule.json',
)

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const TERMS = [
  ...NAMES,
  ...IDS,
  ...FIRST_NAMES.filter((n) => !FIRST_NAME_COLLISIONS.includes(n)),
].map((t) => new RegExp(`(?<![A-Za-z0-9])${escape(t)}(?![A-Za-z0-9])`, 'i'))
/**
 * The colliding first names are skipped as bare words, but not inside an id
 * shape (`week7-<name>-...`, `pick-<name>-...`), where they name a member.
 * Limit: a first name glued into camelCase (`isFirstname`) is not matched; a
 * match there would hit ordinary words.
 */
const COLLISION_SLUGS = FIRST_NAME_COLLISIONS.map(
  (n) => new RegExp(`(?:week\\d+|pick)-${escape(n)}-`, 'i'),
)
const NAMING = [...TERMS, ...COLLISION_SLUGS]

/**
 * Full names with every separator removed, matched against each line with its
 * separators removed too, so `first_last`, `FirstLast` and `first.last` are
 * caught as well as the spaced form (this also covers a name glued together).
 */
const squash = (s: string) => s.replace(/[^a-z]/gi, '').toLowerCase()
const SQUASHED_NAMES = NAMES.map(squash).filter((n) => n.length >= 8)
const squashedNames = (line: string) => SQUASHED_NAMES.some((n) => squash(line).includes(n))

/** 1-based line numbers where a member is named. */
const linesNaming = (f: string) =>
  readFileSync(f, 'utf8')
    .replace(ORGANISATION, (m) => ' '.repeat(m.length))
    .split('\n')
    .flatMap((line, i) =>
      NAMING.some((re) => re.test(line)) || squashedNames(line) ? [i + 1] : [],
    )

describe('no real member is named outside the seeded data', () => {
  it('knows the roster it is guarding and the files it scans', () => {
    expect(NAMES.length).toBeGreaterThan(20)
    for (const f of [
      'feature_list.json',
      'claude-progress.txt',
      'README.md',
      'src/domain/rules/engine.test.ts',
      'docs/architecture.md',
    ])
      expect(scanned, f).toContain(f)
    expect(scanned.some((f) => f.startsWith('backend/src/') && f.endsWith('.test.ts'))).toBe(true)
  })

  it('catches the shapes that slipped through before', () => {
    const hit = (s: string) => NAMING.some((re) => re.test(s))
    const [first, last] = NAMES[0]!.split(' ')
    expect(hit(`${first}`)).toBe(true)
    expect(hit(`${NAMES[0]!.toLowerCase()}`)).toBe(true)
    expect(hit(`pick-${IDS[0]}-3`)).toBe(true)
    expect(hit('the Sunday game')).toBe(false)
    const [a, b] = NAMES[0]!.split(' ')
    for (const glued of [
      `${a}${b}`,
      `${a}_${b}`,
      `${a}.${b}`,
      `${a!.toLowerCase()}${b!.toLowerCase()}`,
    ])
      expect(squashedNames(glued), glued).toBe(true)
    expect(squashedNames('an ordinary line of code')).toBe(false)
    for (const f of ['AGENTS.md', 'CLAUDE.md', '.github/workflows/ci.yml'])
      expect(scanned, f).toContain(f)
    for (const n of FIRST_NAME_COLLISIONS) {
      expect(hit(`week7-${n.toLowerCase()}-texans`), n).toBe(true)
      expect(hit(`pick-${n.toLowerCase()}-3`), n).toBe(true)
      expect(hit(`${n} at home`), 'a bare word stays allowed').toBe(false)
    }
    expect(last).toBeTruthy()
  })

  it('tests, notes, docs and scripts name nobody', () => {
    const offenders = scanned
      .filter((f) => !(f in EXEMPT))
      .flatMap((f) => linesNaming(f).map((n) => `${f}:${n}`))
    expect(offenders, 'a member is named at these places: use made-up players').toEqual([])
  })

  it('the exempt list only holds files that still name someone', () => {
    const stale = Object.keys(EXEMPT).filter(
      (f) => !tracked.includes(f) || linesNaming(f).length === 0,
    )
    expect(stale, 'remove these from EXEMPT').toEqual([])
  })
})
