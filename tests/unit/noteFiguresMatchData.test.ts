import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NFL_TEAMS } from '../../src/domain/teams'
import {
  FINALS,
  SCORING,
  gamesById,
  livesAfter,
  lost,
  nameOf,
  pickOf,
  pinnedThrough,
  record,
  season,
} from './seasonFacts'

/**
 * ZT-21. The commissioner's note is prose, and prose can be edited without the
 * test that guards it noticing: a figure changes in the text and the facts test
 * still passes because it asserts its own copy of the number. This test reads
 * the note as the page shows it, finds every figure in its paragraphs, and
 * compares each to the value the pinned results and recorded picks give for it:
 *
 *   margin       "<name> is plus 164"          season point margin
 *   streak       "<name> has won nine straight on her last life"
 *   graves       "27 graves"                   players with no lives left
 *   clock time   "with 1:13 left"              a scoring play of a game named alongside it
 *   score/record "29–23", "31–10", "1–12"      a final, a scoring play, or a team's record
 *   lock time    "Thursday, December 17, at 7:10 PM"   five minutes before that week's first kickoff
 *
 * It is written against the note's shape, not its words. It follows
 * `const note = <NAME>` in LeagueMessage.tsx to whichever note is current, takes
 * "the week the note reviews" from the pinned results themselves
 * (`pinnedThrough`), and names nobody: players are resolved from the season's
 * profiles. Next week's note needs no change here. Any digit in the note that
 * none of these rules claims is reported as an unchecked figure, so a new kind of
 * figure cannot slip in unguarded; extend `checkParagraph` to cover it.
 *
 * The last block proves the check is not vacuous: it alters each figure found,
 * one at a time, and requires the check to fail.
 */

const THROUGH = pinnedThrough

// ---- the note, as the page shows it ---------------------------------------

const source = readFileSync(
  new URL('../../src/features/league-home/LeagueMessage.tsx', import.meta.url),
  'utf8',
)
const noteName = /const note\s*=\s*([A-Z][A-Z0-9_]*)\b/.exec(source)?.[1]
const noteStart = noteName ? source.indexOf(`const ${noteName}`) : -1
const noteEnd = source.indexOf('\nexport function', noteStart)

/** Every string literal of the current note (heading, paragraphs, callout), comments dropped. */
const unescape = (lit: string) =>
  lit
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\(['"\\])/g, '$1')
const noteLiterals = (): string[] => {
  if (!noteName || noteStart < 0 || noteEnd < 0) return []
  const body = source
    .slice(source.indexOf('=', noteStart), noteEnd)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n')
  return [...body.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g)].map((m) =>
    unescape(m[1] ?? m[2] ?? ''),
  )
}
const paragraphs = noteLiterals()

// ---- the data each figure is held to --------------------------------------

const WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen',
  'nineteen', 'twenty',
] // prettier-ignore
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty']
/** "nine" -> 9, "27" -> 27, "twenty-seven" -> 27; NaN when it is not a count. */
const count = (raw: string): number => {
  const s = raw.toLowerCase()
  if (/^\d+$/.test(s)) return Number(s)
  const plain = WORDS.indexOf(s)
  if (plain >= 0) return plain
  const [tens, ones] = s.split('-')
  const t = TENS.indexOf(tens ?? '')
  const o = WORDS.indexOf(ones ?? '')
  return t >= 2 && o >= 1 && o <= 9 ? t * 10 + o : NaN
}

const after = livesAfter(THROUGH)
/** The one profile with this first name, or undefined (ambiguous or unknown). */
const playerByFirstName = (first: string) => {
  const found = season.profiles.filter((p) => p.displayName.split(' ')[0] === first)
  return found.length === 1 ? found[0]!.displayName : undefined
}
/** Season point margin through the reviewed week: what each pick's team won by, minus lost by. */
const margin = (name: string) =>
  season.picks
    .filter((p) => nameOf(p.playerId) === name && p.week <= THROUGH)
    .reduce((sum, p) => {
      const game = gamesById.get(p.gameId)!
      const [away, home] = FINALS[p.gameId]!
      return sum + (game.homeTeamId === p.teamId ? home - away : away - home)
    }, 0)
