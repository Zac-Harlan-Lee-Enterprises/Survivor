import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { COMMISSIONER, PLAYER, resetDemo, setDemoClock, signInAs } from './helpers'
import { FINALS, eliminatedWeekOf, gamesById, nameOf, picksIn, season } from '../unit/seasonFacts'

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

/**
 * The seeded week 14 picks, grouped by the game they ride. Names and teams are
 * read from the seed, never written here.
 */
const rides = [...new Set(picksIn(14).map((p) => p.gameId))].map((gameId) => {
  const picks = picksIn(14).filter((p) => p.gameId === gameId)
  return {
    gameId,
    game: gamesById.get(gameId)!,
    teamId: picks[0]!.teamId,
    names: picks.map((p) => nameOf(p.playerId)),
  }
})
const [FIRST, SECOND] = [rides[0]!, rides[1]!]
const panel = (page: Page) => page.getByTestId('at-stake')
/** The block or tile for one ride: found by a name of someone on it. */
const byRider = (r: (typeof rides)[number]) => new RegExp(r.names[0]!)
const trailing = (r: (typeof rides)[number]): Live[string] => ({
  status: 'in_progress',
  ...(r.game.homeTeamId === r.teamId ? { home: 10, away: 17 } : { away: 10, home: 17 }),
})
const leading = (r: (typeof rides)[number]): Live[string] => ({
  status: 'in_progress',
  ...(r.game.homeTeamId === r.teamId ? { home: 20, away: 3 } : { away: 20, home: 3 }),
})

test.describe('what is at stake', () => {
  test('before kickoff: each picked game, who rides it, and every way the week could end', async ({
    page,
  }) => {
    await openWeek14(page, '2026-12-13T16:00:00.000Z')
    const stake = panel(page)
    await expect(stake.getByRole('heading', { name: /what’s at stake/i })).toBeVisible()
    const games = stake.getByTestId('at-stake-game')
    await expect(games).toHaveCount(rides.length)
    await expect(games.filter({ hasText: /Not started/ })).toHaveCount(rides.length)
    for (const r of rides) {
      const block = games.filter({ hasText: byRider(r) })
      await expect(block).toHaveCount(1)
      for (const name of r.names) await expect(block).toContainText(name)
      await expect(block).toContainText(/riding/)
    }
    // Every home/away combination of the open games, none of which needs a score.
    await expect(stake.getByTestId('scenarios').getByRole('listitem')).toHaveCount(
      2 ** rides.length,
    )
    await expect(stake.getByTestId('if-scores-hold')).toHaveCount(0)
    // The commissioner's note is still there, untouched, below it.
    await expect(
      page.getByRole('heading', { name: /word from the (late )?commissioner/i }),
    ).toBeVisible()
  })

  test('marks the games the survivors picked on the slate, and no others', async ({ page }) => {
    await openWeek14(page, '2026-12-13T16:00:00.000Z')
    const slate = page.locator('section[aria-labelledby="slate-title"]')
    const marked = slate.locator('[data-riders]')
    await expect(marked).toHaveCount(rides.length)
    for (const r of rides) {
      const tile = marked.filter({ hasText: byRider(r) })
      await expect(tile).toHaveCount(1)
      for (const name of r.names) await expect(tile).toContainText(name)
      await expect(tile.getByLabel('Survivor picks')).toContainText(`riding ${r.teamId}`)
    }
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
    // One ride trails and the other leads, so one reads as a loss and one as safe.
    await openWeek14(page, '2026-12-13T19:00:00.000Z', {
      [FIRST.gameId]: trailing(FIRST),
      [SECOND.gameId]: leading(SECOND),
    })
    const stake = panel(page)
    const first = stake.getByTestId('at-stake-game').filter({ hasText: byRider(FIRST) })
    await expect(first).toContainText(
      new RegExp(
        `In progress\\. ${FIRST.game.awayTeamId} ${FIRST.game.awayTeamId === FIRST.teamId ? 10 : 17}, ${FIRST.game.homeTeamId} ${FIRST.game.homeTeamId === FIRST.teamId ? 10 : 17}`,
      ),
    )
    await expect(first).toContainText(/If the score holds:.*(loses a life|eliminated)/)
    const second = stake.getByTestId('at-stake-game').filter({ hasText: byRider(SECOND) })
    await expect(second).toContainText(/If the score holds:.*safe/)
    await expect(stake.getByTestId('if-scores-hold')).toContainText(/remain|wins the league/)
    // The scenario list gives way to the one that is actually happening.
    await expect(stake.getByTestId('scenarios')).toHaveCount(0)
  })

  test('has no WCAG A/AA violations', async ({ page }) => {
    await openWeek14(page, '2026-12-13T19:00:00.000Z', {
      [FIRST.gameId]: trailing(FIRST),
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
    // Nobody died this week, so the dead of the latest week anyone did (week 12) stand
    // in for Death, and only they; everyone else is small.
    const latest = season.profiles.filter((p) => eliminatedWeekOf(p.playerId, 13) === 12).length
    expect(latest).toBeGreaterThan(0)
    await expect(graves.locator('[data-funeral]')).toHaveCount(latest)
    await expect(graves.locator('[data-grave-marker]')).toHaveCount(total - latest)
    // Every small grave is a person: their picture and their full name, never clipped.
    const markers = graves.locator('[data-grave-marker]')
    await expect(markers.getByRole('img', { name: /^Headshot of / })).toHaveCount(total - latest)
    for (const marker of await markers.all()) {
      const name = ((await marker.getAttribute('aria-label')) ?? '').replace(/, eliminated.*$/, '')
      expect(name).toContain(' ')
      await expect(marker.locator('[data-grave-name]')).toHaveText(name)
    }
    // A string, like the other in-page checks here, so the spec needs no DOM types.
    const clipped = await page.evaluate(
      `[...document.querySelectorAll('[data-grave-marker] [data-grave-name]')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).length`,
    )
    expect(clipped, 'a name on a small grave is clipped').toBe(0)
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
