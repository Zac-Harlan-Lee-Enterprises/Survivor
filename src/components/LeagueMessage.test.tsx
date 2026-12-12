// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { LeagueMessage } from '@/features/league-home/LeagueMessage'

afterEach(cleanup)

describe('the week 14 picks note from the late commissioner', () => {
  it.each([1, 14])('reads in the week %i display scope, Death in the room', (week) => {
    render(<LeagueMessage week={week} />)
    expect(screen.getByRole('heading', { name: /word from the late commissioner/i })).toBeVisible()
    expect(screen.getByText(/^All three picks are in/)).toBeVisible()
    expect(screen.getByText(/Death says it is the most efficient day/)).toBeVisible()
  })

  it('sets the kickoff and the week 15 lock apart from the banter', () => {
    render(<LeagueMessage week={14} />)
    const callout = screen.getByText(
      /Chicago at Miami and Tennessee at Detroit both kick off Sunday, December 13, at noon Central/,
    )
    expect(callout.textContent).toMatch(/Week 15 picks lock Thursday, December 17, at 7:10 PM/)
    expect(callout).toBeVisible()
    expect(callout.textContent).toMatch(/costs a life/)
  })

  it('is not shown outside its weeks', () => {
    const { container, rerender } = render(<LeagueMessage week={0} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<LeagueMessage week={15} />)
    expect(container).toBeEmptyDOMElement()
  })
})
