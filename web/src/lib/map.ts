/**
 * Lógica pura del mapa principal, la de la app: `MapFilters.kt`, `MapAutoSearch.kt`,
 * `SearchRadiusOverlay.kt`, `StationMarkersRenderer.kt` y `FavoritesLogic.visibleTrips`.
 */
import type { Coords } from '../api/queries'
import { parseTransportType, TRANSPORT_COLORS, TRANSPORT_NAMES } from '../api/transport'
import type { ArrivalTrip, NearbyStation } from '../api/types'
import { ARRIVING_SECONDS } from './time'

// --- Filtros (chips) ---------------------------------------------------------------------------

/** Categorías que se pueden ocultar con los chips. Interurbano no está en la web. */
export const MAP_FILTER_TYPES = ['metro', 'bus', 'tram', 'rodalies', 'fgc', 'bicing', 'ambici'] as const
export type MapFilterType = (typeof MAP_FILTER_TYPES)[number]

/** Son nombres propios: no se traducen. */
export const MAP_FILTER_NAMES: Record<MapFilterType, string> = {
  ...TRANSPORT_NAMES,
  ambici: 'AMBici',
}

export const MAP_FILTER_COLORS: Record<MapFilterType, string> = {
  ...TRANSPORT_COLORS,
  ambici: '#20385D',
}

/** Lo que va dentro del icono de cada red, en la web y en los marcadores del mapa. */
export const MAP_FILTER_INITIALS: Record<MapFilterType, string> = {
  metro: 'M',
  bus: 'B',
  tram: 'T',
  rodalies: 'R',
  fgc: 'FGC',
  bicing: 'Bi',
  ambici: 'AMB',
}

export function isBikeSharing(type: MapFilterType): boolean {
  return type === 'bicing' || type === 'ambici'
}

/**
 * Categoría de una estación, o null si es de una red que la web no conoce (se ignora). AMBici
 * llega como `type: "BICING"` con `provider: "AMBICI"`.
 */
export function mapFilterTypeOf(station: Pick<NearbyStation, 'type' | 'provider'>): MapFilterType | null {
  const type = station.type?.toLowerCase()
  if (type === 'bicing' || type === 'ambici') {
    return type === 'ambici' || station.provider?.toLowerCase() === 'ambici' ? 'ambici' : 'bicing'
  }
  const network = parseTransportType(station.type)
  return network && network !== 'bicing' ? network : null
}

/**
 * Prioridad de la etiqueta cuando choca con otra (menor = se coloca antes): metro y tren por
 * delante, la bici al final. Es el `symbol-sort-key` de MapLibre.
 */
export const LABEL_PRIORITY: Record<MapFilterType, number> = {
  metro: 0,
  rodalies: 0,
  fgc: 0,
  tram: 1,
  bus: 2,
  bicing: 3,
  ambici: 3,
}

/** Clave única de una estación en el mapa (el id físico puede repetirse entre operadores). */
export function stationKey(station: Pick<NearbyStation, 'type' | 'provider' | 'physical_station_id'>): string {
  return `${station.type}:${station.provider ?? ''}:${station.physical_station_id}`
}

const HIDDEN_TYPES_KEY = 'bcntransit.map.hiddenTypes'

/** Las redes ocultas se recuerdan entre visitas, como en la app. */
export function loadHiddenTypes(): Set<MapFilterType> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(HIDDEN_TYPES_KEY) ?? '[]')
    if (!Array.isArray(stored)) return new Set()
    return new Set(MAP_FILTER_TYPES.filter((type) => stored.includes(type)))
  } catch {
    return new Set()
  }
}

export function saveHiddenTypes(hidden: ReadonlySet<MapFilterType>) {
  try {
    localStorage.setItem(HIDDEN_TYPES_KEY, JSON.stringify([...hidden]))
  } catch {
    // Sin almacenamiento (modo privado, cuota): se olvida al cerrar, nada más
  }
}

export function isVisible(station: NearbyStation, hidden: ReadonlySet<MapFilterType>): boolean {
  const type = mapFilterTypeOf(station)
  return type !== null && !hidden.has(type)
}

