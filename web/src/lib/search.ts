/**
 * Lógica pura del buscador del mapa y de Bicing, la de la app: `StationSearchViewModel.kt`,
 * `SearchTopBar.kt` y `BicingSheetLogic.kt`.
 */
import { parseTransportType } from '../api/transport'
import type { BicingStation, StationSearchResult } from '../api/types'

/** Con una letra sería ruido. */
export const MIN_SEARCH_CHARS = 2
export const SEARCH_DEBOUNCE_MS = 300
/** Resultados que caben en el desplegable sin que haga falta más. */
export const MAX_STATION_RESULTS = 25
export const MAX_LINE_RESULTS = 6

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
