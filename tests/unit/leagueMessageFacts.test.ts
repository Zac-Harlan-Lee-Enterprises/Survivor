import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  FINALS,
  gamesById,
  livesAfter,
  nameOf,
  picksIn,
  pinnedThrough,
  record,
  winnerOf,
  season,
} from './seasonFacts'

/**
 * The commissioner's note states facts about the league to the people they are
 * about, so every one of them is asserted here against the season: the
 * pinned finals and scoring plays, and the recorded picks. Death's habits are
 * the only fiction in it. When these fail, the note needs rewriting — that is
 * the signal working, not a broken test.
 *
 * This note is the week 14 picks note, written once all three picks were public
 * (the Thursday, December 10 lock has passed) and before any picked week 14
 * game was played. It states no week 14 result.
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
const body = source.slice(source.indexOf('const WEEK_14_PICKS'), source.indexOf('export function'))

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

const CHI_AT_MIA = '2026-w14-CHI-at-MIA'
const TEN_AT_DET = '2026-w14-TEN-at-DET'
/** Sunday's two picked games, which settle week 14 for the league. */
const SUNDAY = [CHI_AT_MIA, TEN_AT_DET]
const fallsTo = (name: string, lostPick: boolean) => after.get(name)! - (lostPick ? 1 : 0)
/** Picks in a week that went against `team`: the opponent was picked, `team` was not. */
const against = (w: number, team: string) =>
  picksIn(w).filter((p) => {
    const g = gamesById.get(p.gameId)!
    return (g.homeTeamId === team || g.awayTeamId === team) && p.teamId !== team
  })
/** Games a team had scheduled through week 14, in week order. */
const gamesOf = (team: string) =>
  season.games
    .filter((g) => g.week <= 14 && (g.homeTeamId === team || g.awayTeamId === team))
    .sort((a, b) => a.week - b.week)
const wins = (team: string) => Number(record(team, WEEK).split('-')[0])
/** Every game a team played through week 13 has its final pinned, so its record is whole. */
const recordIsWhole = (team: string) =>
  gamesOf(team)
    .filter((g) => g.week <= WEEK)
    .every((g) => g.id in FINALS)

