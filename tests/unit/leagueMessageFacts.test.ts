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
 * This note is the week 12 review, written once the week was final. Past weeks
 * are public, so it names picks freely; it names no week 13 pick.
 */
const WEEK = 12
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
const body = source.slice(source.indexOf('const WEEK_12_REVIEW'), source.indexOf('export function'))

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

const DAL = '2026-w12-PHI-at-DAL'
const dallas = SCORING[DAL]!
const scoreAt = (plays: typeof dallas, quarter: number, clock: string) =>
  plays.find(([q, c]) => q === quarter && c === clock)!

describe('the commissioner’s week 12 review states only true things', () => {
  it('is written with week 12 settled and week 13 unplayed', () => {
    expect(pinnedThrough).toBe(WEEK)
    for (const g of week(12)) expect(FINALS[g.id], g.id).toBeDefined()
    for (const g of week(13)) expect(FINALS[g.id], g.id).toBeUndefined()
    expect(paragraphs).toHaveLength(10)
  })

  it('“Two funerals this week … Allison and Melanie are dead. They put their last lives on Dallas on Thanksgiving”', () => {
    const out = season.profiles
      .filter((p) => eliminatedWeekOf(p.playerId, WEEK) === WEEK)
      .map((p) => p.displayName)
    expect(firstNames(out)).toEqual(['Allison', 'Melanie'])
    expect(on(12, 'DAL')).toEqual(['Allison', 'Melanie'])
    expect(livesAfter(11).get('Allison Petty')).toBe(1)
    expect(livesAfter(11).get('Melanie Moeller')).toBe(1)
    expect(at(season.games.find((g) => g.id === DAL)!.kickoffAt)).toBe(
      'Thursday, November 26 at 3:30 PM',
    )
  })

  it('“Dallas led 28–10 at half time. Dallas led 38–24 with ten minutes to play. Dallas lost 39–38 on a 59-yard field goal with two seconds left”', () => {
    expect(dallas.filter(([q]) => q <= 2).at(-1)![3]).toEqual([10, 28])
    expect(scoreAt(dallas, 4, '10:11')[3]).toEqual([24, 38])
    expect(FINALS[DAL]).toEqual([39, 38])
    expect(dallas.at(-1)).toEqual([4, '0:02', 'PHI', [39, 38], 'Jake Elliott 59 Yd Field Goal'])
  })

  it('“They went for two twice in the last ten minutes and failed both times. They needed a blocked punt for one touchdown”', () => {
    const failed = dallas.filter(
      ([, , team, , text]) => team === 'PHI' && /Two-Point.*Failed/.test(text),
    )
    expect(failed.map(([q, c]) => [q, c])).toEqual([
      [4, '9:09'],
      [4, '2:10'],
    ])
    expect(dallas.some(([, , team, , text]) => team === 'PHI' && /blocked punt/.test(text))).toBe(
      true,
    )
  })

  it('“Dallas’s own kicker hit from 59 yards in the third quarter, and then Philadelphia’s kicker hit from 59 to win it”', () => {
    expect(dallas.find(([, , , , text]) => /^Brandon Aubrey 59 Yd Field Goal/.test(text))![0]).toBe(
      3,
    )
    expect(dallas.at(-1)![4]).toMatch(/^Jake Elliott 59 Yd Field Goal/)
  })

  it('“This league has now picked the Cowboys 24 times and they are 0 for 24. Dallas has won five games this season, one of them by 17 over these same Eagles in week 7, when not one of you had them”', () => {
    const onDallas = season.picks.filter((p) => p.teamId === 'DAL' && p.week <= WEEK)
    expect(onDallas).toHaveLength(24)
    expect(onDallas.every(lost)).toBe(true)
    expect(record('DAL', WEEK)).toBe('5-7')
    expect(FINALS['2026-w07-DAL-at-PHI']).toEqual([38, 21])
    expect(38 - 21).toBe(17)
    expect(crowd(7, 'DAL')).toBe(0)
  })

  it('“Seven of the 27 headstones out there say Dallas on them”', () => {
    const dead = season.profiles.filter((p) => eliminatedWeekOf(p.playerId, WEEK) !== null)
    expect(dead).toHaveLength(27)
    const byDallas = dead.filter((p) => {
      const w = eliminatedWeekOf(p.playerId, WEEK)!
      return season.picks.some(
        (x) => x.playerId === p.playerId && x.week === w && x.teamId === 'DAL',
      )
    })
    expect(byDallas).toHaveLength(7)
  })

  it('“Allison won her first game of the season by one point and lost her last by one point”', () => {
    expect(pickOf('Allison Petty', 1)!.teamId).toBe('DET')
    expect(FINALS['2026-w01-NO-at-DET']).toEqual([30, 31])
    expect(FINALS[DAL]![0] - FINALS[DAL]![1]).toBe(1)
  })

  it('“In week 2 she picked the Philadelphia Eagles, alone, and they won, and she lived. On Thursday the Eagles came back for her”', () => {
    const pick = pickOf('Melanie Moeller', 2)!
    expect(pick.teamId).toBe('PHI')
    expect(crowd(2, 'PHI')).toBe(1)
    expect(lost(pick)).toBe(false)
    expect(season.games.find((g) => g.id === DAL)!.awayTeamId).toBe('PHI')
  })

  it('“Each of them won nine games out of twelve”', () => {
    for (const name of ['Allison Petty', 'Melanie Moeller']) {
      const picks = season.picks.filter((p) => nameOf(p.playerId) === name && p.week <= WEEK)
      expect(picks, name).toHaveLength(12)
      expect(
        picks.filter((p) => !lost(p)),
        name,
      ).toHaveLength(9)
    }
  })

  it('“Cindy and Dominic are alive … They trailed Indianapolis 30–20 in the fourth quarter and won 34–30 on a 67-yard punt return … two of your lives”', () => {
    expect(on(12, 'NYG')).toEqual(['Cindy', 'Dominic'])
    const plays = SCORING['2026-w12-NYG-at-IND']!
    expect(scoreAt(plays, 4, '13:53')[3]).toEqual([20, 30])
    expect(FINALS['2026-w12-NYG-at-IND']).toEqual([34, 30])
    expect(plays.at(-1)![2]).toBe('NYG')
    expect(plays.at(-1)![4]).toMatch(/^Xavier Gipson 67 Yd Punt Return/)
    expect(after.get('Cindy Mendoza')).toBeGreaterThan(0)
    expect(after.get('Dominic Green')).toBeGreaterThan(0)
  })

  it('“Tracy took Washington by herself … Arizona turned the ball over six times. Washington scored two touchdowns eleven seconds apart, the second on a kickoff Arizona dropped, and won 27–17”', () => {
    expect(on(12, 'WAS')).toEqual(['Tracy'])
    expect(TURNOVERS['2026-w12-WAS-at-ARI']!.ARI).toBe(6)
    const plays = SCORING['2026-w12-WAS-at-ARI']!
    const i = plays.findIndex(([, , , , text]) => /Fumble Return/.test(text))
    // 7:26 and 7:15 of the fourth: the touchdown, then the kickoff that followed it.
    expect([plays[i - 1]![0], plays[i - 1]![1], plays[i - 1]![2]]).toEqual([4, '7:26', 'WAS'])
    expect([plays[i]![0], plays[i]![1], plays[i]![2]]).toEqual([4, '7:15', 'WAS'])
    expect(plays[i - 1]![4]).toMatch(/Yd Rush/)
    expect(FINALS['2026-w12-WAS-at-ARI']).toEqual([27, 17])
  })

  it('“Denver scored 5 points in Pittsburgh … Tracy won with Denver in week 7”', () => {
    expect(FINALS['2026-w12-DEN-at-PIT']).toEqual([5, 27])
    const pick = pickOf('Tracy Nelson', 7)!
    expect(pick.teamId).toBe('DEN')
    expect(lost(pick)).toBe(false)
  })

  it('names nobody who is not part of the week: no Joey, no Maya', () => {
    expect(body).not.toMatch(/Joey|Maya|Bears/)
  })

  it('“27 graves and three of you. Cindy has two lives. Dominic and Tracy have one each”', () => {
    expect(onLives(0)).toHaveLength(27)
    expect(onLives(2)).toEqual(['Cindy'])
    expect(onLives(1)).toEqual(['Dominic', 'Tracy'])
    expect(onLives(3)).toEqual([])
  })

  it('“You had won twenty in a row before Thursday, and Death had been checking his watch for a month”', () => {
    // Weeks 8 to 11: twenty picks, twenty wins, nobody silent; then Thursday's Dallas game.
    const run = [8, 9, 10, 11].flatMap((w) => picksIn(w))
    expect(run).toHaveLength(20)
    expect(run.some(lost)).toBe(false)
    for (const w of [8, 9, 10, 11]) expect(livesAfter(w)).toEqual(livesAfter(7))
    const firstPicked = week(12).find((g) => picksIn(12).some((p) => p.gameId === g.id))!
    expect(firstPicked.id).toBe(DAL)
  })

  it('“Cindy is the only one of you who has never picked Dallas”', () => {
    const never = ['Cindy Mendoza', 'Dominic Green', 'Tracy Nelson'].filter(
      (name) => !season.picks.some((p) => nameOf(p.playerId) === name && p.teamId === 'DAL'),
    )
    expect(never).toEqual(['Cindy Mendoza'])
  })

  it('“Week 13: DM me your pick on Teams before 7:10 PM Thursday, December 3 … there are only four lives left in this league”', () => {
    expect(at(lockOf(13).toISOString())).toBe('Thursday, December 3 at 7:10 PM')
    expect([...after.values()].reduce((a, b) => a + b, 0)).toBe(4)
  })

  it('“Three of you left … there is one winner. Nobody goes out together … until exactly one of you survives a week … There are no co-champions here”', () => {
    const settings = (
      season as unknown as { league: { settings: { simultaneousEliminationPolicy: string } } }
    ).league.settings
    expect(settings.simultaneousEliminationPolicy).toBe('play-it-out')
    expect(onLives(1).length + onLives(2).length + onLives(3).length).toBe(3)
    const doc = readFileSync(new URL('../../docs/survivor-rules.md', import.meta.url), 'utf8')
    const players = doc.slice(
      doc.indexOf('<!-- begin-player-rules -->'),
      doc.indexOf('<!-- end-player-rules -->'),
    )
    expect(players).toMatch(/until exactly one of them survives a week/)
  })

  it('“If week 18 ends with more than one of you still in it, or takes all of you at once, the tiebreaker settles it, not me: most lives left, then season point margin … then week 18 on its own”', () => {
    expect((season as unknown as { season: { endWeek: number } }).season.endWeek).toBe(18)
    const doc = readFileSync(new URL('../../docs/survivor-rules.md', import.meta.url), 'utf8')
    const players = doc.slice(
      doc.indexOf('<!-- begin-player-rules -->'),
      doc.indexOf('<!-- end-player-rules -->'),
    )
    expect(players).toMatch(
      /after week 18, or everyone left goes out together in it, the \*\*tiebreaker\*\* decides/,
    )
    expect(players).toMatch(
      /\*\*most lives left\*\*, then the \*\*biggest season point margin\*\*[\s\S]*then the \*\*biggest point margin in week 18\*\* alone/,
    )
  })

  it('“Through week 12, Cindy leads on both: two lives, plus 127. Tracy is plus 109 and Dominic plus 107. Twelve weeks of picking, and the gap between them is a safety”', () => {
    const margin = (name: string) =>
      season.picks
        .filter((p) => nameOf(p.playerId) === name && p.week <= WEEK)
        .reduce((sum, p) => {
          const game = season.games.find((g) => g.id === p.gameId)!
          const [away, home] = FINALS[p.gameId]!
          return sum + (game.homeTeamId === p.teamId ? home - away : away - home)
        }, 0)
    expect(margin('Cindy Mendoza')).toBe(127)
    expect(margin('Tracy Nelson')).toBe(109)
    expect(margin('Dominic Green')).toBe(107)
    expect(margin('Tracy Nelson') - margin('Dominic Green')).toBe(2) // a safety
    expect(after.get('Cindy Mendoza')).toBe(2)
    expect(after.get('Tracy Nelson')).toBe(1)
    expect(after.get('Dominic Green')).toBe(1)
    expect(pinnedThrough).toBe(WEEK)
  })

  it('names no week 13 pick: no paragraph naming a player names the team they took', () => {
    // Week 13 picks arrive while this note is up; it was written before them and
    // must not give one away. (The app reveals them itself at the lock.)
    const words: Record<string, RegExp> = {
      DEN: /Denver|Broncos/,
      TB: /Tampa|Buccaneers|Bucs/,
    }
    for (const pick of picksIn(13)) {
      const first = nameOf(pick.playerId).split(' ')[0]!
      const team = words[pick.teamId]
      expect(team, `add ${pick.teamId}'s names to this guard`).toBeDefined()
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
