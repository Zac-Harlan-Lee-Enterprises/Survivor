import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NFL_TEAMS } from '../../src/domain/teams'
import {
  FINALS,
  SCORING,
  gamesById,
  lastLifeStreak as lastLifeStreakThrough,
  livesAfter,
  lost,
  margin as marginThrough,
  nameOf,
  pickOf,
  picksIn,
  pinnedThrough,
  record,
  season,
  winnerOf,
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
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth']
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
/** Season point margin through the reviewed week (seasonFacts). */
const margin = (name: string) => marginThrough(name, THROUGH)
/** Wins in a row ending at the reviewed week, each picked on the player's last life (seasonFacts). */
const lastLifeStreak = (name: string) => lastLifeStreakThrough(name, THROUGH)
/** A count word or number as a number: "twice" is 2, "once" 1; NaN for anything else. */
const countWord = (raw: string): number => {
  const w = raw.toLowerCase()
  return w === 'twice' ? 2 : w === 'once' ? 1 : w === 'thrice' ? 3 : count(raw)
}
/** The scoring plays of a team in one quarter of the games given, in order. */
const playsBy = (games: { id: string }[], team: string, quarter: number) =>
  games.flatMap((g) => (SCORING[g.id] ?? []).filter(([q, , t]) => q === quarter && t === team))
const weekdayOf = (iso: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'long' }).format(
    new Date(iso),
  )
