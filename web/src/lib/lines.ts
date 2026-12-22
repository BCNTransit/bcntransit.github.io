/**
 * Lógica pura de líneas y estaciones, la de la app: `BusLinesLogic.kt`, `LineDetailLogic.kt` y
 * `StationLineFilter.kt`.
 */
import type { Alert, Line, LineRoute, Station } from '../api/types'
import { parseTransportType, type LineNetwork } from '../api/transport'

// --- Texto -------------------------------------------------------------------------------------

/** Sin mayúsculas ni acentos: "placa" encuentra "Plaça". */
export function normalize(text: string | null | undefined): string {
  return (text ?? '').trim().normalize('NFD').replace(/\p{Mn}+/gu, '').toLowerCase()
}

/** Texto de la pastilla de una línea: en mayúsculas ("r2 nord" → "R2 NORD"). */
export function lineBadgeLabel(name: string): string {
  return name.trim().toUpperCase()
}

/**
 * Recorrido de una línea: "Origen → Destino" si son distintos; en las circulares (origen = destino o
 * vacíos), la descripción, y si no hay, el nombre.
 */
export function routeLabel(line: Pick<Line, 'name' | 'origin' | 'destination' | 'description'>): string {
  const origin = line.origin?.trim() ?? ''
  const destination = line.destination?.trim() ?? ''
  if (origin && destination && normalize(origin) !== normalize(destination)) return `${origin} → ${destination}`
  return line.description?.trim() || line.name.trim()
}

const NAME_PARTS = /^(\D*)(\d*)(.*)$/

/** Orden natural de nombres de línea: T1, T2… R2, R2 Nord, R11. */
export function compareLineNames(a: string, b: string): number {
  const [, pa = '', na = '', ra = ''] = NAME_PARTS.exec(a) ?? []
  const [, pb = '', nb = '', rb = ''] = NAME_PARTS.exec(b) ?? []
  return pa.localeCompare(pb) || (Number(na) || 0) - (Number(nb) || 0) || ra.localeCompare(rb)
}

// --- Líneas de bus -----------------------------------------------------------------------------

export const OTHER_BUS_GROUP = 'OTHER'

export interface LineGroup {
  id: string
  lines: Line[]
}

/**
 * Agrupa por `group_id` sin reordenar: el backend las manda ya ordenadas (group_order, sort_index),
 * así que los grupos salen en el orden de su primera línea. Sin grupo, a "OTHER".
 */
export function groupBusLines(lines: readonly Line[]): LineGroup[] {
  const groups = new Map<string, Line[]>()
  for (const line of lines) {
    const id = line.group_id?.trim() || OTHER_BUS_GROUP
    const group = groups.get(id)
    if (group) group.push(line)
    else groups.set(id, [line])
  }
  return [...groups].map(([id, groupLines]) => ({ id, lines: groupLines }))
}

/**
 * Búsqueda de líneas, de más a menos relevante: nombre exacto, que empieza por el texto, que lo
 * contiene y, por último, recorrido o descripción. Dentro de cada nivel, el orden del backend.
 */
export function searchLines(lines: readonly Line[], query: string): Line[] {
  const q = normalize(query)
  if (!q) return []
  const relevance = (line: Line): number | null => {
    const name = normalize(line.name)
    if (name === q) return 0
    if (name.startsWith(q)) return 1
    if (name.includes(q)) return 2
    if ([line.origin, line.destination, line.description].some((text) => normalize(text).includes(q))) return 3
    return null
  }
  return lines
    .map((line) => [line, relevance(line)] as const)
    .filter((entry): entry is readonly [Line, number] => entry[1] !== null)
    .sort((a, b) => a[1] - b[1]) // sort es estable: respeta el orden del backend
    .map(([line]) => line)
}

// --- Detalle de línea --------------------------------------------------------------------------

export type LineDirection = 'forward' | 'return'

const isBusNetwork = (network: LineNetwork) => network === 'bus'

/**
 * Paradas de un sentido, en orden de paso. En bus cada sentido tiene sus paradas: la ida es
 * `direction` 1 (INBOUND, así lo sirve el backend para TMB/AMB); si solo hay un sentido, ese es la
 * ida y la vuelta queda vacía. En el resto de redes, las mismas estaciones, al revés en la vuelta.
 */
export function stationsForDirection(stations: readonly Station[], network: LineNetwork, direction: LineDirection): Station[] {
  const directions = [...new Set(stations.map((s) => s.direction).filter((d): d is 0 | 1 => d === 0 || d === 1))]
  if (isBusNetwork(network) && directions.length > 0) {
    const forward = directions.includes(1) ? 1 : directions[0]
    const wanted = direction === 'forward' ? forward : directions.find((d) => d !== forward)
    return wanted === undefined ? [] : stations.filter((s) => s.direction === wanted)
  }
  return direction === 'forward' ? [...stations] : [...stations].reverse()
}

