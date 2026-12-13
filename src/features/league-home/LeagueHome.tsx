import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { CalendarOff, Crown, Flame, Skull, Zap } from 'lucide-react'
import { useLeagueContext, useLeagueTimeZone } from '@/app/hooks'
import { useSession } from '@/app/hooks'
import { useSelectedWeek } from '@/app/useSelectedWeek'
import { useLiveScores } from '@/app/useLiveScores'
import { useWeekLines } from '@/app/useWeekLines'
import { WeekSelect } from '@/components/WeekSelect'
import {
  applyGameOverrides,
  changedScores,
  getTeam,
  projectWeek,
  ridersByGame,
  teamsOnBye,
  weekSummary,
  type NFLGame,
  type PlayerStanding,
  type ScoreChange,
  type ScoreLine,
  type GameLine,
} from '@/domain'
import { DeathArrives } from '@/components/DeathArrives'
import { Headshot } from '@/components/Headshot'
import { PlayerCard } from '@/components/PlayerCard'
import { LeagueMessage } from './LeagueMessage'
import { AtStake } from './AtStake'
import { GraveMarker } from '@/components/GraveMarker'
import { TeamMonogram } from '@/components/TeamMonogram'
import { Countdown } from '@/components/Countdown'
import { Button } from '@/components/ui/button'
import { useConfetti } from '@/components/useConfetti'
import { ChampionBanner } from '@/components/ChampionBanner'
import { useCurrentBanner } from '@/app/useCurrentBanner'
import { citationFor } from '@/lib/citations'
import { formatKickoff } from '@/lib/time'
import { getConfig } from '@/config/env'
import { cn } from '@/lib/cn'
import { deathAct, graveyardPreview } from '@/lib/graveyard'

