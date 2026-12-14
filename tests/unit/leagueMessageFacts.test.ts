import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  FINALS,
  SCORING,
  crowd,
  gamesById,
  livesAfter,
  lost,
  nameOf,
  pickOf,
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
 * This note is the week 14 review, written once every week 14 game somebody
 * picked was final (December 14; Monday night's PIT at JAX, picked by nobody,
 * still to play). It names no week 15 pick.
 */
const WEEK = 14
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
const body = source.slice(source.indexOf('const WEEK_14_REVIEW'), source.indexOf('export function'))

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
/** Sunday's two picked games, which settled week 14 for the league. */
const SUNDAY = [CHI_AT_MIA, TEN_AT_DET]
const CINDY = 'Cindy Mendoza'
const TRACY = 'Tracy Nelson'
const DOMINIC = 'Dominic Green'
/** Games a team had scheduled through WEEK, in week order. */
const gamesOf = (team: string) =>
  season.games
    .filter((g) => g.week <= WEEK && (g.homeTeamId === team || g.awayTeamId === team))
    .sort((a, b) => a.week - b.week)
/** Every game a team played through WEEK has its final pinned, so its record is whole. */
const recordIsWhole = (team: string) => gamesOf(team).every((g) => g.id in FINALS)
/** Season point margin through a week: what each picked team won by, minus what it lost by. */
const margin = (name: string, through: number) =>
  season.picks
    .filter((p) => nameOf(p.playerId) === name && p.week <= through)
    .reduce((sum, p) => {
      const game = gamesById.get(p.gameId)!
      const [away, home] = FINALS[p.gameId]!
      return sum + (game.homeTeamId === p.teamId ? home - away : away - home)
    }, 0)
/** Wins in a row ending at WEEK, every one of them picked on the player's last life. */
const lastLifeStreak = (name: string) => {
  let n = 0
  for (let w = WEEK; w >= 1; w--) {
    const pick = pickOf(name, w)
    if (!pick || lost(pick) || livesAfter(w - 1).get(name) !== 1) break
    n += 1
  }
  return n
}
const scoring = (id: string) => SCORING[id]!
/** [away, home] score after the last scoring play before the given quarter starts. */
const scoreBefore = (id: string, quarter: number) =>
  scoring(id)
    .filter(([q]) => q < quarter)
    .at(-1)![3]