describe('the commissioner’s week 14 picks note states only true things', () => {
  it('is written with all three week 14 picks in and no week 14 result pinned', () => {
    expect(pinnedThrough).toBe(WEEK)
    expect(picksIn(14)).toHaveLength(3)
    for (const g of week(14)) expect(FINALS[g.id], g.id).toBeUndefined()
    // The Thursday lock has passed: the first week 14 kickoff is MIN at NE.
    expect(week(14)[0]!.id).toBe('2026-w14-MIN-at-NE')
    expect(at(lockOf(14).toISOString())).toBe('Thursday, December 10 at 7:10 PM')
    expect(paragraphs).toHaveLength(6)
  })

  it('“All three picks are in”: Cindy and Tracy on Chicago at Miami, Dominic on Detroit at home to Tennessee', () => {
    expect(on(14, 'CHI')).toEqual(['Cindy', 'Tracy'])
    expect(on(14, 'DET')).toEqual(['Dominic'])
    expect(new Set(picksIn(14).map((p) => p.gameId))).toEqual(new Set(SUNDAY))
    const chi = gamesById.get(CHI_AT_MIA)!
    expect([chi.awayTeamId, chi.homeTeamId]).toEqual(['CHI', 'MIA'])
    const det = gamesById.get(TEN_AT_DET)!
    expect([det.awayTeamId, det.homeTeamId]).toEqual(['TEN', 'DET'])
  })

  it('“Miami are 1–11 and Tennessee 2–10 … three wins between them. Last week it was two”', () => {
    for (const t of ['MIA', 'TEN', 'LAC']) expect(recordIsWhole(t), t).toBe(true)
    expect(record('MIA', WEEK)).toBe('1-11')
    expect(record('TEN', WEEK)).toBe('2-10')
    expect(wins('MIA') + wins('TEN')).toBe(3)
    // Week 13's two opponents were Miami (Denver) and the Chargers (Tampa Bay).
    expect(new Set(picksIn(13).map((p) => p.gameId))).toEqual(
      new Set(['2026-w13-MIA-at-DEN', '2026-w13-LAC-at-TB']),
    )
    expect(record('LAC', WEEK)).toBe('1-11')
    expect(wins('MIA') + wins('LAC')).toBe(2)
  })

  it('“Death asked if there is a rule against picking on the weak. I wrote the rules. There is not”', () => {
    // validatePick accepts picks on and against winless teams regardless of
    // record: src/domain/rules/picks.test.ts, "does not care how good either
    // team is". Here: no rejection code it can return is about team strength.
    const source = readFileSync(new URL('../../src/domain/rules/picks.ts', import.meta.url), 'utf8')
    const codes = [...source.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]!)
    expect(codes).toContain('TEAM_ALREADY_USED')
    expect(codes.length).toBeGreaterThan(5)
    for (const code of codes) expect(code).not.toMatch(/WEAK|STRONG|RECORD|RANK|WINLESS|FAVOU?RITE/)
    // And the week 14 picks themselves are teams their players had not used.
    for (const p of picksIn(14))
      expect(
        season.picks.filter(
          (q) => q.playerId === p.playerId && q.week < 14 && q.teamId === p.teamId,
        ),
      ).toHaveLength(0)
  })

  it('“Cindy has now picked whoever plays Miami in eight of its thirteen games”', () => {
    const miami = gamesOf('MIA')
    expect(miami).toHaveLength(13)
    expect(miami.map((g) => g.week)).not.toContain(6)
    const cindy = season.picks.filter((p) => nameOf(p.playerId) === 'Cindy Mendoza')
    const opposing = miami.filter((g) => cindy.some((p) => p.gameId === g.id && p.teamId !== 'MIA'))
    expect(opposing.map((g) => g.week)).toEqual([2, 3, 4, 5, 9, 11, 13, 14])
    expect(cindy.some((p) => p.teamId === 'MIA')).toBe(false)
  })

  it('“the league has picked against Miami 62 times. Miami has been right twice, both in week 7, the only game it has won”', () => {
    const before = season.picks.filter((p) => {
      const g = gamesById.get(p.gameId)!
      return (
        g.week <= WEEK && (g.homeTeamId === 'MIA' || g.awayTeamId === 'MIA') && p.teamId !== 'MIA'
      )
    })
    expect(before).toHaveLength(60)
    const wrong = before.filter((p) => winnerOf(p.gameId) === 'MIA')
    expect(wrong).toHaveLength(2)
    expect(wrong.map((p) => p.week)).toEqual([7, 7])
    expect(wrong.map((p) => p.gameId)).toEqual(['2026-w07-MIA-at-NYJ', '2026-w07-MIA-at-NYJ'])
    expect(FINALS['2026-w07-MIA-at-NYJ']).toEqual([28, 25])
    // Nobody ever picked Miami itself, so these are all the picks that involved them.
    expect(season.picks.some((p) => p.teamId === 'MIA' && p.week <= WEEK)).toBe(false)
    expect(firstNames(against(14, 'MIA').map((p) => nameOf(p.playerId)))).toEqual([
      'Cindy',
      'Tracy',
    ])
    expect(before.length + against(14, 'MIA').length).toBe(62)
    // Miami's only win of the season is that one.
    expect(recordIsWhole('MIA')).toBe(true)
    expect(wins('MIA')).toBe(1)
    expect(winnerOf('2026-w07-MIA-at-NYJ')).toBe('MIA')
  })

  it('“Dominic took Detroit, alone, at home to Tennessee. Detroit has lost three games all year: Buffalo, Carolina and Chicago. Tennessee is not on the list”', () => {
    expect(on(14, 'DET')).toEqual(['Dominic'])
    const det = gamesById.get(TEN_AT_DET)!
    expect([det.awayTeamId, det.homeTeamId]).toEqual(['TEN', 'DET'])
    expect(recordIsWhole('DET')).toBe(true)
    expect(record('DET', WEEK)).toBe('9-3')
    const losses = gamesOf('DET')
      .filter((g) => g.week <= WEEK)
      .filter((g) => winnerOf(g.id) !== 'DET')
    const beatenBy = losses.map((g) => (g.homeTeamId === 'DET' ? g.awayTeamId : g.homeTeamId))
    expect(beatenBy).toEqual(['BUF', 'CAR', 'CHI'])
    expect(beatenBy).not.toContain('TEN')
  })

  it('“If Chicago loses, Cindy and Tracy lose together and only one of them is buried. If Detroit loses, Dominic goes”', () => {
    // Lives going into Sunday; a loss costs exactly one (the engine tests pin the
    // rest: src/domain/rules/engine.test.ts, "week 14 stakes").
    expect(onLives(0)).toHaveLength(27)
    expect(onLives(2)).toEqual(['Cindy'])
    expect(onLives(1)).toEqual(['Dominic', 'Tracy'])
    expect(after.get('Cindy Mendoza')).toBe(2)
    expect(after.get('Tracy Nelson')).toBe(1)
    expect(after.get('Dominic Green')).toBe(1)
    expect(fallsTo('Cindy Mendoza', true)).toBe(1)
    expect(fallsTo('Tracy Nelson', true)).toBe(0)
    expect(fallsTo('Dominic Green', true)).toBe(0)
    expect(on(14, 'CHI')).toEqual(['Cindy', 'Tracy'])
  })

  it('“If both lose, Tracy and Dominic go and Cindy wins the league, having lost”: one winner, nobody goes out together, and Cindy still has a life', () => {
    const settings = (
      season as unknown as { league: { settings: { simultaneousEliminationPolicy: string } } }
    ).league.settings
    expect(settings.simultaneousEliminationPolicy).toBe('play-it-out')
    expect(fallsTo('Cindy Mendoza', true)).toBeGreaterThan(0)
    const doc = readFileSync(new URL('../../docs/survivor-rules.md', import.meta.url), 'utf8')
    const players = doc.slice(
      doc.indexOf('<!-- begin-player-rules -->'),
      doc.indexOf('<!-- end-player-rules -->'),
    )
    expect(players).toMatch(/There is one winner\. Nobody goes out together\./)
    // Only the two Sunday games are picked, so only they settle the week.
    expect(new Set(picksIn(14).map((p) => p.gameId))).toEqual(new Set(SUNDAY))
  })

  it('“Two funerals and a trophy in one afternoon”: both Sunday games kick off at the same time', () => {
    const times = SUNDAY.map((id) => gamesById.get(id)!.kickoffAt)
    expect(new Set(times).size).toBe(1)
  })

  it('callout: “both kick off Sunday, December 13, at noon Central. Week 15 picks lock Thursday, December 17, at 7:10 PM Central, five minutes before San Francisco at the Chargers. A missing pick still costs a life”', () => {
    for (const id of SUNDAY)
      expect(at(gamesById.get(id)!.kickoffAt)).toBe('Sunday, December 13 at 12:00 PM')
    expect(at(lockOf(15).toISOString())).toBe('Thursday, December 17 at 7:10 PM')
    const opener = week(15)[0]!
    expect(opener.id).toBe('2026-w15-SF-at-LAC')
    expect(new Date(opener.kickoffAt).getTime() - lockOf(15).getTime()).toBe(5 * 60_000)
    const settings = (
      season as unknown as { league: { settings: { missingPickCountsAsMiss: boolean } } }
    ).league.settings
    expect(settings.missingPickCountsAsMiss).toBe(true)
  })

  it('names only the three players still alive, and nobody who is out', () => {
    const alive = ['Cindy', 'Dominic', 'Tracy']
    const text = paragraphs.join(' ')
    for (const first of alive) expect(text).toContain(first)
    for (const p of season.profiles) {
      const first = p.displayName.split(' ')[0]!
      if (alive.includes(first)) continue
      expect(text, first).not.toMatch(new RegExp(`\\b${first}\\b`))
    }
    expect(body).not.toMatch(/Joey|Maya/)
  })

  it('says nothing of messages or pick times', () => {
    expect(body).not.toMatch(/\b(messag|nudg|remind|chas)\w*/i)
    expect(body.replaceAll('late commissioner', '')).not.toMatch(/\b(sent|submitted|early|late)\b/i)
  })
})
