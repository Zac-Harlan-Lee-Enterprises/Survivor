import { describe, expect, it } from 'vitest'
import { SeasonSnapshotSchema, evaluateSeason } from '@/domain'
import fixture from './fixtures/demo-season.json'

/**
 * The seeded league is real data about real people, hand-transcribed from
 * Teams and Outlook messages each week. A typo here is not a cosmetic bug: it
 * shows someone a pick they did not make, or costs them a life they did not
 * lose. These invariants are what `validatePick` would have enforced had the
 * picks arrived through the app, applied to the seed instead.
 */
describe('demo fixture', () => {
  const snapshot = SeasonSnapshotSchema.parse(fixture)
  const gamesById = new Map(snapshot.games.map((g) => [g.id, g]))

  it('parses as a season snapshot', () => {
    expect(snapshot.profiles).toHaveLength(30)
    expect(snapshot.picks.length).toBeGreaterThan(0)
  })

  it('records Dominic’s commissioner-supplied Vikings selection for week 7', () => {
    const picks = snapshot.picks.filter(
      (pick) => pick.playerId === 'dominic-green' && pick.week === 7,
    )
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({ teamId: 'MIN', submittedAt: '2026-10-22T17:54:23.000Z' })
    expect(gamesById.get(picks[0]?.gameId ?? '')).toMatchObject({
      week: 7,
      homeTeamId: 'MIN',
      awayTeamId: 'IND',
    })
  })

  it('records Cindy’s commissioner-supplied Houston selection for week 7', () => {
    const picks = snapshot.picks.filter(
      (pick) => pick.playerId === 'cindy-mendoza' && pick.week === 7,
    )
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({ teamId: 'HOU', submittedAt: '2026-10-22T17:59:20.000Z' })
  })

  it('records Tracy’s commissioner-supplied Broncos selection for week 7', () => {
    const picks = snapshot.picks.filter(
      (pick) => pick.playerId === 'tracy-nelson' && pick.week === 7,
    )
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({ teamId: 'DEN', submittedAt: '2026-10-22T18:02:42.000Z' })
  })

  it('records Melanie’s commissioner-supplied Texans selection for week 7', () => {
    const picks = snapshot.picks.filter(
      (pick) => pick.playerId === 'melanie-moeller' && pick.week === 7,
    )
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({ teamId: 'HOU', submittedAt: '2026-10-22T18:06:04.000Z' })
  })

  it('records Dave’s commissioner-supplied Jets selection for week 7', () => {
    const picks = snapshot.picks.filter(
      (pick) => pick.playerId === 'dave-johnson' && pick.week === 7,
    )
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({ teamId: 'NYJ', submittedAt: '2026-10-22T18:14:49.000Z' })
  })

  it('records Shahid’s commissioner-supplied Texans selection for week 7', () => {
    const picks = snapshot.picks.filter((pick) => pick.playerId === 'shahid-ali' && pick.week === 7)
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({ teamId: 'HOU', submittedAt: '2026-10-22T18:18:32.000Z' })
  })

  it('records Mike’s commissioner-supplied Texans selection for week 7', () => {
    const picks = snapshot.picks.filter(
      (pick) => pick.playerId === 'mike-lancaster' && pick.week === 7,
    )
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({ teamId: 'HOU', submittedAt: '2026-10-22T18:22:16.000Z' })
  })

  it('records Allison’s commissioner-supplied Jets selection for week 7', () => {
    const picks = snapshot.picks.filter(
      (pick) => pick.playerId === 'allison-petty' && pick.week === 7,
    )
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({ teamId: 'NYJ', submittedAt: '2026-10-22T18:26:14.000Z' })
  })

  it.each([
    ['cindy-mendoza', 'SEA', '2026-11-11T18:05:29.000Z', '2026-w10-SEA-at-LV'],
    ['dominic-green', 'JAX', '2026-11-11T20:25:19.000Z', '2026-w10-JAX-at-TEN'],
    ['melanie-moeller', 'BUF', '2026-11-11T21:12:45.000Z', '2026-w10-BUF-at-NYJ'],
    // Collected by the commissioner.
    ['tracy-nelson', 'JAX', '2026-11-11T22:12:00.000Z', '2026-w10-JAX-at-TEN'],
    // Collected by the commissioner.
    ['allison-petty', 'JAX', '2026-11-12T02:36:58.000Z', '2026-w10-JAX-at-TEN'],
  ])(
    'records %s’s week 10 pick with its team and receipt time',
    (playerId, teamId, submittedAt, gameId) => {
      const picks = snapshot.picks.filter((p) => p.playerId === playerId && p.week === 10)
      expect(picks).toHaveLength(1)
      expect(picks[0]).toMatchObject({ playerId, teamId, submittedAt, gameId })
    },
  )

  it('never has a hiddenPicks stub that also has a pick', () => {
    const picked = new Set(snapshot.picks.map((p) => `${p.playerId}:${p.week}`))
    for (const h of snapshot.hiddenPicks) {
      expect(picked.has(`${h.playerId}:${h.week}`), `${h.playerId} week ${h.week}`).toBe(false)
    }
  })

  it.each([
    ['cindy-mendoza', 'BUF', '2026-11-18T18:24:12.000Z', '2026-w11-MIA-at-BUF'],
    ['dominic-green', 'BUF', '2026-11-19T15:49:29.000Z', '2026-w11-MIA-at-BUF'],
    ['melanie-moeller', 'KC', '2026-11-19T16:51:11.000Z', '2026-w11-ARI-at-KC'],
    // Collected by the commissioner.
    ['tracy-nelson', 'BUF', '2026-11-17T15:25:58.000Z', '2026-w11-MIA-at-BUF'],
    // Collected by the commissioner, before the lock.
    ['allison-petty', 'HOU', '2026-11-20T00:00:37.000Z', '2026-w11-IND-at-HOU'],
  ])('records %s’s week 11 pick from Teams (%s)', (playerId, teamId, submittedAt, gameId) => {
    const picks = snapshot.picks.filter((pick) => pick.playerId === playerId && pick.week === 11)
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({ teamId, submittedAt, gameId })
  })

  it.each([
    ['dominic-green', 'NYG', '2026-11-24T16:33:45.000Z', '2026-w12-NYG-at-IND'],
    ['melanie-moeller', 'DAL', '2026-11-24T18:48:17.000Z', '2026-w12-PHI-at-DAL'],
    ['cindy-mendoza', 'NYG', '2026-11-25T19:15:42.000Z', '2026-w12-NYG-at-IND'],
    ['allison-petty', 'DAL', '2026-11-25T20:26:32.000Z', '2026-w12-PHI-at-DAL'],
    // Collected by the commissioner.
    ['tracy-nelson', 'WAS', '2026-11-25T21:47:09.000Z', '2026-w12-WAS-at-ARI'],
  ])('records %s’s week 12 pick from Teams (%s)', (playerId, teamId, submittedAt, gameId) => {
    const picks = snapshot.picks.filter((pick) => pick.playerId === playerId && pick.week === 12)
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({ teamId, submittedAt, gameId })
  })

  it.each([
    // Collected by the commissioner.
    ['tracy-nelson', 'TB', '2026-12-01T14:38:24.000Z', '2026-w13-LAC-at-TB'],
    ['cindy-mendoza', 'DEN', '2026-12-01T19:28:52.000Z', '2026-w13-MIA-at-DEN'],
    ['dominic-green', 'DEN', '2026-12-03T14:09:40.000Z', '2026-w13-MIA-at-DEN'],
  ])('records %s’s week 13 pick from Teams (%s)', (playerId, teamId, submittedAt, gameId) => {
    const picks = snapshot.picks.filter((pick) => pick.playerId === playerId && pick.week === 13)
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({ teamId, submittedAt, gameId })
  })

  it('records tracy-nelson’s week 14 pick from Teams (CHI)', () => {
    // Collected by the commissioner.
    const picks = snapshot.picks.filter((pick) => pick.playerId === 'tracy-nelson' && pick.week === 14)
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({
      teamId: 'CHI',
      submittedAt: '2026-12-09T02:21:07.714Z',
      gameId: '2026-w14-CHI-at-MIA',
    })
  })

  it('records dominic-green’s week 14 pick from Teams (DET)', () => {
    // Collected by the commissioner.
    const picks = snapshot.picks.filter((pick) => pick.playerId === 'dominic-green' && pick.week === 14)
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({
      teamId: 'DET',
      submittedAt: '2026-12-10T17:47:34.000Z',
      gameId: '2026-w14-TEN-at-DET',
    })
  })

  it('records cindy-mendoza’s week 14 pick from Teams (CHI), sent on time', () => {
    // Collected by the commissioner; recorded on time, before the lock.
    const picks = snapshot.picks.filter((pick) => pick.playerId === 'cindy-mendoza' && pick.week === 14)
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({
      teamId: 'CHI',
      submittedAt: '2026-12-09T21:58:17.000Z',
      gameId: '2026-w14-CHI-at-MIA',
    })
    // Past the Thu Dec 10 lock the engine must not count a week 14 miss for her.
    const evaluation = evaluateSeason(snapshot, { now: '2026-12-11T12:00:00.000Z' })
    const week14 = evaluation.standings
      .find((s) => s.playerId === 'cindy-mendoza')
      ?.history.find((h) => h.week === 14)
    expect(week14?.outcome).not.toBe('missing')
    expect(week14?.consumedLife).toBe(false)
  })

  it('records cindy-mendoza’s week 15 pick from Teams (GB), sent on time', () => {
    // Teams message "This week, I choose the Green Bay Packers", 10:50 AM CT Tue Dec 15; time is the message's created time.
    const picks = snapshot.picks.filter((pick) => pick.playerId === 'cindy-mendoza' && pick.week === 15)
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({
      teamId: 'GB',
      submittedAt: '2026-12-15T16:50:29.000Z',
      gameId: '2026-w15-MIA-at-GB',
    })
  })

  it('records dominic-green’s week 15 pick from Teams (GB)', () => {
    // Sent as a Teams message ("I'm going with Greenbay Packers this week."); time is the message's created time.
    const picks = snapshot.picks.filter((pick) => pick.playerId === 'dominic-green' && pick.week === 15)
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({
      teamId: 'GB',
      submittedAt: '2026-12-17T14:19:38.000Z',
      gameId: '2026-w15-MIA-at-GB',
    })
  })

  it('records tracy-nelson’s week 15 pick (GB), given by the commissioner', () => {
    // The commissioner said "tracy picks the packers"; time is when he said it, before the Thu Dec 17 lock.
    const picks = snapshot.picks.filter((pick) => pick.playerId === 'tracy-nelson' && pick.week === 15)
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({
      teamId: 'GB',
      submittedAt: '2026-12-17T23:33:04.000Z',
      gameId: '2026-w15-MIA-at-GB',
    })
  })

  it('records cindy-mendoza’s week 16 pick (TB)', () => {
    // Collected by the commissioner, before the lock.
    const picks = snapshot.picks.filter((pick) => pick.playerId === 'cindy-mendoza' && pick.week === 16)
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({
      teamId: 'TB',
      submittedAt: '2026-12-23T18:09:13.000Z',
      gameId: '2026-w16-TB-at-ATL',
    })
  })

  it('records dominic-green’s week 16 pick (NO)', () => {
    // Collected by the commissioner, before the lock.
    const picks = snapshot.picks.filter((pick) => pick.playerId === 'dominic-green' && pick.week === 16)
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({
      teamId: 'NO',
      submittedAt: '2026-12-23T13:36:40.000Z',
      gameId: '2026-w16-ARI-at-NO',
    })
  })

  it('records tracy-nelson’s week 16 pick (HOU)', () => {
    // Collected by the commissioner, before the lock.
    const picks = snapshot.picks.filter((pick) => pick.playerId === 'tracy-nelson' && pick.week === 16)
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({
      teamId: 'HOU',
      submittedAt: '2026-12-22T18:04:02.000Z',
      gameId: '2026-w16-HOU-at-PHI',
    })
  })

  it('points every pick at a game that week in which the team actually plays', () => {
    for (const pick of snapshot.picks) {
      const game = gamesById.get(pick.gameId)
      expect(game, `${pick.playerId} week ${pick.week}: no such game ${pick.gameId}`).toBeDefined()
      expect(game?.week, `${pick.playerId} week ${pick.week}: game is week ${game?.week}`).toBe(
        pick.week,
      )
      const playing = game?.homeTeamId === pick.teamId || game?.awayTeamId === pick.teamId
      expect(
        playing,
        `${pick.playerId} week ${pick.week}: ${pick.teamId} is not in ${game?.id}`,
      ).toBe(true)
    }
  })

  it('never reuses a team for the same player, and never double-picks a week', () => {
    const teamsUsed = new Map<string, Set<string>>()
    const weeksPicked = new Map<string, Set<number>>()
    for (const pick of [...snapshot.picks].sort((a, b) => a.week - b.week)) {
      const teams = teamsUsed.get(pick.playerId) ?? new Set()
      expect(
        teams.has(pick.teamId),
        `${pick.playerId} reused ${pick.teamId} in week ${pick.week}`,
      ).toBe(false)
      teams.add(pick.teamId)
      teamsUsed.set(pick.playerId, teams)

      const weeks = weeksPicked.get(pick.playerId) ?? new Set()
      expect(weeks.has(pick.week), `${pick.playerId} has two picks in week ${pick.week}`).toBe(
        false,
      )
      weeks.add(pick.week)
      weeksPicked.set(pick.playerId, weeks)
    }
  })

  it('records every pick as submitted before that week’s deadline', () => {
    // Evaluated past the end of the season so every week has its deadline.
    const evaluation = evaluateSeason(snapshot, { now: '2027-03-01T00:00:00.000Z' })
    for (const pick of snapshot.picks) {
      const deadline = evaluation.weeks.find((w) => w.week === pick.week)?.deadlineAt
      expect(deadline, `week ${pick.week} has no deadline`).toBeTruthy()
      expect(
        new Date(pick.submittedAt).getTime(),
        `${pick.playerId} week ${pick.week} submitted ${pick.submittedAt}, after the ${deadline} deadline`,
      ).toBeLessThan(new Date(deadline as string).getTime())
    }
  })
})
