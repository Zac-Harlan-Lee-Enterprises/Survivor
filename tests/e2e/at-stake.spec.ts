import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { COMMISSIONER, PLAYER, resetDemo, setDemoClock, signInAs } from './helpers'
import { FINALS, season } from '../unit/seasonFacts'

/**
 * Week 14, Sunday morning and afternoon: three survivors, picks locked, and the
 * games they picked either about to start or under way. Weeks 1–13 are replayed
 * from the pinned finals; week 14 is whatever each test serves from the stubbed
 * ESPN feed (CI has no network, and the live scores of the day cannot be asserted).
 *
 * The picks are the league's real seeded week 14 picks; what is asserted about
 * them is what the rules engine says each result would mean.
 */

type Live = Record<string, { status: 'scheduled' | 'in_progress'; away?: number; home?: number }>

const event = (
  g: (typeof season.games)[number],
  state: Live[string] | undefined,
  final?: [number, number],
) => {
  const [away, home] = final ?? [state?.away ?? 0, state?.home ?? 0]
  const name = final
    ? 'STATUS_FINAL'
    : state?.status === 'in_progress'
      ? 'STATUS_IN_PROGRESS'
      : 'STATUS_SCHEDULED'
  const scored = !!final || state?.status === 'in_progress'
  return {
    date: g.kickoffAt,
    competitions: [
      {
        date: g.kickoffAt,
        status: {
          displayClock: '5:21',
          period: 3,
          type: { name, shortDetail: final ? 'Final' : '3rd 5:21' },
        },
        competitors: [
          {
            homeAway: 'home',
            ...(scored && { score: String(home) }),
            winner: !!final && home > away,
            team: { abbreviation: g.homeTeamId },
          },
          {
            homeAway: 'away',
            ...(scored && { score: String(away) }),
            winner: !!final && away > home,
            team: { abbreviation: g.awayTeamId },
          },
        ],
      },
    ],
  }
}

async function openWeek14(page: Page, nowUtc: string, live: Live = {}) {
  await resetDemo(page)
  await signInAs(page, COMMISSIONER)
  await setDemoClock(page, nowUtc.slice(0, 16))
  await page.route('**/site.api.espn.com/**', (route) => {
    const week = Number(new URL(route.request().url()).searchParams.get('week'))
    const events = season.games
      .filter((g) => g.week === week && week <= 14)
      .map((g) => event(g, live[g.id], week <= 13 ? (FINALS[g.id] ?? [0, 0]) : undefined))
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ season: { year: 2026, type: 2 }, week: { number: week }, events }),
    })
  })
  await page.goto('./#/')
  await expect(page.getByRole('heading', { level: 1, name: /week 14/i })).toBeVisible({
    timeout: 20_000,
  })
}

const BEARS = '2026-w14-CHI-at-MIA'
const LIONS = '2026-w14-TEN-at-DET'
const panel = (page: Page) => page.getByTestId('at-stake')

