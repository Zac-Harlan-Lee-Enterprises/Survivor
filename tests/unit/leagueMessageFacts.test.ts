import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  FINALS,
  SCORING,
  TURNOVERS,
  crowd,
  eliminatedWeekOf,
  lost,
  livesAfter,
  nameOf,
  pickOf,
  picksIn,
  pinnedThrough,
  record,
  season,
} from './seasonFacts'

/**
 * The commissioner's note states facts about the league to the people they are
 * about, so every one of them is asserted here against the season: the
 * pinned finals and scoring plays, and the recorded picks. Death's habits are
 * the only fiction in it. When these fail, the note needs rewriting — that is
 * the signal working, not a broken test.
 *
 * This note is the week 13 review, written once every picked game was final.
 * Past weeks are public, so it names picks freely; it names no week 14 pick.
 */
const WEEK = 13
const after = livesAfter(WEEK)
const firstNames = (names: string[]) => names.map((n) => n.split(' ')[0]!).sort()
const onLives = (n: number) =>
  firstNames([...after.entries()].filter(([, l]) => l === n).map(([name]) => name))
const on = (w: number, team: string) =>
  firstNames(
    picksIn(w)
      .filter((p) => p.teamId === team)
      .map((p) => nameOf(p.playerId)),
  )
const week = (w: number) =>
  [...season.games.filter((g) => g.week === w)].sort((a, b) =>
    a.kickoffAt.localeCompare(b.kickoffAt),
  )
const lockOf = (w: number) => new Date(new Date(week(w)[0]!.kickoffAt).getTime() - 5 * 60_000)
const at = (iso: string) =>
  new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
const source = readFileSync(
  new URL('../../src/features/league-home/LeagueMessage.tsx', import.meta.url),
  'utf8',
)
const body = source.slice(source.indexOf('const WEEK_13_REVIEW'), source.indexOf('export function'))

