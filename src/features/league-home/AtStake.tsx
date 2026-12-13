import { Scale } from 'lucide-react'
import {
  getTeam,
  MAX_SCENARIO_GAMES,
  type PickVerdict,
  type PlayerProfile,
  type SideResult,
  type Verdict,
  type WeekProjection,
  type WhatIfGame,
  type WhatIfRider,
  type WhatIfScenario,
} from '@/domain'
import { Headshot } from '@/components/Headshot'
import { TeamMonogram } from '@/components/TeamMonogram'
import { formatKickoff } from '@/lib/time'
import { cn } from '@/lib/cn'

/**
 * What is at stake this week, while picks are locked and games are open.
 *
 * Everything shown is read from `projectWeek` (the rules engine, see
 * src/domain/rules/whatIf.ts); this file only words it. Grouped by game, so a
 * league with many survivors still reads as one block per game, not one per
 * player.
 */

const MANY = 4

const VERDICT_TEXT: Record<PickVerdict, string> = {
  safe: 'safe',
  life_lost: 'loses a life',
  eliminated: 'eliminated',
  reprieved: 'would be out, but everyone left is, so they play on',
}
const VERDICT_TONE: Record<PickVerdict, string> = {
  safe: 'text-turf-400',
  life_lost: 'text-gold-300',
  eliminated: 'text-flag-400',
  reprieved: 'text-gold-300',
}

type Name = (playerId: string) => string

function teamName(id: string): string {
  return getTeam(id)?.name ?? id
}

function verdictLine(v: Verdict): string {
  const lives = v.verdict === 'life_lost' ? ` (${v.livesAfter} left)` : ''
  return `${VERDICT_TEXT[v.verdict]}${lives}`
}

/** A list of names, or a count with the names behind a disclosure when there are many. */
function Names({ ids, name }: { ids: string[]; name: Name }) {
  const all = ids.map(name).join(', ')
  if (ids.length <= MANY) return <>{all}</>
  return (
    <details className="inline">
      <summary className="inline cursor-pointer underline decoration-dotted underline-offset-2">
        {ids.length} survivors
      </summary>{' '}
      {all}
    </details>
  )
}

function gameStatus(g: WhatIfGame, riders: WhatIfRider[], tz: string, detail?: string) {
  const away = getTeam(g.awayTeamId)?.abbreviation
  const home = getTeam(g.homeTeamId)?.abbreviation
  const score = `${away} ${g.awayScore ?? 0}, ${home} ${g.homeScore ?? 0}`
  switch (g.state) {
    case 'not_started':
      return `Not started. Kickoff ${formatKickoff(g.kickoffAt, { timeZone: tz })}`
    case 'in_progress':
      return g.homeScore === undefined
        ? 'In progress. No score yet'
        : `In progress. ${score}${detail ? `, ${detail}` : ''}`
    case 'final':
      return `Final. ${score}`
    case 'postponed':
      return 'Postponed'
    case 'cancelled':
      // What a cancelled game means is the league's setting, read from the engine's outcome.
      return riders.some((r) => r.outcome === 'missing')
        ? 'Cancelled. Picks on this game count as missing'
        : 'Cancelled. Picks on this game are void'
  }
}

/** "A and B: safe. C: loses a life (1 left)." grouped by what happens. */
function Consequences({
  riders,
  pick,
  name,
}: {
  riders: WhatIfRider[]
  pick: (r: WhatIfRider) => Verdict | null
  name: Name
}) {
  const groups = new Map<string, { v: Verdict; ids: string[] }>()
  for (const r of riders) {
    const v = pick(r)
    if (!v) continue
    const key = v.verdict === 'life_lost' ? `life_lost:${v.livesAfter}` : v.verdict
    const g = groups.get(key) ?? { v, ids: [] }
    g.ids.push(r.playerId)
    groups.set(key, g)
  }
  return (
    <>
      {[...groups.values()].map(({ v, ids }, i) => (
        <span key={i}>
          {i > 0 && '; '}
          <Names ids={ids} name={name} />{' '}
          <span className={cn('font-semibold', VERDICT_TONE[v.verdict])}>{verdictLine(v)}</span>
        </span>
      ))}
    </>
  )
}

