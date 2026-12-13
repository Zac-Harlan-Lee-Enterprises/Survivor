import { Link } from 'react-router'
import type { PlayerStanding } from '@/domain'
import { Headshot } from './Headshot'
import { Headstone } from './Headstone'

/**
 * A small grave: the player's face, greyed, with a little headstone at its foot
 * and their full name under it (the commissioner's decision, 2026-12-13: the
 * graves had been bare stones with a first name, and every grave is a person).
 * How the league home keeps a long graveyard short; the full stones, with their
 * epitaphs, are on the leaderboard.
 */
export function GraveMarker({ standing, name }: { standing: PlayerStanding; name: string }) {
  return (
    <Link
      to={`/players/${encodeURIComponent(standing.playerId)}`}
      aria-label={`${name}, eliminated in week ${standing.eliminatedWeek}`}
      className="group flex w-24 flex-col items-center gap-1.5 rounded-lg p-1 text-center hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-sky-400"
      data-grave-marker
    >
      <span className="relative inline-flex">
        <Headshot
          name={name}
          playerId={standing.playerId}
          size="md"
          status="eliminated"
          desaturate
        />
        <Headstone
          name={name}
          playerId={standing.playerId}
          standing={standing}
          size="xs"
          className="absolute -bottom-1 -right-3"
        />
      </span>
      <span
        className="w-full font-display text-xs font-bold uppercase leading-tight text-ink-300 [overflow-wrap:anywhere] group-hover:text-ink-50"
        data-grave-name
      >
        {name}
      </span>
    </Link>
  )
}
