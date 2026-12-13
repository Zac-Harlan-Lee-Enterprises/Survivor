import type { SeasonSnapshot } from '../models'
import { deadlinesByWeek } from './picks'

/**
 * The seal guard. The repository is public and the demo fixture is compiled
 * into the public bundle, so redaction in the browser is not a seal: a pick
 * with a team must not exist ANYWHERE that is committed or bundled until the
 * week's shared deadline has passed. Before the deadline only the
 * `hiddenPicks` stub (player and week, no team) may be recorded.
 *
 * Pure: the caller supplies `now`.
 */

export interface EarlyPick {
  playerId: string
  week: number
  deadlineAt: string
}

/** Weeks whose shared deadline has not passed at `now`, with that deadline. */
export function unlockedWeeks(snapshot: SeasonSnapshot, now: Date): Map<number, string> {
  const out = new Map<number, string>()
  for (const [week, deadlineAt] of deadlinesByWeek(snapshot, now)) {
    if (deadlineAt != null && now.getTime() < new Date(deadlineAt).getTime()) {
      out.set(week, deadlineAt)
    }
  }
  return out
}

/** Every pick that carries a team for a week that is not yet locked. */
export function findEarlyPicks(snapshot: SeasonSnapshot, now: Date): EarlyPick[] {
  const open = unlockedWeeks(snapshot, now)
  return snapshot.picks
    .filter((p) => open.has(p.week))
    .map((p) => ({ playerId: p.playerId, week: p.week, deadlineAt: open.get(p.week) as string }))
}

/** One line per early pick, for the error a guard throws. No team is named. */
export function describeEarlyPicks(early: EarlyPick[]): string {
  return (
    `${early.length} pick(s) carry a team before their week's deadline: ` +
    early.map((e) => `${e.playerId} week ${e.week} (locks ${e.deadlineAt})`).join('; ') +
    '. Record it as sealed(receipt) and keep the team in data/local/pending-picks.json (see AGENTS.md).'
  )
}

/**
 * Looks for pick records of unlocked weeks in built JavaScript. A pick id has
 * the form `pick-<player>-<week>`, so any such id ending in an unlocked week
 * means a team-bearing pick reached the bundle.
 */
export function findEarlyPickIdsInText(text: string, weeks: Iterable<number>): string[] {
  const hits: string[] = []
  for (const week of weeks) {
    const re = new RegExp(`pick-[a-z0-9-]*-${week}(?=["'\`])`, 'g')
    for (const m of text.matchAll(re)) hits.push(m[0])
  }
  return hits
}
