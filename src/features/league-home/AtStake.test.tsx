// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ReactNode } from 'react'
import { LeagueContext, ServicesContext, type LeagueContextValue } from '@/app/hooks'
import type { Services } from '@/data'
import { projectWeek, type PlayerProfile } from '@/domain'
import { kickoffFor, scenario } from '@/domain/testing/scenario'
import { AtStake } from './AtStake'

const W = 5
const K = kickoffFor(W)
const LOCKED = new Date(new Date(K).getTime() - 2 * 60_000)
const PLAYING = new Date(new Date(K).getTime() + 3_600_000)

const services = {
  images: {
    defaultAvatarUrl: () => '/d.svg',
    variantUrl: () => '/d.svg',
  },
} as unknown as Services
const league = {
  imageOf: () => null,
  evaluation: { championIds: [] },
} as unknown as LeagueContextValue
const profileOf = (id: string): PlayerProfile => ({
  playerId: id,
  displayName: id[0]!.toUpperCase() + id.slice(1),
  imageId: null,
})

const wrap = (ui: ReactNode) =>
  render(
    <ServicesContext.Provider value={services}>
      <LeagueContext.Provider value={league}>{ui}</LeagueContext.Provider>
    </ServicesContext.Provider>,
  )

const base = () => scenario().weeks(W, W + 1)

describe('AtStake', () => {
  it('before kickoff: each game, who rides it, what each result means, and every way the week ends', () => {
    const snap = base()
      .player('ann', { livesOverride: 1 })
      .players('bob', 'cat')
      .game(W, 'GB', 'CHI')
      .game(W, 'DEN', 'KC', { kickoff: kickoffFor(W, 4) })
      .pick('ann', W, 'GB')
      .pick('bob', W, 'GB')
      .pick('cat', W, 'KC')
      .build()
    wrap(<AtStake projection={projectWeek(snap, { now: LOCKED })} profileOf={profileOf} tz="UTC" />)
    expect(screen.getByRole('heading', { name: /what’s at stake/i })).toBeInTheDocument()
    const games = screen.getAllByTestId('at-stake-game')
    expect(games).toHaveLength(2)
    const gb = within(games[0]!)
    expect(gb.getByText(/not started/i)).toBeInTheDocument()
    expect(gb.getByText(/Ann, Bob riding/)).toBeInTheDocument()
    expect(gb.getByText(/If Packers lose:/i).parentElement).toHaveTextContent(
      /Ann eliminated.*Bob loses a life \(2 left\)/,
    )
    expect(gb.getByText(/If Packers win:/i).parentElement).toHaveTextContent(/Ann, Bob safe/)
    // Four ways to end two games; no "holding" box before any score exists.
    expect(screen.queryByTestId('if-scores-hold')).toBeNull()
    expect(within(screen.getByTestId('scenarios')).getAllByRole('listitem')).toHaveLength(4)
  })

  it('in progress: says what the score means if it holds', () => {
    const snap = base()
      .player('ann', { livesOverride: 1 })
      .players('bob')
      .game(W, 'GB', 'CHI', { status: 'in_progress', score: [3, 17] })
      .pick('ann', W, 'GB')
      .pick('bob', W, 'CHI')
      .build()
    wrap(
      <AtStake
        projection={projectWeek(snap, { now: PLAYING })}
        profileOf={profileOf}
        tz="UTC"
        liveDetail={{ [snap.games[0]!.id]: '3rd 5:21' }}
      />,
    )
    expect(screen.getByText(/In progress\. .* 3rd 5:21/)).toBeInTheDocument()
    const hold = screen.getByTestId('if-scores-hold')
    expect(hold).toHaveTextContent(/Bob wins the league/)
    expect(hold).toHaveTextContent(/Ann eliminated/)
    expect(screen.queryByTestId('scenarios')).toBeNull()
  })

  it('collapses many riders on one game into a count, not a row each', () => {
    let b = base().players('a1', 'a2', 'a3', 'a4', 'a5', 'a6').game(W, 'GB', 'CHI')
    for (const id of ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']) b = b.pick(id, W, 'GB')
    wrap(
      <AtStake
        projection={projectWeek(b.build(), { now: LOCKED })}
        profileOf={profileOf}
        tz="UTC"
      />,
    )
    expect(screen.getAllByTestId('at-stake-game')).toHaveLength(1)
    expect(screen.getAllByText('6 survivors').length).toBeGreaterThan(0)
  })

  it('names nobody whose pick is sealed, and says so', () => {
    const snap = base().players('ann', 'bob').game(W, 'GB', 'CHI').pick('ann', W, 'GB').build()
    snap.hiddenPicks = [{ playerId: 'bob', week: W }]
    wrap(<AtStake projection={projectWeek(snap, { now: LOCKED })} profileOf={profileOf} tz="UTC" />)
    expect(screen.getByText(/1 pick is not visible yet/)).toBeInTheDocument()
    expect(screen.queryByText(/Bob/)).toBeNull()
    expect(screen.queryByTestId('scenarios')).toBeNull()
  })

  it('says a missing pick has already cost a life', () => {
    const snap = base().players('ann', 'bob').game(W, 'GB', 'CHI').pick('ann', W, 'GB').build()
    wrap(<AtStake projection={projectWeek(snap, { now: LOCKED })} profileOf={profileOf} tz="UTC" />)
    expect(screen.getByText(/Bob made no pick and has already lost a life/)).toBeInTheDocument()
  })

  it('renders nothing when no survivor has a pick pending', () => {
    const snap = base()
      .players('ann')
      .game(W, 'GB', 'CHI', { final: 'GB' })
      .pick('ann', W, 'GB')
      .build()
    const { container } = wrap(
      <AtStake projection={projectWeek(snap, { now: PLAYING })} profileOf={profileOf} tz="UTC" />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing before the deadline, while picks are sealed', () => {
    const snap = base().players('ann').game(W, 'GB', 'CHI').pick('ann', W, 'GB').build()
    const early = new Date(new Date(K).getTime() - 24 * 3_600_000)
    const { container } = wrap(
      <AtStake projection={projectWeek(snap, { now: early })} profileOf={profileOf} tz="UTC" />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('words a cancelled game from the league setting', () => {
    const build = (policy: 'void' | 'miss') =>
      base()
        .withSettings({ cancelledGamePolicy: policy })
        .players('ann', 'bob')
        .game(W, 'GB', 'CHI', { status: 'cancelled' })
        .game(W, 'DEN', 'KC')
        .pick('ann', W, 'GB')
        .pick('bob', W, 'DEN')
        .build()
    const { unmount } = wrap(
      <AtStake
        projection={projectWeek(build('void'), { now: LOCKED })}
        profileOf={profileOf}
        tz="UTC"
      />,
    )
    expect(screen.getByText(/Picks on this game are void/)).toBeInTheDocument()
    unmount()
    wrap(
      <AtStake
        projection={projectWeek(build('miss'), { now: LOCKED })}
        profileOf={profileOf}
        tz="UTC"
      />,
    )
    expect(screen.getByText(/Picks on this game count as missing/)).toBeInTheDocument()
  })

  it('says a missing pick costs no life when the league does not count it', () => {
    const snap = base()
      .withSettings({ missingPickCountsAsMiss: false })
      .players('ann', 'bob')
      .game(W, 'GB', 'CHI')
      .pick('ann', W, 'GB')
      .build()
    wrap(<AtStake projection={projectWeek(snap, { now: LOCKED })} profileOf={profileOf} tz="UTC" />)
    expect(
      screen.getByText(/Bob made no pick, which costs no life in this league/),
    ).toBeInTheDocument()
  })
})
