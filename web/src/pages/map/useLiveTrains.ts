import { useMemo } from 'react'
import { useLineTrains } from '../../api/queries'
import { config } from '../../config'
import { useNow } from '../../hooks/useNow'
import type { MapLine } from '../../lib/map'
import { estimateTrains, type EstimatedTrain } from '../../lib/trains'

/**
 * Cada cuánto se recolocan los trenes con los datos que ya hay (sin pedir nada): entre dos refrescos
 * avanzan un poco en vez de saltar cada 30 s.
 */
const REPOSITION_MS = 10_000
/** Con datos más viejos que esto (refrescos fallidos) los trenes ya no se enseñan: estarían en otro sitio. */
const STALE_AFTER_MS = 2 * 60_000

const NO_TRAINS: EstimatedTrain[] = []

/** Trenes estimados de una línea del mapa (null: ninguna) y el estado de su consulta. */
export function useLiveTrains(line: MapLine | null) {
  const enabled = config.liveTrains && line !== null
  const query = useLineTrains(enabled ? line.network : null, enabled ? line.id : null)
  const nowMs = useNow(REPOSITION_MS)
  const { data, dataUpdatedAt } = query
  const stale = !!data && nowMs - dataUpdatedAt > STALE_AFTER_MS
  const trains = useMemo(() => {
    if (!line || !data || stale) return NO_TRAINS
    return estimateTrains({
      network: line.network,
      stations: data.stations,
      routesByStation: data.routesByStation,
      path: line.path,
      nowSeconds: nowMs / 1000,
    })
  }, [line, data, stale, nowMs])
  return { enabled, query, trains, stale, nowMs }
}
