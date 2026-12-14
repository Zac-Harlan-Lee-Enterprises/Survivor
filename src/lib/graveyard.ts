import { weekSummary, type PlayerStanding, type SeasonEvaluation } from '@/domain'

/**
 * The week on stage: the week being played. Its dead are the fresh graves, and
 * what happened in it decides what Death does when he comes. From Thursday's
 * lock through Monday night that is the current week; once its games are over
 * and the next week opens for picks, it stays on stage until that next week
 * locks, so the review goes up beside its funerals.
 */
export function funeralWeek(evaluation: SeasonEvaluation): number {
  const now = weekSummary(evaluation, evaluation.currentWeek)
  // A week not yet under way (open for picks, or its schedule not loaded) leaves
  // the week before it on stage.
  const notStarted = !now || now.phase === 'open' || now.phase === 'no-data'
  return notStarted && evaluation.currentWeek > 1
    ? evaluation.currentWeek - 1
    : evaluation.currentWeek
}

/**
 * Splits the fallen for the league page's graveyard, in one pass.
 *
 * `latest` is the stage: the dead of the most recent week in which anyone was
 * eliminated, every one of them and nobody else (the commissioner's decision,
 * 2026-12-13: a week nobody died, the stage had filled a row of three from older
 * weeks too). They play a funeral; `earlier`, everyone else who has fallen, are
 * small stones under them. `fresh` says the stage is the week on stage's own dead
 * (`funeralWeek`), which titles the section "Fresh graves". Nobody can be out
 * later than the week on stage, so in a week with deaths the stage is exactly
 * that week's dead. Standings arrive with the most recently eliminated first,
 * and both lists keep that order.
 */
export function graveyardStage(evaluation: SeasonEvaluation): {
  latest: PlayerStanding[]
  earlier: PlayerStanding[]
  fresh: boolean
} {
  const fallen = evaluation.standings.filter((s) => s.status === 'eliminated')
  const week = Math.max(...fallen.map((s) => s.eliminatedWeek ?? -Infinity))
  const latest = fallen.filter((s) => s.eliminatedWeek === week)
  return {
    latest,
    earlier: fallen.filter((s) => s.eliminatedWeek !== week),
    fresh: latest.length > 0 && week === funeralWeek(evaluation),
  }
}

/** What Death does when he stops to look at you. */
export type DeathAct = 'watch' | 'dance'

/**
 * Death's act for the week on stage. A week in which nobody lost a life bores
 * him: he takes out his pocket watch. The week somebody loses one (a miss or
 * a missing pick, eliminated or not) he puts on the straw boater and dances.
 * Read from the engine's own account of each player's week, never recounted.
 */
export function deathAct(evaluation: SeasonEvaluation): DeathAct {
  const week = funeralWeek(evaluation)
  const lifeLost = evaluation.standings.some((s) =>
    s.history.some((h) => h.week === week && h.consumedLife),
  )
  return lifeLost ? 'dance' : 'watch'
}
