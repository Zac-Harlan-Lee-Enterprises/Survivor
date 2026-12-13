import { describe, expect, it } from 'vitest'
import { SeasonSnapshotSchema } from '../models'
import { scenario, kickoffFor } from '../testing/scenario'
import { isWeekLocked } from './picks'
import { describeEarlyPicks, findEarlyPicks, unlockedWeeks } from './sealed'

const build = () =>
  scenario()
    .players('ann', 'bob')
    .game(1, 'GB', 'CHI', { kickoff: kickoffFor(1, 0) })
    .game(2, 'KC', 'DEN', { kickoff: kickoffFor(2, 0) })

const before2 = new Date(kickoffFor(2, -48)) // week 1 locked, week 2 open
const afterLock2 = new Date(kickoffFor(2, -4 / 60)) // 4 min before kickoff: locked

describe('seal guard', () => {
  it('passes when only locked weeks carry a team', () => {
    const snap = build().pick('ann', 1, 'GB').build()
    expect(findEarlyPicks(snap, before2)).toEqual([])
  })

  it('passes when an unlocked week holds only a hiddenPicks stub', () => {
    const snap = build().pick('ann', 1, 'GB').build()
    snap.hiddenPicks = [{ playerId: 'bob', week: 2 }]
    expect(findEarlyPicks(snap, before2)).toEqual([])
  })

  it('FAILS when a planted team-bearing pick sits in an unlocked week', () => {
    const snap = build().pick('ann', 1, 'GB').pick('bob', 2, 'KC').build()
    const early = findEarlyPicks(snap, before2)
    expect(early).toHaveLength(1)
    expect(early[0]).toMatchObject({ playerId: 'bob', week: 2 })
    const message = describeEarlyPicks(early)
    expect(message).toContain('bob week 2')
    expect(message).not.toContain('KC')
  })

  it('lets the same pick through once the week has locked', () => {
    const snap = build().pick('bob', 2, 'KC').build()
    expect(findEarlyPicks(snap, afterLock2)).toEqual([])
  })

  it('names the open weeks with their deadlines', () => {
    const snap = build().build()
    expect([...unlockedWeeks(snap, before2).keys()]).toEqual([2])
  })
})

describe('seal guard: clock edges, games and schema', () => {
  const snapshot = () => build().pick('bob', 2, 'KC').build()
  const deadline2 = new Date(kickoffFor(2, 0)).getTime() - 5 * 60_000 // default 5 min lead

  it('now == the deadline is locked; one millisecond before is not', () => {
    expect(findEarlyPicks(snapshot(), new Date(deadline2))).toEqual([])
    expect(findEarlyPicks(snapshot(), new Date(deadline2 - 1))).toHaveLength(1)
    expect(isWeekLocked(new Date(deadline2).toISOString(), new Date(deadline2))).toBe(true)
    expect(isWeekLocked(new Date(deadline2).toISOString(), new Date(deadline2 - 1))).toBe(false)
  })

  it('a week with no deadline is NOT locked (fail closed)', () => {
    expect(isWeekLocked(null, new Date('2099-01-01'))).toBe(false)
    const snap = build().pick('bob', 2, 'KC').build()
    for (const g of snap.games) if (g.week === 2) g.status = 'cancelled'
    // Every game cancelled: no live deadline, so the pick is still flagged, any time.
    expect(findEarlyPicks(snap, new Date('2099-01-01'))).toHaveLength(1)
    expect(unlockedWeeks(snap, new Date('2099-01-01')).get(2)).toBeNull()
  })

  it('judges by the game, not by the pick’s stated week or id', () => {
    const snap = snapshot()
    const pick = snap.picks[0]!
    pick.week = 1 // mislabelled: its game is in week 2
    pick.id = 'whatever'
    expect(findEarlyPicks(snap, before2)).toHaveLength(1)
  })

  it('the schema still accepts a pick whose game is gone (a schedule replace keeps those)', () => {
    const snap = snapshot()
    snap.picks[0]!.gameId = 'gone'
    expect(SeasonSnapshotSchema.safeParse(snap).success).toBe(true)
  })

  it('the guard flags a pick with an unknown game in an open week or an undated week, not a locked one', () => {
    const open = snapshot()
    open.picks[0]!.gameId = 'gone' // week 2, open at before2
    expect(findEarlyPicks(open, before2)).toHaveLength(1)

    const undated = snapshot()
    undated.picks[0]!.gameId = 'gone'
    undated.picks[0]!.week = 7 // no game in week 7: nothing says it locked
    expect(findEarlyPicks(undated, afterLock2)).toHaveLength(1)

    const locked = build().pick('ann', 1, 'GB').build()
    locked.picks[0]!.gameId = 'gone' // week 1, locked at before2
    expect(findEarlyPicks(locked, before2)).toEqual([])
  })

  it('the schema rejects a pick whose week differs from its game’s week', () => {
    const snap = snapshot()
    snap.picks[0]!.week = 1
    const parsed = SeasonSnapshotSchema.safeParse(snap)
    expect(parsed.success).toBe(false)
    expect(JSON.stringify(parsed.error?.issues)).toContain('its game is in week 2')
    expect(SeasonSnapshotSchema.safeParse(snapshot()).success).toBe(true)
  })
})