function GameBlock({
  game,
  riders,
  name,
  tz,
  detail,
}: {
  game: WhatIfGame
  riders: WhatIfRider[]
  name: Name
  tz: string
  detail?: string
}) {
  const sides = [game.awayTeamId, game.homeTeamId]
    .map((teamId) => ({ teamId, riders: riders.filter((r) => r.teamId === teamId) }))
    .filter((s) => s.riders.length > 0)
  const holding = game.state === 'in_progress' || game.state === 'final'
  return (
    <li className="card p-4" data-testid="at-stake-game">
      <h3 className="flex flex-wrap items-center gap-x-2 font-display text-lg font-bold uppercase text-ink-50">
        <TeamMonogram teamId={game.awayTeamId} size="xs" />
        {teamName(game.awayTeamId)}
        <span className="text-ink-400">at</span>
        <TeamMonogram teamId={game.homeTeamId} size="xs" />
        {teamName(game.homeTeamId)}
      </h3>
      <p
        className={cn(
          'mt-0.5 text-sm',
          game.state === 'in_progress' ? 'text-gold-300' : 'text-ink-300',
        )}
      >
        {gameStatus(game, riders, tz, detail)}
      </p>
      <ul className="mt-3 space-y-3">
        {sides.map((side) => (
          <li key={side.teamId} className="text-sm text-ink-200">
            <p className="flex flex-wrap items-center gap-2">
              <span className="flex -space-x-2" aria-hidden="true">
                {side.riders.slice(0, MANY).map((r) => (
                  <Headshot
                    key={r.playerId}
                    name={name(r.playerId)}
                    playerId={r.playerId}
                    size="xs"
                    status="alive"
                  />
                ))}
              </span>
              <span>
                <Names ids={side.riders.map((r) => r.playerId)} name={name} /> riding{' '}
                <strong className="text-ink-50">{teamName(side.teamId)}</strong>
              </span>
            </p>
            <div className="mt-1 space-y-0.5 pl-1 text-ink-300">
              {holding && game.state === 'in_progress' && side.riders.some((r) => r.holding) && (
                <p>
                  <span className="text-ink-400">If the score holds: </span>
                  <Consequences riders={side.riders} pick={(r) => r.holding} name={name} />
                </p>
              )}
              {game.state === 'final' && (
                <p>
                  <span className="text-ink-400">Result: </span>
                  <Consequences riders={side.riders} pick={(r) => r.holding} name={name} />
                </p>
              )}
              {(game.state === 'not_started' || game.state === 'in_progress') && (
                <>
                  <p>
                    <span className="text-ink-400">If {teamName(side.teamId)} win: </span>
                    <Consequences riders={side.riders} pick={(r) => r.ifWin} name={name} />
                  </p>
                  <p>
                    <span className="text-ink-400">If {teamName(side.teamId)} lose: </span>
                    <Consequences riders={side.riders} pick={(r) => r.ifLose} name={name} />
                  </p>
                  <p>
                    <span className="text-ink-400">If it ends tied: </span>
                    <Consequences riders={side.riders} pick={(r) => r.ifTie} name={name} />
                  </p>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </li>
  )
}

function winnerLabel(game: WhatIfGame, side: SideResult): string {
  if (side === 'tie') return `${teamName(game.homeTeamId)} and ${teamName(game.awayTeamId)} tie`
  return `${teamName(side === 'home' ? game.homeTeamId : game.awayTeamId)} win`
}

const TIEBREAK_TEXT = {
  lives: 'Most lives left decides it.',
  'season-margin': 'Level on lives; the season point margin decides it.',
  'final-week-margin': 'Level on lives and season margin; the week’s point margin decides it.',
  'dead-heat': 'Level on lives and both margins; the commissioner decides.',
  'margin-pending':
    'Level on lives; point margins would decide it, and some scores are not in yet.',
  'commissioner-decision': 'The commissioner has recorded the result.',
} as const

function describeScenario(s: WhatIfScenario, name: Name): string {
  const list = (ids: string[]) => ids.map(name).join(', ')
  const parts: string[] = []
  if (s.undecidedIds.length > 0)
    parts.push(`${list(s.undecidedIds)} are level on lives, and who wins is not known yet.`)
  else if (s.championIds.length === 1) parts.push(`${name(s.championIds[0]!)} wins the league.`)
  else if (s.championIds.length > 1) parts.push(`${list(s.championIds)} are co-champions.`)
  else if (s.finalistIds.length > 0)
    parts.push(`${list(s.finalistIds)} finish tied; the commissioner decides.`)
  if (
    s.championIds.length === 0 &&
    s.finalistIds.length === 0 &&
    s.undecidedIds.length === 0 &&
    s.reprievedIds.length > 0
  )
    parts.push(
      `${list(s.reprievedIds)} would all go out together, so they play on with one life each.`,
    )
  if (s.eliminatedIds.length > 0) parts.push(`${list(s.eliminatedIds)} eliminated.`)
  if (s.championIds.length === 0 && s.finalistIds.length === 0 && s.undecidedIds.length === 0)
    parts.push(s.remainingIds.length > 0 ? `${list(s.remainingIds)} remain.` : 'Nobody remains.')
  if (s.tiebreak) parts.push(TIEBREAK_TEXT[s.tiebreak])
  if (!s.settled) parts.push('Not settled yet.')
  return parts.join(' ')
}

function Scenario({ s, games, name }: { s: WhatIfScenario; games: WhatIfGame[]; name: Name }) {
  const by = new Map(games.map((g) => [g.gameId, g]))
  const label = Object.entries(s.results)
    .map(([id, side]) => (by.has(id) ? winnerLabel(by.get(id)!, side) : null))
    .filter(Boolean)
    .join(', ')
  return (
    <li className="text-sm text-ink-200">
      <strong className="text-ink-50">{label}.</strong> {describeScenario(s, name)}
    </li>
  )
}

export function AtStake({
  projection,
  profileOf,
  tz,
  liveDetail = {},
}: {
  projection: WeekProjection
  profileOf: (playerId: string) => PlayerProfile
  tz: string
  /** Game id to where it is up to ("3rd 5:21"), when the provider says. */
  liveDetail?: Record<string, string>
}) {
  const name: Name = (id) => profileOf(id).displayName
  const p = projection
  if (!p.atStake) return null
  const hidden = p.riders.filter((r) => r.pickState === 'hidden')
  const missing = p.riders.filter((r) => r.pickState === 'missing')
  const hold = p.ifScoresHold
  const scenarios = p.scenarios
  return (
    <section className="card p-5 md:p-6" aria-labelledby="stake-title" data-testid="at-stake">
      <p className="eyebrow">Week {p.week}</p>
      <h2 id="stake-title" className="flex items-center gap-2 text-3xl text-ink-50">
        <Scale className="h-6 w-6 text-gold-300" aria-hidden="true" /> What’s at stake
      </h2>
      <p className="mt-1 text-sm text-ink-300">
        Picks are locked. {p.pendingCount}{' '}
        {p.pendingCount === 1 ? 'survivor has' : 'survivors have'} a game still to play. Scores are
        as they stand now and can change.
      </p>

      <ul className="mt-4 grid gap-3 lg:grid-cols-2">
        {p.games.map((g) => (
          <GameBlock
            key={g.gameId}
            game={g}
            riders={p.riders.filter((r) => r.gameId === g.gameId)}
            name={name}
            tz={tz}
            detail={liveDetail[g.gameId]}
          />
        ))}
      </ul>

      {(hidden.length > 0 || missing.length > 0) && (
        <p className="mt-3 text-sm text-ink-300">
          {hidden.length > 0 && (
            <>
              {hidden.length} pick{hidden.length === 1 ? ' is' : 's are'} not visible yet.{' '}
            </>
          )}
          {missing.length > 0 && (
            <>
              <Names ids={missing.map((r) => r.playerId)} name={name} /> made no pick
              {missing.every((r) => r.consumedLife)
                ? ` and ${missing.length === 1 ? 'has' : 'have'} already lost a life.`
                : ', which costs no life in this league.'}
            </>
          )}
        </p>
      )}

      {hold && (
        <div className="mt-4 rounded-xl border border-gold-400/30 p-4" data-testid="if-scores-hold">
          <h3 className="font-display text-lg font-bold uppercase text-gold-300">
            If the scores hold
          </h3>
          <p className="mt-1 text-sm text-ink-200">{describeScenario(hold, name)}</p>
        </div>
      )}

      {!hold && scenarios && scenarios.length > 0 && (
        <div className="mt-4" data-testid="scenarios">
          <h3 className="font-display text-lg font-bold uppercase text-ink-50">
            How the week could end
          </h3>
          {scenarios.length <= MANY ? (
            <ol className="mt-2 space-y-2">
              {scenarios.map((s, i) => (
                <Scenario key={i} s={s} games={p.games} name={name} />
              ))}
            </ol>
          ) : (
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-sky-400">
                Show all {scenarios.length} outcomes
              </summary>
              <ol className="mt-2 space-y-2">
                {scenarios.map((s, i) => (
                  <Scenario key={i} s={s} games={p.games} name={name} />
                ))}
              </ol>
            </details>
          )}
        </div>
      )}
      {!hold && scenarios === null && p.scenariosOmitted && p.scenariosOmitted !== 'none-open' && (
        <p className="mt-4 text-sm text-ink-400">
          {p.scenariosOmitted === 'too-many-games'
            ? `More than ${MAX_SCENARIO_GAMES} games are open, too many to list every way the league could end.`
            : p.scenariosOmitted === 'sealed-pick'
              ? 'Some picks are not visible yet, so the ways the league could end are not listed.'
              : 'A game is postponed, so the ways the league could end are not listed.'}{' '}
          Each game above says what it means for the players on it.
        </p>
      )}
    </section>
  )
}
