import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SeasonSnapshotSchema, unlockedWeeks } from '../../src/domain'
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

describe('no per-pick test names a team for an open week', () => {
  const SKIP = /(sealed|storySeal|generator|sealScan)\.test\.ts$/
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const f = join(dir, n)
      if (statSync(f).isDirectory()) return n === 'fixtures' ? [] : files(f)
      return /\.test\.tsx?$/.test(n) && !SKIP.test(n) ? [f] : []
    })
  it('no line pairs an open week with a quoted team id', () => {
    const bad: string[] = []
    for (const f of [...files('src'), ...files('tests/unit')]) {
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          for (const w of open.keys()) {
            if (
              new RegExp(`\\bweek\\W{0,3}${w}\\b`, 'i').test(line) &&
              /['"][A-Z]{2,3}['"]/.test(line)
            ) {
              bad.push(`${f}:${i + 1}`)
            }
          }
        })
    }
    expect(bad, `a test names a team for an open week: ${bad.join(', ')}`).toEqual([])
  })
})

describe('local pending picks never reach git', () => {
  it('git ls-files lists nothing under data/local/ or named pending-picks*', () => {
    if (!existsSync('.git')) return
    const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n')
    expect(tracked.filter((f) => f.startsWith('data/local/') || /pending-picks/.test(f))).toEqual(
      [],
    )
  })
})
