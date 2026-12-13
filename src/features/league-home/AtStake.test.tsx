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

  describe('the sentence for each way the last week is settled', () => {
    const k18 = kickoffFor(18)
    const LOCKED18 = new Date(new Date(k18).getTime() - 2 * 60_000)
    const PLAYING18 = new Date(new Date(k18).getTime() + 3_600_000)
    const last = () =>
      scenario().weeks(18, 18).withSettings({ simultaneousEliminationPolicy: 'play-it-out' })
    const live = (a: [number, number], b: [number, number], lives?: number) => {
      let sc = last().player('ann')
      sc = lives ? sc.player('bob', { livesOverride: lives }) : sc.player('bob')
      return sc
        .game(18, 'GB', 'CHI', { status: 'in_progress', score: a })
        .game(18, 'DEN', 'KC', { status: 'in_progress', score: b })
        .pick('ann', 18, 'GB')
        .pick('bob', 18, 'DEN')
    }
    const holdText = (snap: ReturnType<ReturnType<typeof live>['build']>) => {
      wrap(
        <AtStake
          projection={projectWeek(snap, { now: PLAYING18 })}
          profileOf={profileOf}
          tz="UTC"
        />,
      )
      return screen.getByTestId('if-scores-hold').textContent ?? ''
    }

    it('lives', () => {
      expect(holdText(live([30, 3], [10, 9], 2).build())).toContain('Most lives left decides it.')
    })
    it('season margin', () => {
      expect(holdText(live([30, 3], [10, 9]).build())).toContain(
        'Level on lives; the season point margin decides it.',
      )
    })
    it('final-week margin', () => {
      const snap = scenario()
        .weeks(17, 18)
        .withSettings({ simultaneousEliminationPolicy: 'play-it-out' })
        .players('ann', 'bob')
        .game(17, 'GB', 'CHI', { final: 'GB', score: [20, 10] })
        .game(17, 'DEN', 'KC', { final: 'DEN', score: [16, 10] })
        .game(18, 'DAL', 'PHI', { status: 'in_progress', score: [13, 10] })
        .game(18, 'NE', 'NYJ', { status: 'in_progress', score: [17, 10] })
        .pick('ann', 17, 'GB')
        .pick('bob', 17, 'DEN')
        .pick('ann', 18, 'DAL')
        .pick('bob', 18, 'NE')
        .build()
      expect(holdText(snap as never)).toContain(
        'Level on lives and season margin; the week’s point margin decides it.',
      )
    })
    it('dead heat', () => {
      expect(holdText(live([10, 3], [17, 10]).build())).toContain(
        'Level on lives and both margins; the commissioner decides.',
      )
    })
    it('a recorded commissioner decision', () => {
      expect(holdText(live([10, 3], [17, 10]).decide(['bob']).build())).toContain(
        'The commissioner has recorded the result.',
      )
    })
    it('margin pending, before the scores exist', () => {
      const snap = last()
        .players('ann', 'bob')
        .game(18, 'GB', 'CHI')
        .game(18, 'DEN', 'KC')
        .pick('ann', 18, 'GB')
        .pick('bob', 18, 'DEN')
        .build()
      wrap(
        <AtStake
          projection={projectWeek(snap, { now: LOCKED18 })}
          profileOf={profileOf}
          tz="UTC"
        />,
      )
      expect(screen.getByTestId('scenarios').textContent).toContain(
        'Level on lives; point margins would decide it, and some scores are not in yet.',
      )
    })
  })

  it('names no winner from a margin that is not there, and no sentence contradicts itself', () => {
    const snap = scenario()
      .weeks(17, 18)
      .withSettings({ simultaneousEliminationPolicy: 'play-it-out' })
      .players('ann', 'bob')
      .game(17, 'GB', 'CHI', { final: 'GB', score: [20, 10] })
      .game(17, 'DEN', 'KC', { final: 'DEN', score: [11, 10] })
      .game(18, 'DAL', 'PHI')
      .game(18, 'NE', 'NYJ')
      .pick('ann', 17, 'GB')
      .pick('bob', 17, 'DEN')
      .pick('ann', 18, 'DAL')
      .pick('bob', 18, 'NE')
      .build()
    const now = new Date(new Date(kickoffFor(18)).getTime() - 2 * 60_000)
    wrap(<AtStake projection={projectWeek(snap, { now })} profileOf={profileOf} tz="UTC" />)
    const text = screen.getByTestId('scenarios').textContent ?? ''
    expect(text).toContain('Ann, Bob are level on lives, and who wins is not known yet.')
    const pending = within(screen.getByTestId('scenarios'))
      .getAllByRole('listitem')
      .filter((li) => /scores are not in yet/.test(li.textContent ?? ''))
    expect(pending.length).toBeGreaterThan(0)
    for (const li of pending) expect(li.textContent).not.toMatch(/wins the league/)
  })

  it('says why the list of endings is missing', () => {
    const snap = base().players('ann', 'bob').game(W, 'GB', 'CHI').pick('ann', W, 'GB').build()
    snap.hiddenPicks = [{ playerId: 'bob', week: W }]
    wrap(<AtStake projection={projectWeek(snap, { now: LOCKED })} profileOf={profileOf} tz="UTC" />)
    expect(
      screen.getByText(/Some picks are not visible yet, so the ways the league could end/),
    ).toBeInTheDocument()
  })

  it('does not call a player with fewer lives level', () => {
    const snap = scenario()
      .weeks(17, 18)
      .withSettings({ simultaneousEliminationPolicy: 'play-it-out' })
      .player('ann')
      .player('bob', { livesOverride: 2 })
      .player('cat')
      .game(17, 'GB', 'CHI', { final: 'GB', score: [20, 10] })
      .game(17, 'DEN', 'KC', { final: 'DEN', score: [16, 10] })
      .game(17, 'MIA', 'NYJ', { final: 'MIA', score: [13, 10] })
      .game(18, 'DAL', 'PHI')
      .game(18, 'NE', 'NYJ')
      .game(18, 'SEA', 'SF')
      .pick('ann', 17, 'GB')
      .pick('bob', 17, 'DEN')
      .pick('cat', 17, 'MIA')
      .pick('ann', 18, 'DAL')
      .pick('bob', 18, 'NE')
      .pick('cat', 18, 'SEA')
      .build()
    const now = new Date(new Date(kickoffFor(18)).getTime() - 2 * 60_000)
    wrap(<AtStake projection={projectWeek(snap, { now })} profileOf={profileOf} tz="UTC" />)
    const text = screen.getByTestId('scenarios').textContent ?? ''
    expect(text).toContain('Ann, Cat are level on lives, and who wins is not known yet.')
    // Where Bob stays a life behind, he is not named as level.
    const first = within(screen.getByTestId('scenarios')).getAllByRole('listitem')[0]!
    expect(first.textContent).toContain('Ann, Cat are level')
    expect(first.textContent).not.toContain('Bob')
  })
})
