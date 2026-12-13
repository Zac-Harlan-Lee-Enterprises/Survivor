// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { PlayerStanding } from '@/domain'
import { GraveMarker } from './GraveMarker'

const standing = {
  playerId: 'nate-adams',
  status: 'eliminated',
  eliminatedWeek: 3,
  history: [],
} as unknown as PlayerStanding

describe('GraveMarker', () => {
  it('is a small stone that links to the player, named for them and the week they went', () => {
    render(
      <MemoryRouter>
        <GraveMarker standing={standing} name="Nate Adams" />
      </MemoryRouter>,
    )
    const link = screen.getByRole('link', { name: 'Nate Adams, eliminated in week 3' })
    expect(link).toHaveAttribute('href', '/players/nate-adams')
    expect(screen.getByText('Nate')).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: /^Headstone of Nate Adams, eliminated in week 3/ }),
    ).toBeInTheDocument()
  })
})