// Paragraphs of the note, read from the TSX source: each string literal in
// `lines: [...]` is one paragraph, plus the callout. Never split on '.'.
const unescape = (lit: string) =>
  lit
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\(['"\\])/g, '$1')
const literals = (chunk: string) =>
  [...chunk.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)].map((m) => unescape(m[1]!))
const linesChunk = body.slice(
  body.indexOf('lines: ['),
  body.indexOf('],', body.indexOf('lines: [')),
)
const calloutChunk = body.slice(body.indexOf('callout:'))
const paragraphs = [
  ...literals(linesChunk.slice('lines: ['.length)),
  ...literals(calloutChunk.slice('callout:'.length)),
]

const DEN = '2026-w13-MIA-at-DEN'
const TB = '2026-w13-LAC-at-TB'
const ARI = '2026-w13-PHI-at-ARI'
/** Season point margin through a week: what each picked team won by, minus what it lost by. */
const margin = (name: string, through: number) =>
  season.picks
    .filter((p) => nameOf(p.playerId) === name && p.week <= through)
    .reduce((sum, p) => {
      const game = season.games.find((g) => g.id === p.gameId)!
      const [away, home] = FINALS[p.gameId]!
      return sum + (game.homeTeamId === p.teamId ? home - away : away - home)
    }, 0)
/** Wins in a row ending at WEEK. */
const streak = (name: string) => {
  let n = 0
  for (let w = WEEK; w >= 1; w--) {
    const pick = pickOf(name, w)
    if (!pick || lost(pick)) break
    n += 1
  }
  return n
}

describe('the commissioner’s week 13 review states only true things', () => {
  it('is written with every picked week 13 game final, Monday night and week 14 unplayed', () => {
    expect(pinnedThrough).toBe(WEEK)
    const monday = week(13).at(-1)!
    expect(monday.id).toBe('2026-w13-DAL-at-SEA')
    expect(crowd(13, 'DAL') + crowd(13, 'SEA')).toBe(0)
    for (const g of week(13).slice(0, -1)) expect(FINALS[g.id], g.id).toBeDefined()
    expect(FINALS[monday.id]).toBeUndefined()
    for (const g of week(14)) expect(FINALS[g.id], g.id).toBeUndefined()
    expect(paragraphs).toHaveLength(6)
  })

  it('“Nobody died. All three of you won”', () => {
    expect(livesAfter(13)).toEqual(livesAfter(12))
    expect(picksIn(13)).toHaveLength(3)
    expect(picksIn(13).some(lost)).toBe(false)
  })

  it('“Last week I called Denver’s 5 points in Pittsburgh a shoe size. So Cindy and Dominic picked Denver, and Denver scored 41. Miami did not find the end zone until it was 41–3”', () => {
    expect(FINALS['2026-w12-DEN-at-PIT']).toEqual([5, 27])
    expect(on(13, 'DEN')).toEqual(['Cindy', 'Dominic'])
    expect(FINALS[DEN]).toEqual([10, 41])
    const plays = SCORING[DEN]!
    const miami = plays.filter(([, , team]) => team === 'MIA')
    expect(miami.map(([, , , , text]) => /Field Goal/.test(text))).toEqual([true, false])
    const i = plays.indexOf(miami[1]!)
    expect(plays[i - 1]![3]).toEqual([3, 41])
  })

  it('“Tracy took Tampa Bay, alone, one week after Tampa lost at home by 18 … the Chargers are 1–11 and scored four field goals and nothing else”', () => {
    expect(on(13, 'TB')).toEqual(['Tracy'])
    expect(FINALS['2026-w12-CAR-at-TB']).toEqual([38, 20])
    expect(38 - 20).toBe(18)
    expect(record('LAC', WEEK)).toBe('1-11')
    const chargers = SCORING[TB]!.filter(([, , team]) => team === 'LAC')
    expect(chargers).toHaveLength(4)
    expect(chargers.every(([, , , , text]) => /Field Goal/.test(text))).toBe(true)
    expect(FINALS[TB]).toEqual([12, 20])
  })

  it('“Last week her opponent turned it over six times … Miami are 1–11 as well. Three of you, two opponents, two wins between them”', () => {
    expect(on(12, 'WAS')).toEqual(['Tracy'])
    expect(TURNOVERS['2026-w12-WAS-at-ARI']!.ARI).toBe(6)
    expect(record('MIA', WEEK)).toBe('1-11')
    expect(new Set(picksIn(13).map((p) => p.gameId))).toEqual(new Set([DEN, TB]))
  })

  it('“Philadelphia beat Dallas 39–38 last week and buried Allison and Melanie. This week Philadelphia led 28–14, gave up a 91-yard touchdown with three and a half minutes left, and lost. 39–38”', () => {
    expect(FINALS['2026-w12-PHI-at-DAL']).toEqual([39, 38])
    const out = season.profiles
      .filter((p) => eliminatedWeekOf(p.playerId, WEEK) === 12)
      .map((p) => p.displayName)
    expect(firstNames(out)).toEqual(['Allison', 'Melanie'])
    expect(on(12, 'DAL')).toEqual(['Allison', 'Melanie'])
    const plays = SCORING[ARI]!
    expect(plays.some(([, , , score]) => score[0] === 28 && score[1] === 14)).toBe(true)
    const bomb = plays.find(([, , , , text]) => /91 Yd pass/.test(text))!
    expect([bomb[0], bomb[1], bomb[2]]).toEqual([4, '3:29', 'ARI'])
    expect(FINALS[ARI]).toEqual([38, 39])
  })

  it('“still 27 graves and three of you. Cindy has two lives; Dominic and Tracy have one each”', () => {
    expect(onLives(0)).toHaveLength(27)
    expect(onLives(2)).toEqual(['Cindy'])
    expect(onLives(1)).toEqual(['Dominic', 'Tracy'])
    expect(onLives(3)).toEqual([])
  })

  it('“Dominic has won eight in a row on his last life and Tracy seven”', () => {
    expect(streak('Dominic Green')).toBe(8)
    expect(livesAfter(13 - 8).get('Dominic Green')).toBe(1)
    expect(streak('Tracy Nelson')).toBe(7)
    expect(livesAfter(13 - 7).get('Tracy Nelson')).toBe(1)
  })

  it('“One winner, nobody goes out together, and if week 18 ends with more than one of you it goes to lives, then point margin”', () => {
    const settings = (
      season as unknown as { league: { settings: { simultaneousEliminationPolicy: string } } }
    ).league.settings
    expect(settings.simultaneousEliminationPolicy).toBe('play-it-out')
    expect((season as unknown as { season: { endWeek: number } }).season.endWeek).toBe(18)
    const doc = readFileSync(new URL('../../docs/survivor-rules.md', import.meta.url), 'utf8')
    const players = doc.slice(
      doc.indexOf('<!-- begin-player-rules -->'),
      doc.indexOf('<!-- end-player-rules -->'),
    )
    expect(players).toMatch(/There is one winner\. Nobody goes out together\./)
    expect(players).toMatch(/\*\*most lives left\*\*, then the \*\*biggest season point margin\*\*/)
  })

  it('“Cindy plus 158, Dominic plus 138, Tracy plus 117. Last week Tracy led Dominic by a safety. Now she trails him by three touchdowns”', () => {
    expect(margin('Cindy Mendoza', 13)).toBe(158)
    expect(margin('Dominic Green', 13)).toBe(138)
    expect(margin('Tracy Nelson', 13)).toBe(117)
    expect(margin('Tracy Nelson', 12) - margin('Dominic Green', 12)).toBe(2)
    expect(margin('Dominic Green', 13) - margin('Tracy Nelson', 13)).toBe(21)
  })

  it('“Week 14: DM me your pick on Teams before 7:10 PM Thursday, December 10 … there are still only four left”', () => {
    expect(at(lockOf(14).toISOString())).toBe('Thursday, December 10 at 7:10 PM')
    expect([...after.values()].reduce((a, b) => a + b, 0)).toBe(4)
  })

  it('names nobody who is not part of the week: no Joey, no Maya', () => {
    expect(body).not.toMatch(/Joey|Maya|Bears/)
  })

  it('names no week 14 pick: no paragraph naming a player names the team they took', () => {
    // Week 14 picks arrive while this note is up; it was written before them and
    // must not give one away. (The app reveals them itself at the lock.) A
    // failure here after a pick is recorded means: read that paragraph again.
    const words: Record<string, RegExp> = {
      ARI: /Arizona|Cardinals/,
      ATL: /Atlanta|Falcons/,
      BAL: /Baltimore|Ravens/,
      BUF: /Buffalo|Bills/,
      CAR: /Carolina|Panthers/,
      CHI: /Chicago|Bears/,
      CIN: /Cincinnati|Bengals/,
      CLE: /Cleveland|Browns/,
      DAL: /Dallas|Cowboys/,
      DEN: /Denver|Broncos/,
      DET: /Detroit|Lions/,
      GB: /Green Bay|Packers/,
      HOU: /Houston|Texans/,
      IND: /Indianapolis|Colts/,
      JAX: /Jacksonville|Jaguars/,
      KC: /Kansas City|Chiefs/,
      LAC: /Chargers/,
      LAR: /Rams/,
      LV: /Las Vegas|Raiders/,
      MIA: /Miami|Dolphins/,
      MIN: /Minnesota|Vikings/,
      NE: /New England|Patriots/,
      NO: /New Orleans|Saints/,
      NYG: /Giants/,
      NYJ: /Jets/,
      PHI: /Philadelphia|Eagles/,
      PIT: /Pittsburgh|Steelers/,
      SEA: /Seattle|Seahawks/,
      SF: /San Francisco|49ers/,
      TB: /Tampa|Buccaneers|Bucs/,
      TEN: /Tennessee|Titans/,
      WAS: /Washington|Commanders/,
    }
    for (const pick of picksIn(14)) {
      const first = nameOf(pick.playerId).split(' ')[0]!
      const team = words[pick.teamId]
      expect(team, pick.teamId).toBeDefined()
      for (const para of paragraphs.filter((x) => x.includes(first)))
        expect(para, `${first}: ${pick.teamId}`).not.toMatch(team!)
    }
    // The guard can see a leak.
    expect('Cindy took Denver').toMatch(words.DEN!)
  })

  it('says nothing of messages or pick times', () => {
    expect(body).not.toMatch(/\b(messag|nudg|remind|chas)\w*/i)
    expect(body.replaceAll('late commissioner', '')).not.toMatch(/\b(sent|submitted|early|late)\b/i)
  })
})
