/**
 * Lógica pura del mapa de la red: todas las líneas de raíl con su trazado y sus estaciones (como
 * `NetworkMapLogic.kt` de la app, pero con todas las redes a la vez). Bus no: son demasiadas líneas
 * y el backend no tiene `/network/stations` para él.
 */
import { lineColor, parseTransportType, TRANSPORT_COLORS, type LineNetwork } from '../api/transport'
import type { ArrivalTrip, Line, NetworkStation, StationSearchResult } from '../api/types'
import { stationTypeOf, type StationType } from './stationTypes'
import { ARRIVING_SECONDS } from './time'

// --- Redes y filtros -----------------------------------------------------------------------------

/** Redes del mapa, en el orden de los chips. */
export const MAP_NETWORKS = ['metro', 'fgc', 'rodalies', 'tram'] as const satisfies readonly LineNetwork[]
export type MapNetwork = (typeof MAP_NETWORKS)[number]

export function isMapNetwork(value: string | null | undefined): value is MapNetwork {
  return (MAP_NETWORKS as readonly string[]).includes(value ?? '')
}

const HIDDEN_NETWORKS_KEY = 'bcntransit.map.hiddenNetworks'

/** Las redes ocultas se recuerdan entre visitas. */
export function loadHiddenNetworks(): Set<MapNetwork> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(HIDDEN_NETWORKS_KEY) ?? '[]')
    if (!Array.isArray(stored)) return new Set()
    return new Set(MAP_NETWORKS.filter((network) => stored.includes(network)))
  } catch {
    return new Set()
  }
}

export function saveHiddenNetworks(hidden: ReadonlySet<MapNetwork>) {
  try {
    localStorage.setItem(HIDDEN_NETWORKS_KEY, JSON.stringify([...hidden]))
  } catch {
    // Sin almacenamiento (modo privado, cuota): se olvida al cerrar, nada más
  }
}

/**
 * Orden de pintado de los trazados (mayor = encima): el metro, que es lo que más se consulta, por
 * encima de los trenes que comparten corredor con él.
 */
const DRAW_ORDER: Record<MapNetwork, number> = { rodalies: 0, fgc: 1, tram: 2, metro: 3 }

/**
 * Prioridad de los nombres cuando chocan (menor = se coloca antes, el `symbol-sort-key` de
 * MapLibre): primero las correspondencias y, entre iguales, el metro.
 */
const LABEL_ORDER: Record<MapNetwork, number> = { metro: 0, fgc: 1, rodalies: 1, tram: 2 }

// --- Polilíneas ----------------------------------------------------------------------------------

export type LngLat = [number, number]

/**
 * Decodifica una polilínea de Google (la que guarda el backend, precisión 5) a puntos
 * [lng, lat], el orden de GeoJSON. Si viene cortada se queda con lo que se haya podido leer.
 */
export function decodePolyline(encoded: string, precision = 5): LngLat[] {
  const factor = 10 ** precision
  const points: LngLat[] = []
  let index = 0
  let lat = 0
  let lng = 0

  const next = (): number | null => {
    let result = 0
    let shift = 0
    while (index < encoded.length) {
      const byte = encoded.charCodeAt(index++) - 63
      if (byte < 0 || byte > 63) return null
      result |= (byte & 0x1f) << shift
      shift += 5
      if (byte < 0x20) return result & 1 ? ~(result >> 1) : result >> 1
    }
    return null
  }

  while (index < encoded.length) {
    const dLat = next()
    const dLng = next()
    if (dLat === null || dLng === null) break
    lat += dLat
    lng += dLng
    points.push([lng / factor, lat / factor])
  }
  return points
}

// --- Datos del mapa ------------------------------------------------------------------------------

export interface MapLine {
  id: string
  network: MapNetwork
  name: string
  /** Color listo para CSS y MapLibre. */
  color: string
  /** Trazado de ida (o de vuelta si no hay de ida). Vacío si la línea no tiene: no se dibuja. */
  path: LngLat[]
  line: Line
}

export interface MapStation {
  id: string
  network: MapNetwork
  name: string
  lng: number
  lat: number
  /** Líneas de la red que paran, en el orden de `/lines`. */
  lineIds: string[]
  /** Color de su primera línea (el borde del punto). */
  color: string
}

export interface NetworkMapData {
  lines: MapLine[]
  stations: MapStation[]
}

function linePath(line: Line): LngLat[] {
  for (const encoded of [line.polyline_origin, line.polyline_destination]) {
    if (!encoded?.trim()) continue
    const path = decodePolyline(encoded.trim())
    if (path.length > 1) return path
  }
  return []
}

/** Líneas y estaciones de una red, listas para pintar. Las estaciones sin coordenadas, fuera. */
export function buildNetworkData(network: MapNetwork, lines: readonly Line[], stations: readonly NetworkStation[]): NetworkMapData {
  const mapLines = lines.map(
    (line): MapLine => ({
      id: line.id,
      network,
      name: line.name,
      color: lineColor(line.color, TRANSPORT_COLORS[network]),
      path: linePath(line),
      line,
    }),
  )
  const colorById = new Map(mapLines.map((line) => [line.id, line.color]))
  const mapStations = stations
    .filter((station) => Number.isFinite(station.latitude) && Number.isFinite(station.longitude))
    .map(
      (station): MapStation => ({
        id: station.physical_station_id,
        network,
        name: station.name,
        lng: station.longitude,
        lat: station.latitude,
        lineIds: station.line_ids ?? [],
        color: colorById.get(station.line_ids?.[0] ?? '') ?? TRANSPORT_COLORS[network],
      }),
    )
  return { lines: mapLines, stations: mapStations }
}

