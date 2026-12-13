import { describe, expect, it } from 'vitest'
import { evaluateSeason, findStanding, type PlayerStanding } from '@/domain'
import { kickoffFor, scenario } from '@/domain/testing/scenario'
import { epitaphFor, type Epitaph } from './epitaphs'

const AFTER = kickoffFor(4, 48)

/** A made-up recap table; the real one is keyed by seeded player ids. */
const RECAPS: Record<string, Epitaph> = {
  'ned-example': { recap: 'A carved recap.', writtenAfterWeek: 5 },
}

/** Nell Example, buried by three losses in weeks 1–3 — two weeks before the week his recap was carved for. */
function outInWeek3(): PlayerStanding {
  const snap = scenario()
    // A survivor, or a lone player going out would be crowned co-champion.
    .players('ned-example', 'survivor')
    .game(1, 'LAC', 'ARI', { final: 'ARI', score: [14, 26] })
    .game(2, 'TB', 'CLE', { final: 'CLE', score: [19, 23] })
    .game(3, 'SF', 'ARI', { final: 'ARI', score: [30, 36] })
    .pick('ned-example', 1, 'LAC')
    .pick('ned-example', 2, 'TB')
    .pick('ned-example', 3, 'SF')
    .pick('survivor', 1, 'ARI')
    .pick('survivor', 2, 'CLE')
    .pick('survivor', 3, 'ARI')
    .build()
  const s = findStanding(evaluateSeason(snap, { now: AFTER }), 'ned-example')!
  expect(s.status).toBe('eliminated')
  expect(s.eliminatedWeek).toBe(3)
  return s
}

describe('epitaphFor', () => {
  it('is nothing for the living', () => {
    const snap = scenario()
      .players('ned-example')
      .game(1, 'GB', 'CHI', { final: 'GB' })
      .pick('ned-example', 1, 'GB')
      .build()
    const s = findStanding(evaluateSeason(snap, { now: AFTER }), 'ned-example')!
    expect(epitaphFor('ned-example', 'Nell Example', s, RECAPS)).toBeNull()
  })

  it('shows the commissioner’s recap when the player went out in the week it was written for', () => {
    const s = { ...outInWeek3(), eliminatedWeek: RECAPS['ned-example']!.writtenAfterWeek }
    expect(epitaphFor('ned-example', 'Nell Example', s, RECAPS)).toBe(RECAPS['ned-example']!.recap)
  })

  it('falls back to the record when a corrected result moves the elimination week', () => {
    const text = epitaphFor('ned-example', 'Nell Example', outInWeek3(), RECAPS)!
    expect(text).not.toBe(RECAPS['ned-example']!.recap)
    expect(text).toContain('left it in week 3')
  })

  it('falls back to the record for a player with no recap yet', () => {
    const text = epitaphFor('nobody-yet', 'Nell Example', outInWeek3(), RECAPS)!
    expect(text).toContain('Rest in peace, Nell')
  })
})
