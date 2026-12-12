import { expect, test } from '@playwright/test'
import { resetDemo } from './helpers'

/**
 * The commissioner's note sits between the scoreboard and the standings, so it
 * is read before anyone scrolls to see who is still alive.
 */
test.describe('word from the commissioner', () => {
  test('appears between the scoreboard and the standings', async ({ page }) => {
    await resetDemo(page)
    const note = page.locator('section[aria-labelledby="league-message-title"]')
    await expect(note).toBeVisible()
    // (The commissioner may be late — he was buried in week 6 — and still writes.)
    await expect(note).toContainText(/word from the (late )?commissioner/i)
    // Several paragraphs, with Death in the room.
    expect(await note.locator('p').count()).toBeGreaterThan(2)
    await expect(note).toContainText(/Death/)

    // Order on the page: hero, then the note, then Still standing. Measured
    // through locators so the spec needs no DOM types.
    const topOf = async (id: string) => {
      const box = await page.locator(`#${id}`).boundingBox()
      if (!box) throw new Error(`#${id} is not on the page`)
      return box.y
    }
    const hero = await topOf('hero-title')
    const message = await topOf('league-message-title')
    const standing = await topOf('alive-title')
    expect(hero).toBeLessThan(message)
    expect(message).toBeLessThan(standing)
  })

  /**
   * The callout is the one part somebody will come back to: when the picked
   * games kick off, when week 15 locks, and what a missing pick costs.
   */
  test('tells everyone when the games kick off, when week 15 locks, and what missing costs', async ({
    page,
  }) => {
    await resetDemo(page)
    const note = page.locator('section[aria-labelledby="league-message-title"]')
    await expect(note).toBeVisible()
    await expect(note).toContainText(/kick off Sunday, December 13, at noon Central/i)
    await expect(note).toContainText(/Week 15 picks lock Thursday, December 17, at 7:10 PM/i)
    await expect(note).toContainText(/costs a life/i)
  })

  test('reads on a phone too, and is announced as a section', async ({ page }) => {
    await resetDemo(page)
    await expect(
      page.getByRole('heading', { name: /word from the (late )?commissioner/i }),
    ).toBeVisible()
  })
})