export function LeagueHome() {
  const tz = useLeagueTimeZone()
  const { readOnly } = getConfig()
  const { league, snapshot, evaluation, profileOf, viewer } = useLeagueContext()
  const session = useSession()
  const week = weekSummary(evaluation, evaluation.currentWeek)
  const alive = evaluation.standings.filter((s) => s.status === 'alive')
  const bubble = alive.filter((s) => s.livesRemaining === 1)
  const champions = evaluation.standings.filter(
    (s) => s.status === 'champion' || s.status === 'co-champion',
  )
  const finalists = evaluation.standings.filter((s) => s.status === 'finalist')
  // A week with new dead, only they get a funeral and the older graves are plain
  // stones under them. A week without, every grave plays its funeral.
  const { fresh: freshGraves, old: oldGraves } = graveyardPreview(evaluation)
  const graveyard = [...freshGraves, ...oldGraves]
  // Only the week's dead get a full funeral. A week nobody died, the most recent
  // row stands in so Death still has graves to wait for; the rest are small stones.
  const staged = freshGraves.length > 0 ? freshGraves : oldGraves.slice(0, GRAVES_PER_ROW)
  const plain = freshGraves.length > 0 ? oldGraves : oldGraves.slice(GRAVES_PER_ROW)
  // The hero reports the LIVE week — next kickoff, deadline, whether picks are
  // open — so it must not follow the week someone is browsing.
  const currentWeekGames = snapshot.games
    .filter((g) => g.week === evaluation.currentWeek)
    .sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt))
  const { week: viewedWeek } = useSelectedWeek()
  // Overrides are applied here as everywhere else (engine, picks, results): a
  // commissioner correction must show on the tile, which already has copy for it.
  const slate = applyGameOverrides(snapshot.games, snapshot.gameOverrides ?? [])
    .filter((g) => g.week === viewedWeek)
    .sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt))
  const liveScores = useLiveScores(snapshot.season.year, viewedWeek, slate)
  const lines = useWeekLines(snapshot.season.year, viewedWeek, slate)
  const byes = teamsOnBye(snapshot.games, snapshot.season.year, viewedWeek)
  const nextKickoff = currentWeekGames.find(
    (g) =>
      g.status === 'scheduled' &&
      new Date(g.kickoffAt).getTime() > new Date(evaluation.evaluatedAt).getTime(),
  )
  // What is at stake: derived by the rules engine from picks and the scores as
  // they stand (see projectWeek). The panel only words it.
  const projection = useMemo(
    () => projectWeek(snapshot, { now: evaluation.evaluatedAt }),
    [snapshot, evaluation.evaluatedAt],
  )
  const slateRiders = useMemo(
    () => ridersByGame(evaluation, viewedWeek, snapshot.hiddenPicks),
    [evaluation, viewedWeek, snapshot.hiddenPicks],
  )
  const me = session
    ? evaluation.standings.find((s) => s.playerId === session.actor.playerId)
    : undefined
  const hiddenSet = new Set(snapshot.hiddenPicks.map((h) => `${h.playerId}:${h.week}`))
  const pickVisible = (s: PlayerStanding) =>
    !hiddenSet.has(`${s.playerId}:${evaluation.currentWeek}`)

  // (Once the banner has unrolled: see .rafter-unroll in index.css.)
  const celebrate = useConfetti(champions, { after: 1900 })
  const banner = useCurrentBanner()
  const citations = champions.flatMap((c) => {
    const text = citationFor(
      c.playerId,
      profileOf(c.playerId).displayName,
      c,
      evaluation.standings,
      evaluation.decidedWeek,
      league.name,
    )
    return text ? [{ playerId: c.playerId, text }] : []
  })

  return (
    <div className="space-y-10">
      {banner && (
        <section className="pt-2 text-center" aria-labelledby="champ-title">
          <h2 id="champ-title" className="sr-only">
            {banner.winners.length > 1 ? 'Co-champions' : 'Champion'}
          </h2>
          <ChampionBanner ref={celebrate} banner={banner} league={league.name} unroll />
          {citations.map((c) => (
            <p
              key={c.playerId}
              className="mx-auto mt-8 max-w-3xl text-left text-base leading-relaxed text-ink-100 md:text-lg"
            >
              {c.text}
            </p>
          ))}
          <Link
            to="/champions"
            className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-gold-300 underline-offset-4 hover:underline"
          >
            <Crown className="h-4 w-4" aria-hidden="true" /> Hall of Champions
          </Link>
        </section>
      )}

      {/* Scoreboard hero */}
      <section className="scoreboard card overflow-hidden p-6 md:p-8" aria-labelledby="hero-title">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="eyebrow">{snapshot.season.label}</p>
            <h1
              id="hero-title"
              className="mt-1 text-5xl font-extrabold leading-none text-ink-50 md:text-7xl"
            >
              Week {evaluation.currentWeek}
            </h1>
            <p className="mt-3 max-w-prose text-ink-200">
              {league.tagline ?? 'One pick. Three lives. Last one standing wins.'}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-4 text-center md:text-right">
            <Stat label="Still standing" value={alive.length} tone="alive" />
            <Stat label="On the bubble" value={bubble.length} tone="bubble" />
            <Stat label="Eliminated" value={evaluation.eliminatedIds.length} tone="out" />
          </dl>
        </div>
        <div className="mt-6 flex flex-col gap-3 border-t border-white/10 pt-5 md:flex-row md:items-center md:justify-between">
          <div className="text-ink-200">
            {week?.phase === 'open' && nextKickoff ? (
              <>
                <span className="eyebrow mr-2">Next kickoff</span>
                <Countdown to={nextKickoff.kickoffAt} className="text-2xl text-ink-50" prefix="" />
                <span className="ml-2 text-sm text-ink-300">
                  {getTeam(nextKickoff.awayTeamId)?.name} at {getTeam(nextKickoff.homeTeamId)?.name}{' '}
                  · {formatKickoff(nextKickoff.kickoffAt, { timeZone: tz })}
                </span>
              </>
            ) : week?.phase === 'locked' ? (
              <span>Week {evaluation.currentWeek} is under way. Picks are locked.</span>
            ) : week?.phase === 'final' ? (
              <span>Week {evaluation.currentWeek} is in the books.</span>
            ) : (
              <span>
                The schedule for this week hasn’t loaded yet — the commissioner can enter it
                manually.
              </span>
            )}
            {week?.deadlineAt && week.phase === 'open' && (
              <p className="mt-1 text-xs text-ink-400">
                Picks lock {formatKickoff(week.deadlineAt, { timeZone: tz })}
              </p>
            )}
          </div>
          {!readOnly && me && me.status === 'alive' && week?.phase === 'open' && (
            <Button size="lg" asChild>
              <Link to="/pick">
                <Zap className="h-5 w-5" aria-hidden="true" />{' '}
                {me.currentPick ? 'Review my pick' : 'Make my pick'}
              </Link>
            </Button>
          )}
          {!readOnly && !session && (
            <Button size="lg" variant="secondary" asChild>
              <Link to="/sign-in">Sign in to pick</Link>
            </Button>
          )}
        </div>
      </section>

      <AtStake
        projection={projection}
        profileOf={profileOf}
        tz={tz}
        liveDetail={viewedWeek === evaluation.currentWeek ? liveScores.detail : {}}
      />

      <LeagueMessage week={evaluation.currentWeek} />

      {finalists.length > 0 && (
        <section className="card border-gold-400/40 p-6" aria-labelledby="final-title">
          <h2 id="final-title" className="text-2xl text-gold-300">
            Tied finalists
          </h2>
          <p className="mt-1 text-ink-300">
            Everyone left went down in the same week. The commissioner will record the tiebreaker.
          </p>
          <div className="mt-4 flex flex-wrap gap-4">
            {finalists.map((f) => {
              const p = profileOf(f.playerId)
              return (
                <div key={f.playerId} className="flex items-center gap-3">
                  <Headshot
                    name={p.displayName}
                    playerId={p.playerId}
                    size="md"
                    status="finalist"
                  />
                  <span className="font-display text-lg font-bold uppercase">{p.displayName}</span>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* Still standing */}
      <section aria-labelledby="alive-title">
        <div className="mb-4 flex items-end justify-between">
          <h2 id="alive-title" className="text-3xl text-ink-50">
            Still standing <span className="text-ink-400">({alive.length})</span>
          </h2>
          <Link
            to="/leaderboard"
            className="inline-flex min-h-11 items-center font-display text-sm font-bold uppercase tracking-wide text-sky-400 hover:underline"
          >
            Full leaderboard →
          </Link>
        </div>
        {alive.length === 0 && champions.length === 0 ? (
          <p className="text-ink-300">Nobody is standing. Brutal week.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {alive.map((s, i) => (
              <li key={s.playerId}>
                <PlayerCard
                  standing={s}
                  profile={profileOf(s.playerId)}
                  pickVisible={pickVisible(s)}
                  index={i}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* With a handful left, the cards above already show who is on the bubble. */}
      {bubble.length > 0 && alive.length > BUBBLE_STRIP_FROM && (
        <section className="card border-gold-400/30 p-5" aria-labelledby="bubble-title">
          <h2 id="bubble-title" className="flex items-center gap-2 text-2xl text-gold-300">
            <Flame className="h-5 w-5" aria-hidden="true" /> Living dangerously
          </h2>
          <p className="mt-1 text-sm text-ink-300">
            One life left. One more miss and they join the graveyard.
          </p>
          <ul className="mt-4 flex flex-wrap gap-4">
            {bubble.map((s) => {
              const p = profileOf(s.playerId)
              return (
                <li key={s.playerId}>
                  <Link
                    to={`/players/${encodeURIComponent(s.playerId)}`}
                    className="flex items-center gap-3 rounded-full pr-3 hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-sky-400"
                  >
                    <Headshot
                      name={p.displayName}
                      playerId={p.playerId}
                      size="sm"
                      status="alive"
                      bubble
                    />
                    <span className="font-display font-bold uppercase text-ink-50">
                      {p.displayName}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* The slate, for whichever week is being viewed */}
      <section aria-labelledby="slate-title">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="slate-title" className="text-3xl text-ink-50">
            {viewedWeek === evaluation.currentWeek
              ? 'This week’s slate'
              : `Week ${viewedWeek} slate`}
          </h2>
          {/* The header carries this control on desktop; here it is within
              reach of the thing it changes on a phone. */}
          <WeekSelect className="inline-flex shrink-0 md:hidden" />
        </div>
        {slate.length === 0 ? (
          <p className="text-ink-300">No games loaded for week {viewedWeek}.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {slate.map((g) => (
              <li key={g.id}>
                <GameRow
                  game={g}
                  detail={liveScores.detail[g.id]}
                  line={lines[g.id]}
                  riders={slateRiders.get(g.id)?.map((r) => ({
                    teamId: r.teamId,
                    people: r.playerIds.map((id) => ({
                      id,
                      name: profileOf(id).displayName,
                    })),
                  }))}
                  ridersCurrent={viewedWeek === evaluation.currentWeek}
                />
              </li>
            ))}
          </ul>
        )}
        {byes.length > 0 && (
          <div className="mt-4 rounded-xl border border-white/8 bg-white/[0.03] p-4">
            <h3 className="eyebrow flex items-center gap-2">
              <CalendarOff className="h-4 w-4" aria-hidden="true" /> On bye · {byes.length} teams
            </h3>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
              {byes.map((team) => (
                <li key={team.id} className="flex items-center gap-2 text-sm text-ink-300">
                  <TeamMonogram teamId={team.id} size="sm" muted />
                  <span className="font-display font-bold uppercase">{team.name}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink-400">A team on bye cannot be picked this week.</p>
          </div>
        )}
      </section>

      {/* Graveyard: this week's dead (or the latest few) get their funeral; the rest are small stones. */}
      {graveyard.length > 0 && (
        <section aria-labelledby="grave-title">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4">
            <h2 id="grave-title" className="flex items-center gap-2 text-3xl text-ink-50">
              <Skull className="h-6 w-6 text-flag-400" aria-hidden="true" />{' '}
              {freshGraves.length > 0 ? 'Fresh graves' : 'Survivor graveyard'}{' '}
              <span className="text-ink-400">({graveyard.length})</span>
            </h2>
            <Link
              to="/leaderboard#graveyard"
              className="inline-flex min-h-11 items-center font-display text-sm font-bold uppercase tracking-wide text-sky-400 hover:underline"
            >
              Pay respects →
            </Link>
          </div>
          {/* The stage: this week's dead, or the most recent row in a week nobody died. */}
          <div className="relative mx-auto max-w-4xl">
            <ul className="grid grid-cols-1 gap-6 py-6 sm:grid-cols-2 lg:grid-cols-3">
              {staged.map((s, i) => (
                <li key={s.playerId}>
                  <PlayerCard
                    standing={s}
                    profile={profileOf(s.playerId)}
                    pickVisible={viewer.isCommissioner}
                    index={i}
                    funeral
                    // A cascade along each row, not a chorus: each grave starts a beat after the last.
                    funeralDelay={(i % GRAVES_PER_ROW) * 1.1}
                  />
                </li>
              ))}
            </ul>
            {/* When the first funerals are over, Death arrives: this week's dead,
                or the top row when nobody died. A week without a life lost he
                checks his watch; a week with one, he dances. */}
            <DeathArrives after={staged} act={deathAct(evaluation)} />
          </div>
          {/* Everyone else, most recent first: small stones. The leaderboard has them in full. */}
          {plain.length > 0 && (
            <ul className="flex flex-wrap gap-x-2 gap-y-3" aria-label="Earlier graves">
              {plain.map((s) => (
                <li key={s.playerId}>
                  <GraveMarker standing={s} name={profileOf(s.playerId).displayName} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

/** The "Living dangerously" strip appears only once the field is bigger than this. */
const BUBBLE_STRIP_FROM = 6

/** The graveyard's widest row. */
const GRAVES_PER_ROW = 3

function Stat({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone: 'alive' | 'bubble' | 'out'
}) {
  const color = { alive: 'text-turf-400', bubble: 'text-gold-300', out: 'text-flag-400' }[tone]
  return (
    <div>
      <dt className="eyebrow">{label}</dt>
      <dd className={cn('font-display text-5xl font-extrabold leading-none tabular-nums', color)}>
        {value}
      </dd>
    </div>
  )
}

/**
 * One game on the slate.
 *
 * Scores show while a game is being played, not only once it is over: an
 * in-progress game used to render no score at all and fall through to its
 * kickoff time, which read as though it had not started.
 *
 * `detail` is where the game is up to ("3rd 5:21"). It is passed in rather than
 * read from the game because it is display-only and never stored — see
 * ParsedScoreboard.liveDetail. `line` is the point spread, shown only before
 * kickoff, for the same reason.
 */
export function GameRow({
  game,
  detail,
  line,
  riders,
  ridersCurrent = true,
}: {
  game: NFLGame
  detail?: string
  line?: GameLine
  /** Who picked each side of this game, by name; sealed picks are never passed in. */
  riders?: { teamId: string; people: { id: string; name: string }[] }[]
  /** This week's picks are still in play ("riding"), as opposed to a past week's. */
  ridersCurrent?: boolean
}) {
  const tz = useLeagueTimeZone()
  const away = getTeam(game.awayTeamId)
  const home = getTeam(game.homeTeamId)
  const final = game.status === 'final'
  const playing = game.status === 'in_progress'
  const showScores = final || playing
  const winner = game.winnerTeamId
  const changed = useScoreChange(game)

  const side = (teamId: string, score: number | undefined, moved: boolean) => (
    <div
      className={cn(
        'flex items-center gap-2',
        final && winner && winner !== teamId && 'opacity-50',
      )}
    >
      <TeamMonogram teamId={teamId} size="sm" />
      <span className="font-display font-bold uppercase">{getTeam(teamId)?.name}</span>
      {showScores && (
        <span
          // Keyed on the value so the animation restarts on every change; without
          // a new key React reuses the node and the class change alone does nothing.
          key={score}
          className={cn('ml-auto font-display text-lg tabular-nums', moved && 'animate-score-bump')}
        >
          {score ?? 0}
        </span>
      )}
    </div>
  )

  return (
    <div
      className={cn(
        'card flex flex-col gap-1.5 p-3 text-sm',
        playing && 'border-gold-400/30',
        riders && riders.length > 0 && 'border-sky-400/50',
      )}
      data-riders={riders && riders.length > 0 ? '' : undefined}
    >
      {side(game.awayTeamId, game.awayScore, changed.away)}
      {side(game.homeTeamId, game.homeScore, changed.home)}
      <p className="text-xs text-ink-400">
        {final ? (
          winner === null ? (
            'Final \u00b7 Tie'
          ) : (
            `Final \u00b7 ${getTeam(winner ?? '')?.name} win`
          )
        ) : game.status === 'cancelled' ? (
          'Cancelled'
        ) : game.status === 'postponed' ? (
          `Postponed \u00b7 ${formatKickoff(game.kickoffAt, { timeZone: tz })}`
        ) : playing ? (
          <span className="font-semibold text-gold-300">
            {/* A live dot, not an emoji: it inherits colour and reads as decoration. */}
            <span
              className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-gold-400 align-middle"
              aria-hidden="true"
            />
            {detail ?? 'In progress'}
          </span>
        ) : (
          <>
            {`${away?.abbreviation} at ${home?.abbreviation} \u00b7 ${formatKickoff(game.kickoffAt, { timeZone: tz })}`}
            {line && <SpreadTag line={line} />}
          </>
        )}
        {game.resultSource === 'commissioner' && ' \u00b7 corrected by commissioner'}
      </p>
      {riders && riders.length > 0 && (
        <ul className="mt-1 space-y-1 border-t border-white/10 pt-2" aria-label="Survivor picks">
          {riders.map((r) => (
            <li key={r.teamId} className="flex items-center gap-2 text-xs text-ink-200">
              <span className="flex -space-x-2" aria-hidden="true">
                {r.people.slice(0, 4).map((p) => (
                  <Headshot key={p.id} name={p.name} playerId={p.id} size="xs" status="alive" />
                ))}
              </span>
              <span>
                {r.people.length <= 4
                  ? r.people.map((p) => p.name).join(', ')
                  : `${r.people.length} survivors`}{' '}
                {ridersCurrent && !final ? 'riding' : 'picked'}{' '}
                <strong className="text-ink-50">{getTeam(r.teamId)?.abbreviation}</strong>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * The spread, set apart from the kickoff time: "DAL −9.5", or "Pick'em". A data
 * point for picking — who the market expects to win, and by how much — with
 * nothing about where to bet on it.
 */
function SpreadTag({ line }: { line: GameLine }) {
  const team = line.favoriteTeamId ? getTeam(line.favoriteTeamId) : null
  const text = team ? `${team.abbreviation} \u2212${line.points}` : "Pick'em"
  const spoken = team
    ? `Point spread: ${team.name} favored by ${line.points}`
    : 'Point spread: pick\u2019em, neither team favored'
  return (
    <span
      className="ml-1.5 inline-block rounded border border-white/10 px-1.5 py-px align-middle font-display text-[0.7rem] font-semibold tracking-wide text-ink-300"
      title="Point spread: who is favored, and by how much. A guide for picking."
    >
      <span className="sr-only">{spoken}</span>
      <span aria-hidden="true">{text}</span>
    </span>
  )
}

/**
 * Which side of this game just scored, true for about a second after it moves.
 *
 * The comparison itself is a pure domain function; all this adds is the memory
 * of the previous reading and a timer to stop the highlight. A first reading is
 * never a change, so opening the page mid-game does not flash every tile.
 */
function useScoreChange(game: NFLGame): ScoreChange {
  const previous = useRef<ScoreLine | undefined>(undefined)
  const [changed, setChanged] = useState<ScoreChange>({ home: false, away: false })

  useEffect(() => {
    const next = { homeScore: game.homeScore, awayScore: game.awayScore }
    const moved = changedScores(previous.current, next)
    previous.current = next
    if (!moved.home && !moved.away) return
    setChanged(moved)
    const id = window.setTimeout(() => setChanged({ home: false, away: false }), 1000)
    return () => window.clearTimeout(id)
  }, [game.homeScore, game.awayScore])

  return changed
}
