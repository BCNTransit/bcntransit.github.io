import { STATION_TYPE_COLORS, STATION_TYPE_INITIALS, type StationType } from '../lib/stationTypes'

/** Círculo con la inicial de la red y su color (la app usa los logotipos oficiales). */
export function NetworkIcon({ type, size = 36 }: { type: StationType; size?: number }) {
  return (
    <span
      className="network-icon"
      style={{ background: STATION_TYPE_COLORS[type], width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {STATION_TYPE_INITIALS[type]}
    </span>
  )
}
