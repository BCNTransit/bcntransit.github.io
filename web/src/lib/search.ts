/**
 * Lógica pura de la pestaña Buscar, la de la app: `StationSearchViewModel.kt`, `NearbyDepartures.kt`,
 * `SearchTopBar.kt` y `BicingSheetLogic.kt`.
 */
import { parseTransportType } from '../api/transport'
import type { ArrivalRoute, ArrivalTrip, BicingStation, NearbyStation, NearbyStationLine, StationSearchResult } from '../api/types'

/** Con una letra sería ruido. */
export const MIN_SEARCH_CHARS = 2
export const SEARCH_DEBOUNCE_MS = 300
export const MAX_STATION_RESULTS = 50

/** Texto listo para buscar, o null si es demasiado corto. */
export function searchableQuery(text: string): string | null {
  const query = text.trim()
  return query.length >= MIN_SEARCH_CHARS ? query : null
}

/** "350 m" / "1,2 km". */
export function formatDistance(distanceKm: number): string {
  if (distanceKm < 1) return `${Math.round(distanceKm * 1000)} m`
  return `${distanceKm.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
}

/** El código de parada solo sirve en bus (es el de la marquesina); en el resto es un id interno. */
export function visibleStopCode(result: StationSearchResult): string | null {
  return parseTransportType(result.type) === 'bus' && result.station_external_code ? result.station_external_code : null
}

// --- Cerca de ti -------------------------------------------------------------------------------

export interface NearbyDeparture {
  route: ArrivalRoute
  trip: ArrivalTrip
}

/**
 * La primera salida aún visible de cada línea y destino. Qué líneas y en qué orden lo decide el
 * backend; aquí solo se descarta lo ya pasado (la lista puede llevar un rato en pantalla).
 */
export function nearbyDepartures(station: NearbyStation, nowSeconds: number): NearbyDeparture[] {
  return (station.next_departures ?? []).flatMap((route) => {
    const trip = route.next_trips.find((t) => t.arrival_time >= nowSeconds - 30)
    return trip ? [{ route, trip }] : []
  })
}

/** Líneas de la estación que no salen ya entre las salidas, en el orden de la estación. */
export function otherNearbyLines(station: NearbyStation, departures: readonly NearbyDeparture[]): NearbyStationLine[] {
  const same = (a?: string | null, b?: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase()
  return (station.lines ?? []).filter(
    (line) => !departures.some((d) => same(d.route.line_id, line.id) || same(d.route.line_name, line.name)),
  )
}

// --- Bicing ------------------------------------------------------------------------------------

/** Con estas bicis (o plazas) o menos se avisa de que quedan pocas. */
export const BICING_FEW_THRESHOLD = 2

export type BicingNotice = 'out-of-service' | 'no-bikes' | 'no-docks' | 'few-bikes' | 'few-docks'

/** El aviso más grave que aplica, o null si la estación está bien. */
export function bicingNotice(station: BicingStation): BicingNotice | null {
  const bikes = Math.max(0, (station.mechanical_bikes ?? 0) + (station.electrical_bikes ?? 0))
  const docks = Math.max(0, station.slots ?? 0)
  if (station.status !== undefined && station.status !== 1) return 'out-of-service'
  if (bikes === 0) return 'no-bikes'
  if (docks === 0) return 'no-docks'
  if (bikes <= BICING_FEW_THRESHOLD) return 'few-bikes'
  if (docks <= BICING_FEW_THRESHOLD) return 'few-docks'
  return null
}