/** Wins in a row ending at the reviewed week, each picked on the player's last life. */
const lastLifeStreak = (name: string) => {
  let n = 0
  for (let w = THROUGH; w >= 1; w--) {
    const pick = pickOf(name, w)
    if (!pick || lost(pick) || livesAfter(w - 1).get(name) !== 1) break
    n += 1
  }
  return n
}
const graves = () => [...after.values()].filter((l) => l === 0).length
/** A team's record, only once every game it was scheduled through the week has its final. */
const wholeRecord = (teamId: string) => {
  const games = season.games.filter(
    (g) => g.week <= THROUGH && (g.homeTeamId === teamId || g.awayTeamId === teamId),
  )
  return games.every((g) => g.id in FINALS) ? record(teamId, THROUGH).replace(/-/g, '-') : null
}
const weekGames = (w: number) =>
  season.games.filter((g) => g.week === w).sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt))
/** When a week's picks lock, in Central time, as the note writes it: five minutes before the first kickoff. */
const lockOf = (w: number) => {
  const first = weekGames(w)[0]
  if (!first) return null
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(new Date(new Date(first.kickoffAt).getTime() - 5 * 60_000))
  const get = (t: string) => parts.find((p) => p.type === t)!.value
  return {
    weekday: get('weekday'),
    month: get('month'),
    day: get('day'),
    time: `${get('hour')}:${get('minute')} ${get('dayPeriod').toUpperCase()}`,
  }
}
const teamsMentioned = (text: string) =>
  NFL_TEAMS.filter((t) => new RegExp(`\\b(${t.location}|${t.name})\\b`).test(text)).map((t) => t.id)
/** Games of the reviewed week between two teams the paragraph names. */
const gamesNamedIn = (text: string) => {
  const named = new Set(teamsMentioned(text))
  return season.games.filter(
    (g) => g.week === THROUGH && named.has(g.homeTeamId) && named.has(g.awayTeamId),
  )
}

// ---- the check -------------------------------------------------------------

interface Figure {
  kind: string
  text: string
  /** The number as written, [start, end) in the paragraph; altering it must make the check fail. */
  span?: [number, number]
  problem?: string
}

const NUM = '(\\d+|[a-z]+(?:-[a-z]+)?)'
const MASK = '\u0000'

