import { describe, expect, it } from 'vitest'
import { scenario, kickoffFor } from '../testing/scenario'
import { describeEarlyPicks, findEarlyPickIdsInText, findEarlyPicks, unlockedWeeks } from './sealed'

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

  it('FAILS a build output that holds a pick record of an unlocked week', () => {
    const bundle = 'x={id:"pick-ann-1",week:1},y={id:"pick-some-player-15",week:15}'
    expect(findEarlyPickIdsInText(bundle, [15])).toEqual(['pick-some-player-15'])
    expect(findEarlyPickIdsInText(bundle, [1])).toEqual(['pick-ann-1'])
    expect(findEarlyPickIdsInText(bundle, [5])).toEqual([])
  })
})