/**
 * Parada de bus o estación de Bicing elegida en el buscador. No están dibujadas en el mapa: se
 * señalan con una chincheta mientras su panel está abierto.
 */
export interface PinnedPlace {
  id: string
  network: 'bus' | 'bicing'
  /** Icono: Bicing y AMBici se distinguen. */
  type: StationType
  name: string
  lng: number
  lat: number
  lineId?: string | null
  /** Código de la marquesina (bus). */
  code?: string | null
  provider?: string | null
}

/** La chincheta de un resultado del buscador que no es de las redes del mapa, o null si lo es. */
export function pinnedPlaceOf(result: StationSearchResult): PinnedPlace | null {
  const network = parseTransportType(result.type)
  if ((network !== 'bus' && network !== 'bicing') || !result.coordinates) return null
  const [lat, lng] = result.coordinates
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return {
    id: result.physical_station_id,
    network,
    type: stationTypeOf(result) ?? network,
    name: result.station_name.trim(),
    lng,
    lat,
    lineId: result.line_id || null,
    code: network === 'bus' ? result.station_external_code || null : null,
    provider: result.provider ?? null,
  }
}

/** Correspondencia: más de una línea de la red. Se pinta más grande y su nombre se ve desde lejos. */
export function isInterchange(station: Pick<MapStation, 'lineIds'>): boolean {
  return station.lineIds.length > 1
}

/**
 * Las líneas de una estación en una sola cadena ("|metro-1|metro-3|"): MapLibre convierte las
 * listas de las propiedades en texto, y así "¿para la L1?" no confunde metro-1 con metro-11.
 */
export function lineIdsKey(lineIds: readonly string[]): string {
  return `|${lineIds.join('|')}|`
}

export function lineIdNeedle(lineId: string): string {
  return `|${lineId}|`
}

export function lineDrawOrder(network: MapNetwork): number {
  return DRAW_ORDER[network]
}

export function labelPriority(station: Pick<MapStation, 'network' | 'lineIds'>): number {
  return LABEL_ORDER[station.network] + (isInterchange(station) ? 0 : 10)
}

/**
 * Con qué línea se abre la ficha completa de una estación: la resaltada si pasa por ella; si no,
 * la primera. Null si la estación no tiene líneas.
 */
export function lineForStation(station: Pick<MapStation, 'lineIds'>, highlightedLineId: string | null): string | null {
  if (highlightedLineId && station.lineIds.includes(highlightedLineId)) return highlightedLineId
  return station.lineIds[0] ?? null
}

const EARTH_RADIUS_M = 6_371_000
const toRadians = (degrees: number) => (degrees * Math.PI) / 180

/** Distancia en metros entre dos estaciones (haversine). */
export function distanceMeters(a: Pick<MapStation, 'lat' | 'lng'>, b: Pick<MapStation, 'lat' | 'lng'>): number {
  const dLat = toRadians(b.lat - a.lat)
  const dLng = toRadians(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Hasta dónde una estación de otra red cuenta como conexión (Catalunya: metro, FGC y Rodalies). */
export const CONNECTION_RADIUS_M = 250
const MAX_CONNECTIONS = 4

/**
 * Estaciones de otras redes a un paso, de la más cercana a la más lejana. En el mapa caen casi una
 * encima de otra: así no hace falta acertar con el dedo.
 */
export function nearbyConnections(station: MapStation, stations: readonly MapStation[]): MapStation[] {
  return stations
    .filter((other) => other.network !== station.network)
    .map((other) => ({ other, distance: distanceMeters(station, other) }))
    .filter(({ distance }) => distance <= CONNECTION_RADIUS_M)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, MAX_CONNECTIONS)
    .map(({ other }) => other)
}

/** Rectángulo [[oeste, sur], [este, norte]] que encierra los puntos, o null si no hay dos distintos. */
export function boundsOf(points: readonly LngLat[]): [LngLat, LngLat] | null {
  if (points.length < 2) return null
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const [lng, lat] of points) {
    west = Math.min(west, lng)
    east = Math.max(east, lng)
    south = Math.min(south, lat)
    north = Math.max(north, lat)
  }
  if (west === east && south === north) return null
  return [
    [west, south],
    [east, north],
  ]
}

// --- Detalle de la estación ----------------------------------------------------------------------

/** Un paso que acaba de pasar se deja un minuto (el tren puede ir con retraso sin saberlo). */
const PASSED_GRACE_SECONDS = 60
/** Pasos por destino en el panel, como la tarjeta de un favorito de la app. */
export const TRIPS_PER_ROUTE = 2

/**
 * Los pasos que se enseñan: sin los ya pasados y con un solo "Llegando" (dos seguidos no dicen
 * nada). Como mucho [TRIPS_PER_ROUTE].
 */
export function visibleTrips(trips: readonly ArrivalTrip[], nowSeconds: number): ArrivalTrip[] {
  let arrivingShown = false
  return trips
    .filter((trip) => {
      const diff = trip.arrival_time - nowSeconds
      if (diff < -PASSED_GRACE_SECONDS) return false
      const arriving = diff <= ARRIVING_SECONDS
      if (arriving && arrivingShown) return false
      if (arriving) arrivingShown = true
      return true
    })
    .slice(0, TRIPS_PER_ROUTE)
}