/** Every figure in a paragraph, with what is wrong with it, if anything. */
export function checkParagraph(paragraph: string): Figure[] {
  const figures: Figure[] = []
  let rest = paragraph
  const take = (
    re: RegExp,
    each: (m: RegExpExecArray & { indices: RegExpIndicesArray }) => Figure[],
  ) => {
    const matches = [...rest.matchAll(new RegExp(re.source, `${re.flags.replace('d', '')}dg`))]
    for (const m of matches as (RegExpExecArray & { indices: RegExpIndicesArray })[]) {
      figures.push(...each(m))
      rest = rest.slice(0, m.index) + MASK.repeat(m[0].length) + rest.slice(m.index + m[0].length)
    }
  }
  const at = (m: { indices: RegExpIndicesArray }, g: number): [number, number] => [
    m.indices[g]![0],
    m.indices[g]![1],
  ]
  const expectEq = (
    kind: string,
    m: { indices: RegExpIndicesArray; 0: string },
    g: number,
    shown: string,
    got: unknown,
    want: unknown,
    subject: string,
  ): Figure => ({
    kind,
    text: `${subject}: ${shown}`,
    span: at(m, g),
    ...(got === want
      ? {}
      : { problem: `${subject}: the note says ${shown}, the data gives ${want}` }),
  })

  // Week references: "Week 15" must be a week the season has reached or is about to.
  const weekRefs: { n: number; at: number }[] = []
  for (const m of paragraph.matchAll(/\b[Ww]eek (\d+)\b/g)) {
    weekRefs.push({ n: Number(m[1]), at: m.index })
  }
  take(/\b[Ww]eek (\d+)\b/, (m) => [
    expectEq(
      'week',
      m,
      1,
      m[1]!,
      Number(m[1]) >= 1 && Number(m[1]) <= THROUGH + 1 && weekGames(Number(m[1])).length > 0,
      true,
      'a week named in the note is one the season has reached or is about to',
    ),
  ])

  // Lock time: "Thursday, December 17, at 7:10 PM" for the week the note named last, else the next week.
  take(/\b([A-Z][a-z]+day), ([A-Z][a-z]+) (\d{1,2}), at (\d{1,2}:\d{2} [AP]M)/, (m) => {
    const named = weekRefs.filter((r) => r.at < m.index).at(-1)?.n ?? THROUGH + 1
    const lock = lockOf(named)
    const subject = `week ${named} picks lock`
    if (!lock) return [{ kind: 'lock', text: subject, problem: `${subject}: no such week` }]
    return [
      expectEq('lock day', m, 3, m[3]!, m[3], lock.day, `${subject} (day of month)`),
      expectEq('lock time', m, 4, m[4]!, m[4], lock.time, `${subject} (time)`),
      {
        kind: 'lock weekday and month',
        text: `${m[1]}, ${m[2]}`,
        ...(m[1] === lock.weekday && m[2] === lock.month
          ? {}
          : {
              problem: `${subject}: the note says ${m[1]}, ${m[2]}, the data gives ${lock.weekday}, ${lock.month}`,
            }),
      },
    ]
  })
  take(new RegExp(`\\b${NUM} minutes before\\b`), (m) => [
    expectEq(
      'lock lead',
      m,
      1,
      m[1]!,
      count(m[1]!),
      5,
      'minutes before the first kickoff that picks lock',
    ),
  ])

  // Margin: "Cindy is plus 164", "Dominic plus 145".
  take(/\b([A-Z][a-z]+)(?: is)? (plus|minus) (\d+)\b/, (m) => {
    const name = playerByFirstName(m[1]!)
    if (!name) return [{ kind: 'margin', text: m[0], problem: `no single player is named ${m[1]}` }]
    const want = (m[2] === 'minus' ? -1 : 1) * margin(name)
    const said = (m[2] === 'minus' ? -1 : 1) * Number(m[3])
    return [expectEq('margin', m, 3, m[3]!, said, want, `${m[1]}'s point margin`)].map((f) => ({
      ...f,
      ...(want < 0 !== (m[2] === 'minus') && want !== 0
        ? { problem: `${m[1]}'s margin is ${want < 0 ? 'minus' : 'plus'}, the note says ${m[2]}` }
        : {}),
    }))
  })

  // Streak: "Dominic has now won nine straight on his last life".
  take(
    new RegExp(`\\b([A-Z][a-z]+) has (?:now )?won ${NUM} straight on (?:his|her|their) last life`),
    (m) => {
      const name = playerByFirstName(m[1]!)
      if (!name)
        return [{ kind: 'streak', text: m[0], problem: `no single player is named ${m[1]}` }]
      return [
        expectEq(
          'streak',
          m,
          2,
          m[2]!,
          count(m[2]!),
          lastLifeStreak(name),
          `${m[1]}'s last-life streak`,
        ),
      ]
    },
  )

  // Grave count: "27 graves".
  take(new RegExp(`\\b${NUM} graves?\\b`), (m) => [
    expectEq('graves', m, 1, m[1]!, count(m[1]!), graves(), 'graves'),
  ])

  // Clock time: "Miami kicked a field goal with 1:13 left": a scoring play, by a team named in
  // the same sentence (else anywhere in the paragraph), in a game the paragraph names.
  take(/(?<![\d:])(\d{1,2}:\d{2})(?! ?[AP]M)(?!\d)/, (m) => {
    const games = gamesNamedIn(paragraph)
    const before = paragraph.slice(0, m.index)
    const boundary = [...before.matchAll(/[.!?]\s/g)].at(-1)
    const sentenceTeams = teamsMentioned(before.slice(boundary ? boundary.index + 1 : 0))
    const scorers = sentenceTeams.length ? sentenceTeams : teamsMentioned(paragraph)
    const found = games.some((g) =>
      (SCORING[g.id] ?? []).some(([, clock, team]) => clock === m[1] && scorers.includes(team)),
    )
    return [
      {
        kind: 'clock',
        text: m[1]!,
        span: at(m, 1),
        ...(found
          ? {}
          : {
              problem: games.length
                ? `${m[1]} is not the clock of a scoring play by ${scorers.join(' or ')} in ${games.map((g) => g.id).join(', ')}`
                : `${m[1]}: the paragraph names no game of week ${THROUGH}`,
            }),
      },
    ]
  })

  // Scores and records: "29–23" (a final), "31–10" (a scoring play's score), "1–12" (a record).
  take(/(?<![\d–-])(\d{1,3})[–-](\d{1,3})(?![\d–-])/, (m) => {
    const said = `${m[1]}-${m[2]}`
    const teams = teamsMentioned(paragraph)
    const games = gamesNamedIn(paragraph)
    const records = teams.map((t) => wholeRecord(t)).filter((r): r is string => r !== null)
    const lead = (a: number, b: number) => `${Math.max(a, b)}-${Math.min(a, b)}`
    const finals = games.flatMap((g) => (FINALS[g.id] ? [lead(...FINALS[g.id]!)] : []))
    const plays = games.flatMap((g) => (SCORING[g.id] ?? []).map(([, , , s]) => lead(s[0], s[1])))
    const ok = records.includes(said) || finals.includes(said) || plays.includes(said)
    return [
      {
        kind: 'score or record',
        text: m[0],
        span: [m.indices[1]![0], m.indices[1]![1]],
        ...(ok
          ? {}
          : {
              problem: `${m[0]} is no final or scoring-play score of ${games.map((g) => g.id).join(', ') || 'a game this paragraph names'}, and no record of ${teams.join(', ') || 'a team it names'}`,
            }),
      },
    ]
  })

  // Anything numeric left is a figure no rule above vouches for.
  let leftover = rest
  for (const t of NFL_TEAMS) leftover = leftover.replaceAll(t.name, MASK.repeat(t.name.length))
  for (const m of leftover.matchAll(/\d+/g)) {
    figures.push({
      kind: 'unchecked',
      text: m[0],
      span: [m.index, m.index + m[0].length],
      problem: `${m[0]} is a figure no check covers: extend checkParagraph`,
    })
  }
  return figures
}