/** Funerals the reviewed week could have held (last-life players who picked), and did hold. */
const funerals = () => {
  const before = livesAfter(THROUGH - 1)
  return {
    pencilled: [...before].filter(([name, lives]) => lives === 1 && pickOf(name, THROUGH) !== null)
      .length,
    buried: [...before].filter(([name, lives]) => lives > 0 && after.get(name) === 0).length,
  }
}
const survivors = () => [...after.values()].filter((l) => l > 0).length
const totalLives = () => [...after.values()].reduce((a, b) => a + b, 0)
const startingLives = 3
const graves = () => [...after.values()].filter((l) => l === 0).length
/** Standing after the reviewed week: most lives, then the biggest season point margin. */
export const standing = (names: string[] = [...after.keys()]) =>
  [...names].sort((a, b) => after.get(b)! - after.get(a)! || margin(b) - margin(a))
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
  /** For a figure that is a word, not a number: what to put there to make it wrong. */
  alt?: string
  problem?: string
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] // prettier-ignore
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

  // Lock time: "<weekday>, <month> 17, at 7:10 PM" for the week the note named last, else the next week.
  take(
    /\b([A-Z][a-z]+day), ([A-Z][a-z]+) (\d{1,2}), at (\d{1,2}:\d{2} [AP]M)(?: (Central|Eastern|Mountain|Pacific)\b)?/,
    (m) => {
      const named = weekRefs.filter((r) => r.at < m.index).at(-1)?.n ?? THROUGH + 1
      const lock = lockOf(named)
      const subject = `week ${named} picks lock`
      if (!lock) return [{ kind: 'lock', text: subject, problem: `${subject}: no such week` }]
      return [
        expectEq('lock day', m, 3, m[3]!, m[3], lock.day, `${subject} (day of month)`),
        expectEq('lock time', m, 4, m[4]!, m[4], lock.time, `${subject} (time)`),
        {
          kind: 'lock weekday',
          text: m[1]!,
          span: at(m, 1),
          alt: WEEKDAYS[(WEEKDAYS.indexOf(m[1]!) + 1) % 7]!,
          ...(m[1] === lock.weekday
            ? {}
            : { problem: `${subject}: the note says ${m[1]}, the data gives ${lock.weekday}` }),
        },
        ...(m[5] === undefined
          ? []
          : [
              {
                // Every lock time is computed in America/Chicago; a zone named beside it must be that one.
                kind: 'lock zone',
                text: m[5],
                span: at(m, 5),
                alt: m[5] === 'Central' ? 'Eastern' : 'Central',
                ...(m[5] === 'Central'
                  ? {}
                  : { problem: `${subject}: the note says ${m[5]} time, the data gives Central` }),
              },
            ]),
        {
          kind: 'lock month',
          text: m[2]!,
          span: at(m, 2),
          alt: MONTHS[(MONTHS.indexOf(m[2]!) + 1) % 12]!,
          ...(m[2] === lock.month
            ? {}
            : { problem: `${subject}: the note says ${m[2]}, the data gives ${lock.month}` }),
        },
      ]
    },
  )
  // The game picks lock before: "five minutes before San Francisco at the Chargers" is the named
  // week's first kickoff, away team first.
  take(
    /(?<=minutes before )(?:the )?([A-Z][a-z]+(?: [A-Z][a-z]+)?) at (?:the )?([A-Z][a-z]+(?: [A-Z][a-z]+)?)/,
    (m) => {
      const named = weekRefs.filter((r) => r.at < m.index).at(-1)?.n ?? THROUGH + 1
      const first = weekGames(named)[0]
      const [away, home] = [teamsMentioned(m[1]!), teamsMentioned(m[2]!)]
      const subject = `week ${named}'s first kickoff`
      const side = (g: number, said: string[], want: string | undefined, other: string) => ({
        kind: 'lock game',
        text: m[g]!,
        span: at(m, g),
        alt: other,
        ...(said.length === 1 && said[0] === want
          ? {}
          : { problem: `${subject}: the note says ${m[g]}, the data gives ${want ?? 'no game'}` }),
      })
      return [side(1, away, first?.awayTeamId, m[2]!), side(2, home, first?.homeTeamId, m[1]!)]
    },
  )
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

  // Margin: "<name> is plus 100", "<name> minus 20". Sign and size are held to the data separately.
  take(/\b([A-Z][a-z]+)(?: is)? (plus|minus) (\d+)\b/, (m) => {
    const name = playerByFirstName(m[1]!)
    if (!name) return [{ kind: 'margin', text: m[0], problem: `no single player is named ${m[1]}` }]
    const want = margin(name)
    const signWant = want < 0 ? 'minus' : 'plus'
    return [
      {
        kind: 'margin sign',
        text: `${m[1]}'s margin: ${m[2]}`,
        span: at(m, 2),
        alt: m[2] === 'plus' ? 'minus' : 'plus',
        ...(want === 0 || m[2] === signWant
          ? {}
          : {
              problem: `${m[1]}'s point margin: the note says ${m[2]}, the data gives ${signWant}`,
            }),
      },
      expectEq('margin', m, 3, m[3]!, Number(m[3]), Math.abs(want), `${m[1]}'s point margin`),
    ]
  })

  // Streak: "<name> has now won nine straight on his last life".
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

  // Survivors: "three of you". Only a count word or number is claimed; "none of you" is not a figure.
  take(new RegExp(`\\b${NUM} of you\\b`), (m) =>
    Number.isNaN(count(m[1]!))
      ? []
      : [expectEq('survivors', m, 1, m[1]!, count(m[1]!), survivors(), 'players still alive')],
  )

  // Lives left in the league: "four lives", "only four left"; or, with a starting word, the default three.
  take(new RegExp(`\\b${NUM} lives\\b`), (m) => {
    const n = count(m[1]!)
    if (Number.isNaN(n)) return []
    const before = paragraph.slice(0, m.index)
    const sentence = before.slice(([...before.matchAll(/[.!?]\s/g)].at(-1)?.index ?? -1) + 1)
    const starting = /\b(start|started|began|every|each|everyone|originally)\b/i.test(sentence)
    const want = starting ? startingLives : totalLives()
    return [expectEq('lives', m, 1, m[1]!, n, want, 'lives (left, or at the start)')]
  })
  take(new RegExp(`\\bonly ${NUM} left\\b`), (m) =>
    Number.isNaN(count(m[1]!))
      ? []
      : [
          expectEq(
            'lives left',
            m,
            1,
            m[1]!,
            count(m[1]!),
            totalLives(),
            'lives left in the league',
          ),
        ],
  )
  // "<name> has two;" and "<name> and <name> one each": one player's lives.
  take(new RegExp(`\\b([A-Z][a-z]+) and ([A-Z][a-z]+) ${NUM} each\\b`), (m) => {
    const n = count(m[3]!)
    if (Number.isNaN(n)) return []
    return [m[1]!, m[2]!].map((first) => {
      const name = playerByFirstName(first)
      return name
        ? expectEq('lives each', m, 3, m[3]!, n, after.get(name), `${first}'s lives`)
        : { kind: 'lives each', text: first, problem: `no single player is named ${first}` }
    })
  })
  take(new RegExp(`\\b([A-Z][a-z]+) has ${NUM}(?=[;,.]|$)`), (m) => {
    const n = count(m[2]!)
    const name = playerByFirstName(m[1]!)
    if (Number.isNaN(n) || !name) return []
    return [expectEq('lives', m, 2, m[2]!, n, after.get(name), `${m[1]}'s lives`)]
  })

  // Against one team: "<name> has picked against <Team> in eight of their thirteen games and won all eight".
  take(
    new RegExp(
      `\\b([A-Z][a-z]+) has picked against ([A-Z][a-z]+(?: [A-Z][a-z]+)?) in ${NUM} of (?:their|its) ${NUM} games(?: and won all ${NUM})?`,
    ),
    (m) => {
      const name = playerByFirstName(m[1]!)
      const teams = teamsMentioned(m[2]!)
      if (!name || teams.length !== 1)
        return [
          {
            kind: 'against',
            text: m[0],
            problem: `cannot tell who or which team: ${m[1]}, ${m[2]}`,
          },
        ]
      const team = teams[0]!
      const games = season.games.filter(
        (g) => g.week <= THROUGH && (g.homeTeamId === team || g.awayTeamId === team),
      )
      const against = season.picks.filter(
        (p) =>
          nameOf(p.playerId) === name &&
          p.week <= THROUGH &&
          games.some((g) => g.id === p.gameId) &&
          p.teamId !== team,
      )
      const won = against.filter((p) => !lost(p)).length
      const out: Figure[] = [
        expectEq(
          'against',
          m,
          3,
          m[3]!,
          count(m[3]!),
          against.length,
          `games ${m[1]} picked against ${team}`,
        ),
        expectEq(
          'games',
          m,
          4,
          m[4]!,
          count(m[4]!),
          games.length,
          `${team}'s games through week ${THROUGH}`,
        ),
      ]
      if (m[5] !== undefined)
        out.push(
          expectEq(
            'won all',
            m,
            5,
            m[5],
            count(m[5]),
            won === against.length ? won : 'not all',
            `of those, ${m[1]} won`,
          ),
        )
      return out
    },
  )

  // Rank: "<name> ... is still third": most lives, then biggest margin.
  take(new RegExp(`\\bis (?:still |now |currently )?(${ORDINALS.join('|')})\\b`), (m) => {
    const before = paragraph.slice(0, m.index)
    const sentence = before.slice(([...before.matchAll(/[.!?]\s/g)].at(-1)?.index ?? -1) + 1)
    const who = new Set(
      [...sentence.matchAll(/\b[A-Z][a-z]+\b/g)]
        .map((n) => playerByFirstName(n[0]))
        .filter((n): n is string => n !== undefined),
    )
    if (who.size !== 1)
      return [{ kind: 'rank', text: m[0], problem: `cannot tell whose rank "${m[0]}" is` }]
    const name = [...who][0]!
    const order = standing()
    return [
      {
        ...expectEq(
          'rank',
          m,
          1,
          m[1]!,
          ORDINALS.indexOf(m[1]!) + 1,
          order.indexOf(name) + 1,
          `${name.split(' ')[0]}'s place`,
        ),
        alt: ORDINALS[(ORDINALS.indexOf(m[1]!) + 1) % ORDINALS.length]!,
      },
    ]
  })

  // Grave count: "27 graves".
  take(new RegExp(`\\b${NUM} graves?\\b`), (m) => [
    expectEq('graves', m, 1, m[1]!, count(m[1]!), graves(), 'graves'),
  ])

  // Count words the data can answer. Each is held to the same data its digit twin would be.
  const sentenceOf = (index: number) => {
    const before = paragraph.slice(0, index)
    const start = ([...before.matchAll(/[.!?]\s/g)].at(-1)?.index ?? -1) + 1
    const end = paragraph.slice(index).search(/[.!?](\s|$)/)
    return paragraph.slice(start, end < 0 ? undefined : index + end + 1)
  }
  const quarterOf = (word: string) => ORDINALS.indexOf(word) + 1
  const nextOrdinal = (word: string) => ORDINALS[(ORDINALS.indexOf(word) + 1) % ORDINALS.length]!

  // "two funerals": players on their last life going into the reviewed week who picked in it (the
  // funerals pencilled in), or the players it eliminated.
  take(new RegExp(`\\b${NUM} funerals?\\b`), (m) => {
    const n = count(m[1]!)
    if (Number.isNaN(n)) return []
    const { pencilled, buried } = funerals()
    // Pencilled in (planned, expected) funerals are the last-life players who picked; any other
    // funerals are the ones the week held.
    const planned = /\b(pencil\w*|booked|expected|could|would|might|planned)\b/i.test(
      sentenceOf(m.index),
    )
    const want = planned ? pencilled : buried
    return [
      expectEq(
        'funerals',
        m,
        1,
        m[1]!,
        n,
        want,
        planned ? 'funerals pencilled in' : 'funerals held',
      ),
    ]
  })

  // "one Sunday afternoon": a single day, the one every pick of the reviewed week kicked off on.
  take(new RegExp(`\\b${NUM} (${WEEKDAYS.join('|')})\\b`), (m) => {
    const n = count(m[1]!)
    if (Number.isNaN(n)) return []
    const days = new Set(picksIn(THROUGH).map((p) => weekdayOf(gamesById.get(p.gameId)!.kickoffAt)))
    const dayOk = days.size === 1 && days.has(m[2]!)
    const nextDay = WEEKDAYS[(WEEKDAYS.indexOf(m[2]!) + 1) % 7]!
    return [
      {
        ...expectEq(
          'days',
          m,
          1,
          m[1]!,
          n === 1 && dayOk,
          true,
          `picks of week ${THROUGH} kicked off on one ${m[2]}`,
        ),
        ...(n === 1 && dayOk
          ? {}
          : { problem: `"${m[0]}": the week's picks kicked off on ${[...days].join(' and ')}` }),
      },
      {
        kind: 'weekday',
        text: m[2]!,
        span: at(m, 2),
        alt: nextDay,
        ...(dayOk
          ? {}
          : {
              problem: `"${m[2]}": the week's picks kicked off on ${[...days].join(' and ') || 'no day'}`,
            }),
      },
    ]
  })

  // "score twice in the fourth quarter": a team named in the sentence scored that often that quarter.
  take(
    new RegExp(
      `\\b(twice|once|thrice|(?:\\d+|[a-z]+(?:-[a-z]+)?)(?= times\\b)) in the (${ORDINALS.join('|')}) quarter\\b`,
    ),
    (m) => {
      const n = countWord(m[1]!)
      if (Number.isNaN(n)) return []
      const games = gamesNamedIn(paragraph)
      const quarter = quarterOf(m[2]!)
      const sentence = sentenceOf(m.index)
      // A clock in the sentence names the scoring play, and so the team being counted.
      const clock = /(?<![\d:])(\d{1,2}:\d{2})(?! ?[AP]M)/.exec(sentence)?.[1]
      const named = teamsMentioned(sentence)
      const byClock = named.filter((t) =>
        games.some((g) => (SCORING[g.id] ?? []).some(([, c, team]) => c === clock && team === t)),
      )
      const teams = byClock.length ? byClock : named
      const ok = teams.some((t) => playsBy(games, t, quarter).length === n)
      const problem = `${m[1]} in the ${m[2]} quarter: no team named in the sentence scored ${n} times then`
      return [
        {
          kind: 'times',
          text: m[1]!,
          span: at(m, 1),
          alt: m[1] === 'twice' ? 'once' : m[1] === 'once' ? 'twice' : undefined,
          ...(ok ? {} : { problem }),
        },
        {
          kind: 'quarter',
          text: m[2]!,
          span: at(m, 2),
          alt: nextOrdinal(m[2]!),
          ...(ok ? {} : { problem }),
        },
      ]
    },
  )

  // "the second with 1:56 to play": the nth scoring play of that team in the quarter just named.
  take(new RegExp(`\\bthe (${ORDINALS.join('|')}) (?=with (\\d{1,2}:\\d{2}))`), (m) => {
    const sentence = sentenceOf(m.index)
    const quarterWord = [...sentence.matchAll(new RegExp(`(${ORDINALS.join('|')}) quarter`, 'g'))]
      .map((q) => q[1]!)
      .at(-1)
    const games = gamesNamedIn(paragraph)
    const nth = ORDINALS.indexOf(m[1]!) + 1
    const ok =
      quarterWord !== undefined &&
      teamsMentioned(sentence).some(
        (t) => playsBy(games, t, quarterOf(quarterWord))[nth - 1]?.[1] === m[2],
      )
    return [
      {
        kind: 'nth play',
        text: `the ${m[1]} with ${m[2]}`,
        span: at(m, 1),
        alt: nextOrdinal(m[1]!),
        ...(ok
          ? {}
          : {
              problem: `"the ${m[1]} with ${m[2]}": not that team's ${m[1]} scoring play of the quarter`,
            }),
      },
    ]
  })

  // "to make it one score": the lead after the scoring play named in the sentence, in possessions of eight.
  take(new RegExp(`\\bmake it ${NUM} scores?\\b`), (m) => {
    const n = count(m[1]!)
    if (Number.isNaN(n)) return []
    const sentence = sentenceOf(m.index)
    const clock = /(?<![\d:])(\d{1,2}:\d{2})(?! ?[AP]M)/.exec(sentence)?.[1]
    const teams = teamsMentioned(sentence)
    const play = gamesNamedIn(paragraph)
      .flatMap((g) => SCORING[g.id] ?? [])
      .find(([, c, t]) => c === clock && teams.includes(t))
    const got = play ? Math.ceil(Math.abs(play[3][0] - play[3][1]) / 8) : undefined
    return [
      {
        kind: 'scores',
        text: m[1]!,
        span: at(m, 1),
        ...(got === n
          ? {}
          : { problem: `"${m[0]}": the lead after that play is ${got ?? 'unknown'} scores` }),
      },
    ]
  })

  // "Cindy and Tracy took Chicago", "Dominic took Detroit": each named player's pick of the reviewed week.
  take(/\b([A-Z][a-z]+)(?: and ([A-Z][a-z]+))? took ([A-Z][a-z]+(?: [A-Z][a-z]+)?)\b/, (m) => {
    const teams = teamsMentioned(m[3]!)
    const players = [m[1]!, m[2]].filter((n): n is string => n !== undefined)
    const names = players.map(playerByFirstName)
    if (teams.length !== 1 || names.some((n) => n === undefined))
      return [{ kind: 'took', text: m[0], problem: 'cannot tell who took which team' }]
    const picked = names.map((n) => pickOf(n!, THROUGH)?.teamId)
    // Altered to another team, the sentence must fail: the next team in the list stands in.
    const other = NFL_TEAMS[(NFL_TEAMS.findIndex((t) => t.id === teams[0]) + 1) % NFL_TEAMS.length]!
    return [
      {
        kind: 'took',
        text: m[0],
        span: at(m, 3),
        alt: other.location,
        ...(picked.every((t) => t === teams[0])
          ? {}
          : {
              problem: `"${m[0]}": in week ${THROUGH} ${players.map((p, i) => `${p} took ${picked[i] ?? 'nothing'}`).join(', ')}`,
            }),
      },
    ]
  })

  // "<Team> and <Team> both won": each named team's game of the reviewed week.
  take(
    /\b([A-Z][a-z]+(?: [A-Z][a-z]+)?) and ([A-Z][a-z]+(?: [A-Z][a-z]+)?) both (won|lost)\b/,
    (m) => {
      const teams = [m[1]!, m[2]!].map((t) => teamsMentioned(t))
      if (teams.some((t) => t.length !== 1)) return []
      const result = (team: string) => {
        const game = season.games.find(
          (g) => g.week === THROUGH && (g.homeTeamId === team || g.awayTeamId === team),
        )
        return game && FINALS[game.id] ? (winnerOf(game.id) === team ? 'won' : 'lost') : undefined
      }
      const results = teams.map((t) => result(t[0]!))
      return [
        {
          kind: 'both',
          text: m[0],
          span: at(m, 3),
          alt: m[3] === 'won' ? 'lost' : 'won',
          ...(results.every((r) => r === m[3])
            ? {}
            : { problem: `"${m[0]}": in week ${THROUGH} they ${results.join(' and ')}` }),
        },
      ]
    },
  )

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
  // A count word no rule claims is as much a figure as a digit: report it.
  for (const m of leftover.matchAll(
    new RegExp(
      `(?<!\\bno )\\b(${[...WORDS.slice(1, 13), 'twice', 'both'].join('|')})\\b(?! of\\b)`,
      'gi',
    ),
  )) {
    figures.push({
      kind: 'unchecked count word',
      text: m[0],
      problem: `"${m[0]}" is a count no check covers: extend checkParagraph`,
    })
  }
  return figures
}

