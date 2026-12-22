import { MAP_FILTER_COLORS, MAP_FILTER_INITIALS, type MapFilterType } from '../lib/map'

/** Círculo con la inicial de la red y su color (la app usa los logotipos oficiales). */
export function NetworkIcon({ type, size = 36 }: { type: MapFilterType; size?: number }) {
  return (
    <span
      className="network-icon"
      style={{ background: MAP_FILTER_COLORS[type], width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {MAP_FILTER_INITIALS[type]}
    </span>
  )
}
