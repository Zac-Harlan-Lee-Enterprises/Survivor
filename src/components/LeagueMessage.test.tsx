// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { LeagueMessage } from '@/features/league-home/LeagueMessage'

afterEach(cleanup)

describe('the week 14 review from the late commissioner', () => {
  it.each([1, 15])('reads in the week %i display scope, Death in the room', (week) => {
    render(<LeagueMessage week={week} />)
    expect(screen.getByRole('heading', { name: /word from the late commissioner/i })).toBeVisible()
    expect(screen.getByText(/^Nobody died\./)).toBeVisible()
    expect(screen.getByText(/Death calls that loitering/)).toBeVisible()
  })

  it('sets the week 15 lock apart from the banter', () => {
    render(<LeagueMessage week={15} />)
    const callout = screen.getByText(
      /^Week 15 picks lock Thursday, December 17, at 7:10 PM Central/,
    )
    expect(callout).toBeVisible()
    expect(callout.textContent).toMatch(/costs a life/)
  })

  it('is not shown outside its weeks', () => {
    const { container, rerender } = render(<LeagueMessage week={0} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<LeagueMessage week={16} />)
    expect(container).toBeEmptyDOMElement()
  })
})
