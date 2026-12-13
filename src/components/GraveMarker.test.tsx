// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { LeagueContext, ServicesContext, type LeagueContextValue } from '@/app/hooks'
import type { Services } from '@/data'
import type { PlayerImage, PlayerStanding } from '@/domain'
import { GraveMarker } from './GraveMarker'

const standing = {
  playerId: 'avery-example',
  status: 'eliminated',
  eliminatedWeek: 3,
  history: [],
} as unknown as PlayerStanding

const image: PlayerImage = {
  id: 'img-avery',
  playerId: 'avery-example',
  contentType: 'image/webp',
  sizeBytes: 100,
  variants: { thumb: 'headshots/avery.webp', medium: 'headshots/avery-medium.webp' },
  createdAt: '2026-08-01T00:00:00.000Z',
}

const DEFAULT = '/Survivor/headshots/default.svg'

/** The marker reads pictures the way every headshot does: the league's images, through the image service. */
function renderMarker(images: PlayerImage[] = [image], name = 'Avery Example') {
  const services = {
    images: {
      defaultAvatarUrl: () => DEFAULT,
      variantUrl: (img: PlayerImage | null | undefined, variant: 'thumb' | 'medium') =>
        img ? `/Survivor/${img.variants[variant]}` : DEFAULT,
    },
  } as unknown as Services
  const league = {
    imageOf: (id: string) => images.find((i) => i.playerId === id) ?? null,
    evaluation: { championIds: [] },
  } as unknown as LeagueContextValue
  return render(
    <ServicesContext.Provider value={services}>
      <LeagueContext.Provider value={league}>
        <MemoryRouter>
          <GraveMarker standing={standing} name={name} />
        </MemoryRouter>
      </LeagueContext.Provider>
    </ServicesContext.Provider>,
  )
}

describe('GraveMarker', () => {
  it('links to the player, named for them and the week they went', () => {
    renderMarker()
    const link = screen.getByRole('link', { name: 'Avery Example, eliminated in week 3' })
    expect(link).toHaveAttribute('href', '/players/avery-example')
    expect(
      screen.getByRole('img', { name: /^Headstone of Avery Example, eliminated in week 3/ }),
    ).toBeInTheDocument()
  })

  it('shows the full name, not just the first', () => {
    renderMarker()
    expect(screen.getByText('Avery Example')).toBeInTheDocument()
    expect(screen.queryByText('Avery')).toBeNull()
  })

  it('shows the player’s picture, named for them', () => {
    renderMarker()
    const face = screen.getByRole('img', { name: 'Headshot of Avery Example' })
    expect(face).toHaveAttribute('src', '/Survivor/headshots/avery.webp')
  })

  it('falls back to the default avatar when the player has no picture', () => {
    renderMarker([])
    expect(screen.getByRole('img', { name: 'Headshot of Avery Example' })).toHaveAttribute(
      'src',
      DEFAULT,
    )
  })

  it('falls back to the default avatar when the picture will not load', () => {
    renderMarker()
    const face = screen.getByRole('img', { name: 'Headshot of Avery Example' })
    fireEvent.error(face)
    expect(face).toHaveAttribute('src', DEFAULT)
  })

  it('never clips a long name: it wraps instead of truncating', () => {
    renderMarker([image], 'Avery Exceptionally-Long-Surname Example')
    const label = screen.getByText('Avery Exceptionally-Long-Surname Example')
    expect(label.className).not.toMatch(/\btruncate\b|line-clamp/)
    expect(label.className).toMatch(/overflow-wrap:anywhere/)
  })
})