describe('the commissioner’s week 14 review states only true things', () => {
  it('is written with every picked week 14 game final, Monday night and week 15 unplayed', () => {
    expect(pinnedThrough).toBe(WEEK)
    expect(picksIn(14)).toHaveLength(3)
    for (const id of SUNDAY) expect(FINALS[id], id).toBeDefined()
    const monday = week(14).at(-1)!
    expect(monday.id).toBe('2026-w14-PIT-at-JAX')
    expect(crowd(14, 'PIT') + crowd(14, 'JAX')).toBe(0)
    expect(FINALS[monday.id]).toBeUndefined()
    for (const g of week(14).slice(0, -1)) expect(FINALS[g.id], g.id).toBeDefined()
    for (const g of week(15)) expect(FINALS[g.id], g.id).toBeUndefined()
    expect(paragraphs).toHaveLength(5)
  })

  it('“Nobody died … two funerals and a trophy … Chicago and Detroit both won … watching Miami lose”', () => {
    const before = livesAfter(13)
    expect([...after.entries()]).toEqual([...before.entries()])
    expect(picksIn(14).filter(lost)).toHaveLength(0)
    expect(winnerOf(CHI_AT_MIA)).toBe('CHI')
    expect(winnerOf(TEN_AT_DET)).toBe('DET')
    // Last week's note: had both lost, Tracy and Dominic were buried and Cindy,
    // on her spare life, was the last one standing.
    expect(before.get(CINDY)).toBe(2)
    expect(before.get(TRACY)).toBe(1)
    expect(before.get(DOMINIC)).toBe(1)
  })

  it('“Cindy and Tracy took Chicago, who beat Miami 29–23. Miami kicked a field goal with 1:13 left to make it one score … They are 1–12”', () => {
    expect(on(14, 'CHI')).toEqual(['Cindy', 'Tracy'])
    const g = gamesById.get(CHI_AT_MIA)!
    expect([g.awayTeamId, g.homeTeamId]).toEqual(['CHI', 'MIA'])
    expect(FINALS[CHI_AT_MIA]).toEqual([29, 23])
    const last = scoring(CHI_AT_MIA).at(-1)!
    expect(last.slice(0, 4)).toEqual([4, '1:13', 'MIA', [29, 23]])
    expect(last[4]).toMatch(/Field Goal/)
    // Nine behind before the kick (two scores), six after (one).
    expect(scoring(CHI_AT_MIA).at(-2)![3]).toEqual([29, 20])
    expect(recordIsWhole('MIA')).toBe(true)
    expect(record('MIA', WEEK)).toBe('1-12')
  })

  it('“Cindy has picked against Miami in eight of their thirteen games and won all eight”', () => {
    const miami = gamesOf('MIA')
    expect(miami).toHaveLength(13)
    const cindy = season.picks.filter((p) => nameOf(p.playerId) === CINDY)
    expect(cindy.some((p) => p.teamId === 'MIA')).toBe(false)
    const opposing = cindy.filter((p) => miami.some((g) => g.id === p.gameId))
    expect(opposing.map((p) => p.week)).toEqual([2, 3, 4, 5, 9, 11, 13, 14])
    expect(opposing.filter(lost)).toHaveLength(0)
  })

  it('“Dominic took Detroit, who led Tennessee 31–10 and then let them score twice in the fourth quarter, the second with 1:56 to play. It finished 31–24”', () => {
    expect(pickOf(DOMINIC, 14)?.teamId).toBe('DET')
    expect(crowd(14, 'DET')).toBe(1)
    const g = gamesById.get(TEN_AT_DET)!
    expect([g.awayTeamId, g.homeTeamId]).toEqual(['TEN', 'DET'])
    expect(scoreBefore(TEN_AT_DET, 4)).toEqual([10, 31])
    const fourth = scoring(TEN_AT_DET).filter(([q]) => q === 4)
    expect(fourth.map(([, , team]) => team)).toEqual(['TEN', 'TEN'])
    expect(fourth.at(-1)![1]).toBe('1:56')
    expect(FINALS[TEN_AT_DET]).toEqual([24, 31])
  })

  it('“Dominic has now won nine straight on his last life … Tracy has won eight straight on her last life”', () => {
    expect(lastLifeStreak(DOMINIC)).toBe(9)
    expect(lastLifeStreak(TRACY)).toBe(8)
    // The streaks end where the life before it was lost.
    expect(lost(pickOf(DOMINIC, WEEK - 9)!)).toBe(true)
    expect(lost(pickOf(TRACY, WEEK - 8)!)).toBe(true)
  })

  it('“27 graves, three of you, four lives. Cindy has two; Dominic and Tracy one each”', () => {
    expect(onLives(0)).toHaveLength(27)
    expect(onLives(2)).toEqual(['Cindy'])
    expect(onLives(1)).toEqual(['Dominic', 'Tracy'])
    expect([...after.values()].reduce((a, b) => a + b, 0)).toBe(4)
  })

  it('“On point margin Cindy is plus 164, Dominic plus 145, Tracy plus 123 … and is still third”', () => {
    expect(margin(CINDY, WEEK)).toBe(164)
    expect(margin(DOMINIC, WEEK)).toBe(145)
    expect(margin(TRACY, WEEK)).toBe(123)
    // Tiebreak order: most lives, then margin. Tracy is level on lives with
    // Dominic and behind him on margin; Cindy has more lives than either.
    expect(after.get(TRACY)).toBe(after.get(DOMINIC))
    expect(after.get(CINDY)!).toBeGreaterThan(after.get(TRACY)!)
    expect(margin(TRACY, WEEK)).toBeLessThan(margin(DOMINIC, WEEK))
    const doc = readFileSync(new URL('../../docs/survivor-rules.md', import.meta.url), 'utf8')
    const players = doc.slice(
      doc.indexOf('<!-- begin-player-rules -->'),
      doc.indexOf('<!-- end-player-rules -->'),
    )
    expect(players).toMatch(/\*\*most lives left\*\*, then the \*\*biggest season point margin\*\*/)
  })

  it('callout: “Week 15 picks lock Thursday, December 17, at 7:10 PM Central, five minutes before San Francisco at the Chargers. A missing pick still costs a life, and there are only four left”', () => {
    expect(at(lockOf(15).toISOString())).toBe('Thursday, December 17 at 7:10 PM')
    const opener = week(15)[0]!
    expect(opener.id).toBe('2026-w15-SF-at-LAC')
    expect(new Date(opener.kickoffAt).getTime() - lockOf(15).getTime()).toBe(5 * 60_000)
    const settings = (
      season as unknown as { league: { settings: { missingPickCountsAsMiss: boolean } } }
    ).league.settings
    expect(settings.missingPickCountsAsMiss).toBe(true)
    expect([...after.values()].reduce((a, b) => a + b, 0)).toBe(4)
  })

  it('names only the three players still alive, and nobody who is out; no Joey, no Maya, no Bears', () => {
    const alive = ['Cindy', 'Dominic', 'Tracy']
    const text = paragraphs.join(' ')
    for (const first of alive) expect(text).toContain(first)
    for (const p of season.profiles) {
      const first = p.displayName.split(' ')[0]!
      if (alive.includes(first)) continue
      expect(text, first).not.toMatch(new RegExp(`\\b${first}\\b`))
    }
    expect(body).not.toMatch(/Joey|Maya|Bears/)
  })

  it('names no week 15 pick: no paragraph naming a player names the team they took', () => {
    // Week 15 picks arrive while this note is up; it was written before them and
    // must not give one away. A failure here after a pick is recorded means:
    // read that paragraph again.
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
    for (const pick of picksIn(15)) {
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
    expect(body).not.toMatch(/\b(messag|nudg|remind|chas|DM|Teams)\w*/)
    expect(body).not.toMatch(/\b(messag|nudg|remind|chas)\w*/i)
    expect(body.replaceAll('late commissioner', '')).not.toMatch(/\b(sent|submitted|early|late)\b/i)
  })
})
