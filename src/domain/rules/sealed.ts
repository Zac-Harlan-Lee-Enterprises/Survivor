import { SeasonSnapshotSchema, type SeasonSnapshot } from '../models'
import { deadlinesByWeek, isWeekLocked } from './picks'

/**
 * The seal guard. The repository is public and the demo fixture is compiled
 * into the public bundle, so redaction in the browser is not a seal: a pick
 * with a team must not exist ANYWHERE that is committed or bundled until the
 * week's shared deadline has passed. Before the deadline only the
 * `hiddenPicks` stub (player and week, no team) may be recorded.
 *
 * Pure: the caller supplies `now`.
 */

/**
 * The generator promotes a sealed pick into the fixture only this long after
 * the deadline, so a developer clock running a little fast cannot publish a
 * team early. A rule on top of isWeekLocked, not a second definition of it.
 */
export const PROMOTE_MARGIN_MS = 10 * 60_000

export interface EarlyPick {
  playerId: string
  week: number
  /** null: the week has no deadline, which counts as not locked. */
  deadlineAt: string | null
}

/** Weeks that are not locked at `now`, with their deadline (null: none, so sealed). */
export function unlockedWeeks(snapshot: SeasonSnapshot, now: Date): Map<number, string | null> {
  const out = new Map<number, string | null>()
  for (const [week, deadlineAt] of deadlinesByWeek(snapshot, now)) {
    if (!isWeekLocked(deadlineAt, now)) out.set(week, deadlineAt)
  }
  return out
}

/** Every pick that carries a team for a week that is not yet locked. */
export function findEarlyPicks(snapshot: SeasonSnapshot, now: Date): EarlyPick[] {
  const open = unlockedWeeks(snapshot, now)
  const weekOfGame = new Map(snapshot.games.map((g) => [g.id, g.week]))
  const out: EarlyPick[] = []
  for (const p of snapshot.picks) {
    // Judge by the game the pick points at as well as by its stated week, so a
    // mislabelled week or an odd id cannot hide a team for an unlocked game.
    const week = [weekOfGame.get(p.gameId), p.week].find((w) => w !== undefined && open.has(w))
    if (week !== undefined) {
      out.push({ playerId: p.playerId, week, deadlineAt: open.get(week) ?? null })
    }
  }
  return out
}

/**
 * The text the generator writes for a snapshot. The schema is not strict, so
 * parsing drops unknown keys; but the bundler ships the raw file. A fixture
 * whose raw text differs from this carries something the parse hides (an extra
 * key, a field on a stub, a blob), so the guards require equality.
 */
export function canonicalFixtureText(raw: string): string {
  return JSON.stringify(SeasonSnapshotSchema.parse(JSON.parse(raw)), null, 2) + '\n'
}

/** One line per early pick, for the error a guard throws. No team is named. */
export function describeEarlyPicks(early: EarlyPick[]): string {
  return (
    `${early.length} pick(s) carry a team before their week's deadline: ` +
    early
      .map((e) => `${e.playerId} week ${e.week} (locks ${e.deadlineAt ?? 'no deadline yet'})`)
      .join('; ') +
    '. Record it as sealed(receipt) and keep the team in data/local/pending-picks.json (see AGENTS.md).'
  )
}