/** The same paragraph with one figure altered, so it no longer matches the data. */
const alter = (paragraph: string, figure: Figure, by: number) => {
  const [start, end] = figure.span!
  const token = paragraph.slice(start, end)
  const seq = [WORDS, ORDINALS].find((list) => list.includes(token.toLowerCase()))
  const w = seq ? seq.indexOf(token.toLowerCase()) : -1
  const altered =
    figure.alt ??
    (seq
      ? (seq[w + by] ?? seq[Math.max(0, w - by)]!)
      : token.replace(/\d+/, (n) => String(Number(n) + by)))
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
      const caught = [1, 2].some((by) => problems(alter(p, f, by)).length > 0)
      expect(caught, `${f.kind} "${f.text}" altered and still passing`).toBe(true)
    }
  })

  it('catches a margin whose sign is flipped, with its size right', () => {
    const para = paragraphs.find((p) => /\b(plus|minus) \d+/.test(p))
    expect(para, 'the note states no margin').toBeDefined()
    const flipped = para!.replace(/\b(plus|minus) (\d+)/, (_, sign: string, n: string) =>
      sign === 'plus' ? `minus ${n}` : `plus ${n}`,
    )
    expect(flipped).not.toBe(para)
    expect(problems(flipped).join('\n')).toMatch(
      /point margin: the note says (plus|minus), the data gives/,
    )
  })

  it('holds a rank to the margin tiebreak when two players are level on lives', () => {
    // Two players level on lives with different margins: only the margin can order them.
    const level = standing().filter((n) => after.get(n)! > 0)
    const pair = level.flatMap((a, i) =>
      level
        .slice(i + 1)
        .filter((b) => after.get(a) === after.get(b) && margin(a) !== margin(b))
        .map((b) => [a, b] as const),
    )[0]
    expect(pair, 'no two survivors are level on lives with different margins').toBeDefined()
    const [ahead, behind] = pair!
    expect(margin(ahead)).toBeGreaterThan(margin(behind))
    // The margin, not the order the profiles happen to be listed in, puts them so: listed the other way round, the
    // standing is the same.
    const reversed = standing([...after.keys()].reverse())
    expect(reversed.indexOf(ahead)).toBeLessThan(reversed.indexOf(behind))
    // Either order of just these two: dropping the margin from the sort puts the first argument first.
    expect(standing([behind, ahead]).indexOf(ahead)).toBe(0)
    expect(standing([ahead, behind]).indexOf(ahead)).toBe(0)
    const place = (name: string) => ORDINALS[standing().indexOf(name)]!
    const say = (name: string, ordinal: string) => `${name.split(' ')[0]} is still ${ordinal}.`
    expect(problems(say(ahead, place(ahead)))).toEqual([])
    expect(problems(say(behind, place(behind)))).toEqual([])
    // Swapped, both are wrong: a standing that ignored the margin could pass one of them.
    expect(problems(say(ahead, place(behind))).join('\n')).toMatch(/place: the note says/)
    expect(problems(say(behind, place(ahead))).join('\n')).toMatch(/place: the note says/)
  })

  it('reaches clock times: a scoring play’s clock passes, the same clock moved fails', () => {
    const game = season.games.find((g) => g.week === THROUGH && (SCORING[g.id] ?? []).length > 0)
    expect(game, `no scoring plays pinned for week ${THROUGH}`).toBeDefined()
    const [quarter, clock, team] = SCORING[game!.id]![0]!
    const loc = (id: string) => NFL_TEAMS.find((t) => t.id === id)!.location
    const other = team === game!.homeTeamId ? game!.awayTeamId : game!.homeTeamId
    const say = (c: string) => `${loc(team)} scored against ${loc(other)} with ${c} left.`
    expect(quarter).toBeGreaterThanOrEqual(1)
    expect(problems(say(clock))).toEqual([])
    const clocks = new Set((SCORING[game!.id] ?? []).map(([, c]) => c))
    const moved = [1, 2, 3, 4, 5]
      .map((by) => clock.replace(/\d+$/, (s) => String((Number(s) + by) % 60).padStart(2, '0')))
      .find((c) => !clocks.has(c))!
    expect(problems(say(moved)).join('\n')).toMatch(/not the clock of a scoring play/)
    // And the alter test reaches it: the clock in the sentence is a figure with a span.
    expect(checkParagraph(say(clock)).some((f) => f.kind === 'clock' && f.span)).toBe(true)
  })

  it('holds who took which team, and the lock to its game and its time zone', () => {
    const picks = picksIn(THROUGH).filter((p) => !lost(p))
    expect(picks.length, `no winning pick in week ${THROUGH}`).toBeGreaterThan(0)
    const pick = picks[0]!
    const first = nameOf(pick.playerId)!.split(' ')[0]!
    const team = NFL_TEAMS.find((t) => t.id === pick.teamId)!
    const wrong = NFL_TEAMS.find((t) => t.id !== pick.teamId)!
    expect(problems(`${first} took ${team.location}.`)).toEqual([])
    expect(problems(`${first} took ${wrong.location}.`).join('\n')).toMatch(/took/)

    const next = THROUGH + 1
    const lock = lockOf(next)!
    const g = weekGames(next)[0]!
    // The city, unless two teams share it ("Los Angeles"); then the team's name, as the note writes "the Chargers".
    const label = (id: string) => {
      const t = NFL_TEAMS.find((x) => x.id === id)!
      return NFL_TEAMS.filter((x) => x.location === t.location).length > 1 ? t.name : t.location
    }
    const say = (zone: string, away: string, home: string) =>
      `Week ${next} picks lock ${lock.weekday}, ${lock.month} ${lock.day}, at ${lock.time} ${zone}, five minutes before ${away} at ${home}.`
    expect(problems(say('Central', label(g.awayTeamId), label(g.homeTeamId)))).toEqual([])
    expect(problems(say('Eastern', label(g.awayTeamId), label(g.homeTeamId))).join('\n')).toMatch(
      /Eastern time, the data gives Central/,
    )
    expect(problems(say('Central', label(g.homeTeamId), label(g.awayTeamId))).join('\n')).toMatch(
      /first kickoff: the note says/,
    )
  })

  it('reports a figure no rule covers instead of letting it through', () => {
    expect(problems('The week ended 9999 to nothing.').join('\n')).toMatch(/9999.*no check covers/)
  })

  it('reports a count word no rule covers, and lets "no one" and "one of" be prose', () => {
    expect(problems('Death carried three umbrellas.').join('\n')).toMatch(
      /"three".*no check covers/,
    )
    expect(problems('No one knows. One of them does.')).toEqual([])
  })

  it('does not take "once" for "twice" because the other team scored once', () => {
    // Find a quarter of a reviewed-week game where one team scored once and the other twice.
    const found = season.games
      .filter((g) => g.week === THROUGH && SCORING[g.id])
      .flatMap((g) =>
        [1, 2, 3, 4].flatMap((q) =>
          [
            [g.awayTeamId, g.homeTeamId],
            [g.homeTeamId, g.awayTeamId],
          ].map(([x, y]) => ({
            g,
            q,
            x: x!,
            y: y!,
            a: playsBy([g], x!, q),
            b: playsBy([g], y!, q),
          })),
        ),
      )
      .find((c) => (c.a.length === 2 && c.b.length === 1) || (c.a.length === 1 && c.b.length === 2))
    expect(found, 'no quarter where one team scored once and the other twice').toBeDefined()
    const { q, x, y, a } = found!
    const loc = (id: string) => NFL_TEAMS.find((t) => t.id === id)!.location
    const say = (word: string) =>
      `${loc(x)} beat ${loc(y)} after scoring ${word} in the ${ORDINALS[q - 1]} quarter, the last with ${a.at(-1)![1]}.`
    const right = a.length === 2 ? 'twice' : 'once'
    const wrong = a.length === 2 ? 'once' : 'twice'
    expect(problems(say(right))).toEqual([])
    expect(problems(say(wrong)).join('\n')).toMatch(/times then/)
  })

  it('tells funerals held from funerals pencilled in', () => {
    const { pencilled, buried } = funerals()
    const held = (n: number) => `Death held ${WORDS[n]} funerals this week.`
    const planned = (n: number) => `Death had pencilled in ${WORDS[n]} funerals.`
    expect(problems(held(buried))).toEqual([])
    expect(problems(planned(pencilled))).toEqual([])
    // The other count, when the two differ, is wrong in the other sentence; else one more is.
    expect(problems(held(pencilled === buried ? buried + 1 : pencilled)).length).toBeGreaterThan(0)
    expect(problems(planned(pencilled === buried ? pencilled + 1 : buried)).length).toBeGreaterThan(
      0,
    )
  })

  it('holds both names in a sentence where two players took one team', () => {
    const groups = new Map<string, string[]>()
    for (const p of picksIn(THROUGH)) {
      const name = nameOf(p.playerId)
      if (!name) continue
      groups.set(p.teamId, [...(groups.get(p.teamId) ?? []), name])
    }
    const shared = [...groups.entries()].find(([, names]) => names.length >= 2)
    expect(shared, 'no two players took the same team in the reviewed week').toBeDefined()
    const [teamId, names] = shared!
    const label = (id: string) => {
      const t = NFL_TEAMS.find((x) => x.id === id)!
      return NFL_TEAMS.filter((x) => x.location === t.location).length > 1 ? t.name : t.location
    }
    const first = (n: string) => n.split(' ')[0]!
    const say = (x: string, y: string, team: string) => `${first(x)} and ${first(y)} took ${team}.`
    const claimed = (text: string) =>
      checkParagraph(text).some((f) => f.kind === 'took' && !f.problem)
    expect(claimed(say(names[0]!, names[1]!, label(teamId)))).toBe(true)
    const other = NFL_TEAMS.find((t) => t.id !== teamId)!
    expect(claimed(say(names[0]!, names[1]!, label(other.id)))).toBe(false)
    const outsider = [...after.keys()].find(
      (n) => !names.includes(n) && pickOf(n, THROUGH)?.teamId !== teamId,
    )
    expect(outsider, 'no player who took a different team').toBeDefined()
    // Either seat: a check that only reads the first name passes one of these.
    expect(claimed(say(names[0]!, outsider!, label(teamId)))).toBe(false)
    expect(claimed(say(outsider!, names[0]!, label(teamId)))).toBe(false)
  })

  it('reads a result verb off each named team, won or lost', () => {
    const winners = [
      ...new Set(
        season.games
          .filter((g) => g.week === THROUGH && g.id in FINALS && winnerOf(g.id))
          .map((g) => winnerOf(g.id)!),
      ),
    ]
    expect(winners.length).toBeGreaterThanOrEqual(2)
    const label = (id: string) => {
      const t = NFL_TEAMS.find((x) => x.id === id)!
      return NFL_TEAMS.filter((x) => x.location === t.location).length > 1 ? t.name : t.location
    }
    const say = (verb: string) => `${label(winners[0]!)} and ${label(winners[1]!)} both ${verb}.`
    expect(checkParagraph(say('won')).some((f) => f.kind === 'both' && !f.problem)).toBe(true)
    expect(problems(say('lost')).join('\n')).toMatch(/they won and won/)
  })

  it('the alter test reaches every figure the follow-up left open', () => {
    // Each of these is a figure in the note, and altering that figure fails the check.
    const want = [
      'rank',
      'clock',
      'lock game',
      'lock zone',
      'took',
      'both',
      'funerals',
      'days',
      'weekday',
      'times',
      'scores',
      'quarter',
      'nth play',
    ]
    const spanned = paragraphs.flatMap((p) =>
      checkParagraph(p).flatMap((f) => (f.span ? [{ p, f }] : [])),
    )
    for (const kind of want) {
      const hits = spanned.filter((s) => s.f.kind === kind)
      expect(hits.length, `${kind} is not a figure the alter test reaches`).toBeGreaterThan(0)
      for (const { p, f } of hits) {
        const caught = [1, 2].some((by) => problems(alter(p, f, by)).length > 0)
        expect(caught, `${kind} altered and still passing`).toBe(true)
      }
    }
    expect(spanned.some((s) => s.f.kind === 'took' && / and /.test(s.f.text))).toBe(true)
  })

  it('holds the lock rule to the weekday and the month, not only the time', () => {
    const next = THROUGH + 1
    const lock = lockOf(next)
    expect(lock, `week ${next} has no schedule`).not.toBeNull()
    const say = (weekday: string, month: string) =>
      `Week ${next} picks lock ${weekday}, ${month} ${lock!.day}, at ${lock!.time}.`
    const otherDay = WEEKDAYS[(WEEKDAYS.indexOf(lock!.weekday) + 1) % 7]!
    const otherMonth = MONTHS[(MONTHS.indexOf(lock!.month) + 1) % 12]!
    expect(problems(say(lock!.weekday, lock!.month))).toEqual([])
    expect(problems(say(otherDay, lock!.month)).join('\n')).toMatch(
      /the note says .*, the data gives/,
    )
    expect(problems(say(lock!.weekday, otherMonth)).join('\n')).toMatch(
      /the note says .*, the data gives/,
    )
  })
})