/** The same paragraph with one figure altered, so it no longer matches the data. */
const alter = (paragraph: string, [start, end]: [number, number], by: number) => {
  const token = paragraph.slice(start, end)
  const w = WORDS.indexOf(token.toLowerCase())
  const next = w >= 0 ? (WORDS[w + by] ?? WORDS[Math.max(0, w - by)]!) : null
  const altered = next ?? token.replace(/\d+/, (n) => String(Number(n) + by))
  return paragraph.slice(0, start) + altered + paragraph.slice(end)
}
const problems = (paragraph: string) =>
  checkParagraph(paragraph).flatMap((f) => (f.problem ? [f.problem] : []))

// ---- the tests --------------------------------------------------------------

describe('the commissioner’s note: its figures match the results data', () => {
  it('reads the current note, and the results it reviews are pinned', () => {
    expect(noteName, 'LeagueMessage.tsx has no `const note = <NAME>`').toBeDefined()
    expect(paragraphs.length).toBeGreaterThan(0)
    expect(THROUGH).toBeGreaterThanOrEqual(1)
  })

  it('has at least one figure to hold, and every figure it states is the data’s', () => {
    const all = paragraphs.flatMap((p) => checkParagraph(p))
    expect(all.length).toBeGreaterThan(0)
    for (const p of paragraphs) expect(problems(p), p).toEqual([])
  })

  it('fails when any one figure in the note is altered', () => {
    const spans = paragraphs.flatMap((p) =>
      checkParagraph(p).flatMap((f) => (f.span ? [{ p, f }] : [])),
    )
    expect(spans.length).toBeGreaterThan(0)
    for (const { p, f } of spans) {
      // +1 is the usual slip; +2 only if +1 happens to land on another true value.
      const caught = [1, 2].some((by) => problems(alter(p, f.span!, by)).length > 0)
      expect(caught, `${f.kind} "${f.text}" altered and still passing`).toBe(true)
    }
  })
})