/** Si tiene sentido ofrecer el cambio de sentido (algunas circulares de bus solo tienen uno). */
export function canSwapDirection(stations: readonly Station[], network: LineNetwork): boolean {
  return (
    stations.length > 1 &&
    stationsForDirection(stations, network, 'forward').length > 0 &&
    stationsForDirection(stations, network, 'return').length > 0
  )
}

/** Hacia dónde va la línea: su origen o destino si son distintos; si no, la última parada del sentido. */
export function directionHeadsign(line: Line, direction: LineDirection, stationsInDirection: readonly Station[]): string {
  const origin = line.origin?.trim() ?? ''
  const destination = line.destination?.trim() ?? ''
  const fromLine = direction === 'forward' ? destination : origin
  const distinct = origin && destination && normalize(origin) !== normalize(destination)
  return distinct ? fromLine : stationsInDirection.at(-1)?.name ?? fromLine
}

const RAIL_ORDER = ['metro', 'fgc', 'rodalies', 'tram']

/**
 * Correspondencias de una estación: las del mismo modo (sin la propia línea) y las de raíl de otros
 * modos. El bus de otros modos no: serían decenas.
 */
export function visibleConnections(station: Station): Line[] {
  const ownType = station.transport_type.toLowerCase()
  const seen = new Set<string>()
  return (station.connections ?? [])
    .filter((connection) => {
      const type = connection.transport_type.toLowerCase()
      if (parseTransportType(type) === null) return false
      const isOwnLine = type === ownType && connection.name === station.line_name
      const key = `${type}|${connection.name}`
      if (isOwnLine || seen.has(key) || !(type === ownType || RAIL_ORDER.includes(type))) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => {
      const ta = a.transport_type.toLowerCase()
      const tb = b.transport_type.toLowerCase()
      return Number(ta !== ownType) - Number(tb !== ownType) || RAIL_ORDER.indexOf(ta) - RAIL_ORDER.indexOf(tb)
    })
}

// --- Estación: filtro de líneas ----------------------------------------------------------------

export interface StationLineOption {
  id: string
  name: string
  color?: string | null
}

/**
 * Redes donde la estación muestra todas sus líneas juntas: comparten vía o andén y lo que interesa es
 * el próximo que pasa. El bus mantiene la vista por parada.
 */
const MERGEABLE_NETWORKS: readonly LineNetwork[] = ['metro', 'tram', 'rodalies', 'fgc']

/** La línea de la estación más sus enlaces de la misma red, en orden natural. Vacío si solo hay una. */
export function stationLineOptions(station: Station, network: LineNetwork): StationLineOption[] {
  if (!MERGEABLE_NETWORKS.includes(network)) return []
  const options: StationLineOption[] = []
  if (station.line_id) options.push({ id: station.line_id, name: station.line_name ?? '', color: station.line_color })
  for (const connection of station.connections ?? []) {
    // "unknown-*" es el comodín del backend para líneas que no tiene en catálogo
    if (connection.transport_type.toLowerCase() !== network || connection.id.startsWith('unknown-')) continue
    options.push({ id: connection.id, name: connection.name, color: connection.color })
  }
  const unique = options.filter((option, index) => options.findIndex((o) => o.id === option.id) === index)
  unique.sort((a, b) => compareLineNames(a.name, b.name))
  return unique.length > 1 ? unique : []
}

/** Con varias líneas juntas la tabla se recorta (Sants, Glòries…). */
export const MAX_MERGED_ROUTES = 20

/** Llegadas que se muestran: sin trenes ya pasados, por la más inminente y filtradas por línea. */
export function visibleRoutes(routes: readonly LineRoute[], selectedLineId: string | null, nowSeconds: number): LineRoute[] {
  return routes
    .filter((route) => parseTransportType(route.line_type) !== null)
    .filter((route) => selectedLineId === null || route.line_id === selectedLineId)
    .map((route) => ({ ...route, next_trips: route.next_trips.filter((trip) => trip.arrival_time >= nowSeconds - 30) }))
    .sort((a, b) => (a.next_trips[0]?.arrival_time ?? Infinity) - (b.next_trips[0]?.arrival_time ?? Infinity))
    .slice(0, MAX_MERGED_ROUTES)
}

/** Si una alerta afecta a una línea concreta (por id de catálogo y, en alertas antiguas, por nombre). */
export function alertAffectsLine(alert: Alert, lineId: string, lineName: string): boolean {
  return (alert.affected_entities ?? []).some(
    (entity) => entity.line_id === lineId || (!entity.line_id && !!entity.line_name && normalize(entity.line_name) === normalize(lineName)),
  )
}

/** Alertas visibles con el filtro: con una línea elegida, las suyas y las que no van ligadas a ninguna. */
export function visibleAlerts(alerts: readonly Alert[], selected: StationLineOption | null): Alert[] {
  if (!selected) return [...alerts]
  return alerts.filter((alert) => {
    const lineSpecific = (alert.affected_entities ?? []).some((e) => e.line_id || e.line_name)
    return !lineSpecific || alertAffectsLine(alert, selected.id, selected.name)
  })
}
