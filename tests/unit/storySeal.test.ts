import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { NFL_TEAMS, SeasonSnapshotSchema, unlockedWeeks } from '../../src/domain'
import { canonicalFixtureText } from '../../scripts/fixtureText'
import { STORY, isSealed } from '../../scripts/story'

/**
 * The generator's STORY table is committed source, so a team written straight
 * into it for an open week is public the moment it is pushed, whatever the
 * generated fixture says. This reads STORY itself.
 */
const fixture = SeasonSnapshotSchema.parse(
  JSON.parse(readFileSync('src/data/demo/fixtures/demo-season.json', 'utf8')),
)
const open = unlockedWeeks(fixture, new Date())

describe('STORY holds no team for a week that has not locked', () => {
  it('every entry for an open week is sealed(...) or null', () => {
    const bad: string[] = []
    for (const [playerId, weeks] of Object.entries(STORY)) {
      for (const [weekStr, entry] of Object.entries(weeks)) {
        if (open.has(Number(weekStr)) && entry !== null && !isSealed(entry)) {
          bad.push(`${playerId} week ${weekStr}`)
        }
      }
    }
    expect(bad, `team written into STORY for an open week: ${bad.join('; ')}`).toEqual([])
  })
})

describe('STORY entries are well formed', () => {
  const { startWeek, endWeek } = fixture.season
  it('every week is inside the season and every sealed receipt is a real time', () => {
    const bad: string[] = []
    for (const [playerId, weeks] of Object.entries(STORY)) {
      for (const [weekStr, entry] of Object.entries(weeks)) {
        const w = Number(weekStr)
        if (!Number.isInteger(w) || w < startWeek || w > endWeek)
          bad.push(`${playerId} week ${weekStr}`)
        if (entry && isSealed(entry) && Number.isNaN(Date.parse(entry[1]))) {
          bad.push(`${playerId} week ${weekStr}: sealed receipt is not a time`)
        }
      }
    }
    expect(bad).toEqual([])
  })
})

