import { Link } from 'react-router'
import type { PlayerStanding } from '@/domain'
import { Headstone } from './Headstone'

/**
 * A small headstone with a first name under it: how the league home keeps a long
 * graveyard short. The full stones, with their epitaphs, are on the leaderboard.
 */
export function GraveMarker({ standing, name }: { standing: PlayerStanding; name: string }) {
  return (
    <Link
      to={`/players/${encodeURIComponent(standing.playerId)}`}
      aria-label={`${name}, eliminated in week ${standing.eliminatedWeek}`}
      className="group flex w-[4.5rem] flex-col items-center gap-1 rounded-lg p-1 text-center hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-sky-400"
      data-grave-marker
    >
      <Headstone name={name} playerId={standing.playerId} standing={standing} size="sm" />
      <span className="w-full truncate font-display text-xs font-bold uppercase text-ink-300 group-hover:text-ink-50">
        {name.split(' ')[0]}
      </span>
    </Link>
  )
}