// --- Radio de búsqueda -------------------------------------------------------------------------

export const DEFAULT_RADIUS_KM = 0.5

/**
 * Lejos del centro (Sant Cugat, Badalona…) con 500 m el mapa quedaba vacío aunque hubiera un tren
 * a 700 m: si no sale nada se amplía por pasos.
 */
const RADIUS_EXPANSIONS_KM = [1, 2]

export function radiusExpansionsFrom(radiusKm: number): number[] {
  return RADIUS_EXPANSIONS_KM.filter((step) => step > radiusKm)
}

// --- Búsqueda automática al mover el mapa ------------------------------------------------------

/** Espera tras parar el mapa antes de buscar (por si se vuelve a mover enseguida). */
export const AUTO_SEARCH_IDLE_MS = 400

/** Con la lupa más pequeña que esto (radio en px) el mapa está demasiado alejado: no se busca. */
export const MIN_LOUPE_RADIUS_PX = 32

/** Hay que desplazar el centro al menos esta fracción del radio para que valga la pena buscar. */
const MIN_MOVE_FRACTION = 0.2

const EARTH_CIRCUMFERENCE_M = 40_075_016.686
const EARTH_RADIUS_M = 6_371_000
/** MapLibre usa teselas de 512 px CSS: el mundo mide 512 · 2^zoom. */
const TILE_SIZE_PX = 512

const toRadians = (degrees: number) => (degrees * Math.PI) / 180
const toDegrees = (radians: number) => (radians * 180) / Math.PI

export function metersPerPixel(latitude: number, zoom: number): number {
  return (EARTH_CIRCUMFERENCE_M * Math.cos(toRadians(latitude))) / (TILE_SIZE_PX * 2 ** zoom)
}

/** Radio en pantalla (px) de un círculo de [radiusKm] con la cámara en [latitude] y [zoom]. */
export function loupeRadiusPx(radiusKm: number, latitude: number, zoom: number): number {
  return (radiusKm * 1000) / metersPerPixel(latitude, zoom)
}

export function isTooFarOut(radiusKm: number, latitude: number, zoom: number): boolean {
  return loupeRadiusPx(radiusKm, latitude, zoom) < MIN_LOUPE_RADIUS_PX
}

/**
 * Si hay que buscar tras parar el mapa. [movedMeters] es la distancia entre el centro de la
 * cámara y el de la última búsqueda, o null si todavía no se ha buscado nada.
 */
export function shouldSearch(movedMeters: number | null, radiusKm: number, latitude: number, zoom: number): boolean {
  if (isTooFarOut(radiusKm, latitude, zoom)) return false
  return movedMeters === null || movedMeters > radiusKm * 1000 * MIN_MOVE_FRACTION
}

/** Distancia en metros entre dos puntos (haversine). */
export function distanceMeters(a: Coords, b: Coords): number {
  const dLat = toRadians(b.lat - a.lat)
  const dLon = toRadians(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Polígono cerrado ([lng, lat]) que aproxima un círculo geodésico de [radiusM] metros. */
export function circleRing(center: Coords, radiusM: number, segments = 96): [number, number][] {
  const lat1 = toRadians(center.lat)
  const lon1 = toRadians(center.lon)
  const angular = radiusM / EARTH_RADIUS_M
  return Array.from({ length: segments + 1 }, (_, i) => {
    const bearing = (2 * Math.PI * i) / segments
    const lat2 = Math.asin(Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing))
    const lon2 =
      lon1 + Math.atan2(Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1), Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2))
    return [toDegrees(lon2), toDegrees(lat2)]
  })
}

// --- Detalle de la estación --------------------------------------------------------------------

/** Un paso que acaba de pasar se deja un minuto (el tren puede ir con retraso sin saberlo). */
const PASSED_GRACE_SECONDS = 60
/** Pasos por destino en el detalle del mapa, como la tarjeta de un favorito. */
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

/** Bicis disponibles de una estación de bici compartida de `/near`. */
export function nearbyBikes(station: Pick<NearbyStation, 'mechanical' | 'electrical'>): number {
  return Math.max(0, (station.mechanical ?? 0) + (station.electrical ?? 0))
}
