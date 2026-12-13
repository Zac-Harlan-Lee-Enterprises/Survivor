// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { PlayerStanding } from '@/domain'
import { GraveMarker } from './GraveMarker'

const standing = {
  playerId: 'avery-example',
  status: 'eliminated',
  eliminatedWeek: 3,
  history: [],
} as unknown as PlayerStanding

describe('GraveMarker', () => {
  it('is a small stone that links to the player, named for them and the week they went', () => {
    render(
      <MemoryRouter>
        <GraveMarker standing={standing} name="Avery Example" />
      </MemoryRouter>,
    )
    const link = screen.getByRole('link', { name: 'Avery Example, eliminated in week 3' })
    expect(link).toHaveAttribute('href', '/players/avery-example')
    expect(screen.getByText('Avery')).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: /^Headstone of Avery Example, eliminated in week 3/ }),
    ).toBeInTheDocument()
  })
})