const teamWords = NFL_TEAMS.flatMap((t) => [t.location, t.name]).filter((w) => w.length > 3)
const teamNameRe = new RegExp(`\\b(${[...new Set(teamWords)].join('|')})\\b`)
const teamIdRe = /['"`][A-Z]{2,3}['"`]/
const pickWordRe = /\b(pick|picks|picked|chose|took|selected|survivor)\b/i
const lockWordRe = /\b(lock|locks|deadline|kick|kicks)\b/i
/**
 * A mention of an open week that sits near a team: a game id of that week (a
 * team is in it), a quoted team id within 250 characters (any line, so a pair
 * split across lines is found), or a full team name within 60 characters of a
 * pick word and no lock or kickoff word (so "the week 15 lock ... San Francisco"
 * is not a pick). A heuristic on text; the data checks above are exact.
 */
function pairsOpenWeekWithTeam(text: string): Array<{ week: number; at: number }> {
  const out: Array<{ week: number; at: number }> = []
  for (const w of open.keys()) {
    const gameId = new RegExp(`\\d{4}-w0*${w}-[A-Z]`, 'g')
    for (const m of text.matchAll(gameId)) {
      // A schedule fact is public; a game id is a pick when it is a gameId / teamId value or sits by a pick word.
      const near = text.slice(Math.max(0, m.index - 120), m.index + 120)
      if (/gameId|teamId|\bpick(s|ed)?\b/i.test(near) && !lockWordRe.test(near)) {
        out.push({ week: w, at: m.index })
      }
    }
    const ref = new RegExp(`\\bweek\\W{0,3}${w}\\b|\\bwk\\W{0,3}${w}\\b`, 'gi')
    for (const m of text.matchAll(ref)) {
      const wide = text.slice(Math.max(0, m.index - 250), m.index + 250)
      const tight = text.slice(Math.max(0, m.index - 60), m.index + 60)
      if (
        teamIdRe.test(wide) ||
        (teamNameRe.test(tight) && pickWordRe.test(tight) && !lockWordRe.test(tight))
      ) {
        out.push({ week: w, at: m.index })
      }
    }
  }
  return out
}
const lineOf = (text: string, at: number) => text.slice(0, at).split('\n').length

describe('no source text pairs an open week with a team', () => {
  // whatIf.test.ts builds synthetic scenarios (made-up players and weeks 17/18), never the real fixture.
  // Exact paths, not file names: each is a test that plants or builds synthetic data.
  const SKIP = new Set([
    'src/domain/rules/sealed.test.ts',
    'src/domain/rules/whatIf.test.ts',
    'tests/unit/storySeal.test.ts',
    'tests/unit/generator.test.ts',
    'tests/unit/sealScan.test.ts',
  ])
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const f = join(dir, n)
      if (statSync(f).isDirectory()) return n === 'fixtures' ? [] : files(f)
      return /\.test\.tsx?$/.test(n) && !SKIP.has(f) ? [f] : []
    })
  it('no test pairs an open week with a team id, a game id or a team name', () => {
    const bad: string[] = []
    for (const f of [...files('src'), ...files('tests/unit')]) {
      const text = readFileSync(f, 'utf8')
      for (const w of pairsOpenWeekWithTeam(text))
        bad.push(`${f}:${lineOf(text, w.at)} (week ${w.week})`)
    }
    expect(bad, `a test names a team near an open week: ${bad.join(', ')}`).toEqual([])
  })

  it('story.ts, comments included, has no entry shaped like a pick for an open week', () => {
    const text = readFileSync('scripts/story.ts', 'utf8')
    const bad: string[] = []
    for (const w of open.keys()) {
      // `15: ['GB', ...]` or `15: [` anywhere, even inside a comment; sealed entries are `15: sealed(`.
      for (const m of text.matchAll(new RegExp(`\\b${w}\\s*:\\s*\\[`, 'g'))) {
        bad.push(`scripts/story.ts:${lineOf(text, m.index)} (week ${w})`)
      }
    }
    for (const w of pairsOpenWeekWithTeam(text)) bad.push(`scripts/story.ts:${lineOf(text, w.at)}`)
    expect(bad).toEqual([])
  })

  it('the window scan itself catches a split-line pair, a game id, a team name and a comment', () => {
    const open15 = [...open.keys()][0]
    expect(open15).toBeDefined()
    const cases = [
      `expect(pick).toMatchObject({\n  week: ${open15},\n  teamId:\n    'GB',\n})`,
      `gameId: '2026-w${open15}-GB-at-CHI'`,
      `// week ${open15}: she took the Packers`,
      `  // ${open15}: ['GB', 'P'],`,
    ]
    for (const c of cases) {
      const hit = pairsOpenWeekWithTeam(c).length > 0
      const asStory = new RegExp(`\\b${open15}\\s*:\\s*\\[`).test(c)
      expect(hit || asStory, c).toBe(true)
    }
  })
})

describe('the raw fixture is exactly what the generator writes', () => {
  const raw = readFileSync('src/data/demo/fixtures/demo-season.json', 'utf8')
  it('equals the canonical text (nothing the schema would strip but the bundle ships)', () => {
    expect(canonicalFixtureText(raw)).toBe(raw)
  })
  it('FAILS for a planted unknown field on a stub, a new top-level key, and a blob', () => {
    const base = JSON.parse(raw)
    const stub = structuredClone(base)
    stub.hiddenPicks.push({ playerId: 'x', week: 15, teamId: 'GB' })
    const topLevel = { ...structuredClone(base), extra: { teamId: 'GB' } }
    const blob = { ...structuredClone(base), note: Buffer.from('15 GB').toString('base64') }
    for (const planted of [stub, topLevel, blob]) {
      const text = JSON.stringify(planted, null, 2) + '\n'
      expect(canonicalFixtureText(text)).not.toBe(text)
    }
  })
})

describe('local pending picks never reach git', () => {
  it('git ls-files lists nothing under data/local/, nothing like pending picks, data/pending.json or picks-week*.json', () => {
    if (!existsSync('.git')) return
    const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n')
    expect(
      tracked.filter(
        (f) =>
          f.startsWith('data/local/') ||
          /pending[-_ .]?picks|(^|\/)data\/pending\.json$|(^|\/)picks-week[^/]*\.json$/i.test(f),
      ),
    ).toEqual([])
  })
})