test.describe('what is at stake', () => {
  test('before kickoff: both games, who rides them, and every way the week could end', async ({
    page,
  }) => {
    await openWeek14(page, '2026-12-13T16:00:00.000Z')
    const stake = panel(page)
    await expect(stake.getByRole('heading', { name: /what’s at stake/i })).toBeVisible()
    const games = stake.getByTestId('at-stake-game')
    await expect(games).toHaveCount(2)
    await expect(games.filter({ hasText: /Not started/ })).toHaveCount(2)
    await expect(games.filter({ hasText: /Cindy Mendoza, Tracy Nelson riding/ })).toHaveCount(1)
    await expect(games.filter({ hasText: /Dominic Green riding/ })).toHaveCount(1)
    // Two open games: four ways to end, none of which needs a score.
    await expect(stake.getByTestId('scenarios').getByRole('listitem')).toHaveCount(4)
    await expect(stake.getByTestId('if-scores-hold')).toHaveCount(0)
    // The commissioner's note is still there, untouched, below it.
    await expect(
      page.getByRole('heading', { name: /word from the (late )?commissioner/i }),
    ).toBeVisible()
  })

  test('marks the two games the survivors picked on the slate, and no others', async ({ page }) => {
    await openWeek14(page, '2026-12-13T16:00:00.000Z')
    const slate = page.locator('section[aria-labelledby="slate-title"]')
    const marked = slate.locator('[data-riders]')
    await expect(marked).toHaveCount(2)
    await expect(marked.filter({ hasText: /Bears/ }).getByLabel('Survivor picks')).toContainText(
      /Cindy Mendoza, Tracy Nelson riding CHI/,
    )
    await expect(marked.filter({ hasText: /Lions/ })).toContainText(/Dominic Green riding DET/)
    await expect(slate.getByRole('listitem').filter({ hasText: /\sat\s/ })).toHaveCount(
      season.games.filter((g) => g.week === 14).length,
    )
  })

  test('picks sealed before the deadline are neither listed nor marked', async ({ page }) => {
    // Wednesday: the week 14 deadline (Thursday night's kickoff) has not passed.
    await openWeek14(page, '2026-12-09T16:00:00.000Z')
    // As a player, who sees only their own pick until the deadline.
    await signInAs(page, PLAYER)
    await page.goto('./#/')
    await expect(page.getByRole('heading', { level: 1, name: /week 14/i })).toBeVisible()
    await expect(panel(page)).toHaveCount(0)
    await expect(page.locator('section[aria-labelledby="slate-title"] [data-riders]')).toHaveCount(
      0,
    )
  })

  test('in progress: shows the score and what it means if it holds', async ({ page }) => {
    await openWeek14(page, '2026-12-13T19:00:00.000Z', {
      [BEARS]: { status: 'in_progress', away: 10, home: 17 },
      [LIONS]: { status: 'in_progress', away: 3, home: 20 },
    })
    const stake = panel(page)
    const bears = stake.getByTestId('at-stake-game').filter({ hasText: /Bears/ })
    await expect(bears).toContainText(/In progress\. CHI 10, MIA 17/)
    await expect(bears).toContainText(/If the score holds:.*loses a life/)
    const lions = stake.getByTestId('at-stake-game').filter({ hasText: /Lions/ })
    await expect(lions).toContainText(/If the score holds:.*safe/)
    await expect(stake.getByTestId('if-scores-hold')).toContainText(/remain/)
    // The scenario list gives way to the one that is actually happening.
    await expect(stake.getByTestId('scenarios')).toHaveCount(0)
  })

  test('has no WCAG A/AA violations', async ({ page }) => {
    await openWeek14(page, '2026-12-13T19:00:00.000Z', {
      [BEARS]: { status: 'in_progress', away: 10, home: 17 },
    })
    await expect(panel(page)).toBeVisible()
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    const summary = results.violations.map(
      (v) =>
        `${v.id}: ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(' | ')}`,
    )
    expect(summary, summary.join('\n')).toEqual([])
  })

  test('the page does not scroll sideways', async ({ page }) => {
    await openWeek14(page, '2026-12-13T19:00:00.000Z')
    const wide = await page.evaluate(
      `document.documentElement.scrollWidth > document.documentElement.clientWidth`,
    )
    expect(wide, 'the league home overflows the viewport').toBe(false)
  })
})

test.describe('the graveyard on the league home', () => {
  test('is compact: a few full funerals, the rest small stones, a count, and a way to the full yard', async ({
    page,
  }) => {
    await openWeek14(page, '2026-12-13T16:00:00.000Z')
    const graves = page.locator('section[aria-labelledby="grave-title"]')
    await expect(graves.getByRole('heading', { name: /survivor graveyard/i })).toContainText(
      /\(\d+\)/,
    )
    const total = (await graves.getByRole('img', { name: /^Headstone of/ }).count()) as number
    expect(total).toBeGreaterThan(10)
    // Nobody died this week, so the latest row stands in for Death; everyone else is small.
    await expect(graves.locator('[data-funeral]')).toHaveCount(3)
    await expect(graves.locator('[data-grave-marker]')).toHaveCount(total - 3)
    const link = graves.getByRole('link', { name: /pay respects/i })
    await expect(link).toHaveAttribute('href', /#\/leaderboard#graveyard$/)
    // The whole league home is no longer thousands of pixels of graves.
    const height = await page.evaluate(`document.documentElement.scrollHeight`)
    expect(height as number).toBeLessThan(page.viewportSize()!.width > 700 ? 4200 : 7600)
  })

  test('the leaderboard keeps its full headstone list', async ({ page }) => {
    await openWeek14(page, '2026-12-13T16:00:00.000Z')
    await page.goto('./#/leaderboard')
    const yard = page.locator('#graveyard')
    await expect(yard.getByRole('img', { name: /^Headstone of/ }).first()).toBeVisible()
    await expect(yard.locator('[data-grave-marker]')).toHaveCount(0)
  })
})

test.describe('teams left on the leaderboard', () => {
  test('each survivor shows how many teams they have left, and the list on request', async ({
    page,
  }) => {
    await openWeek14(page, '2026-12-13T16:00:00.000Z')
    await page.goto('./#/leaderboard')
    const survivors = page.locator('section[aria-labelledby="lb-alive"]')
    const rows = survivors.getByTestId('teams-left')
    await expect(rows).toHaveCount(3)
    const first = rows.first()
    const count = Number((await first.locator('summary').innerText()).match(/\d+/)![0])
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThan(32)
    await first.locator('summary').click()
    await expect(first.getByRole('listitem')).toHaveCount(count)
    // Eliminated players have no teams to count.
    await expect(page.locator('#graveyard').getByTestId('teams-left')).toHaveCount(0)
  })
})
