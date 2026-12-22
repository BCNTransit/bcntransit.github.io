/**
 * Cliente tipado del backend. Solo `GET` y solo los routers que acepta la clave web:
 * `/api/{red}/...`, `/api/results/...`, `/api/planner/...` y `/api/alerts/active`.
 *
 * Las respuestas que mezclan redes se filtran aquí (`onlyKnownNetworks`): una red nueva del backend
 * no rompe la web, simplemente no aparece.
 */
import { config } from '../config'
import { ApiError, parseRetryAfter } from './errors'
import { onlyKnownNetworks, parseTransportType, STATION_NOUN, type LineNetwork } from './transport'
import type {
  Access,
  Alert,
  ArrivalRoute,
  BicingStation,
  Line,
  LineRoute,
  NearbyStation,
  NetworkStation,
  PlaceSuggestion,
  ReverseGeocode,
  RouteOption,
  Station,
  StationElevators,
  StationSearchResult,
} from './types'

type QueryValue = string | number | boolean | null | undefined
type Query = Record<string, QueryValue>

interface RequestOptions {
  signal?: AbortSignal
}

/** Idioma que se pide al backend para textos traducidos (alternativas, ascensores). */
const API_LOCALE = 'es'

export function buildUrl(path: string, query: Query = {}, baseUrl = config.apiBaseUrl): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined || value === '') continue
    params.append(key, String(value))
  }
  const search = params.toString()
  return `${baseUrl}/api${path}${search ? `?${search}` : ''}`
}

async function get<T>(path: string, query?: Query, { signal }: RequestOptions = {}): Promise<T> {
  if (!config.apiBaseUrl) {
    throw new ApiError('misconfigured', 'VITE_API_BASE_URL is not set')
  }

  let response: Response
  try {
    response = await fetch(buildUrl(path, query), {
      method: 'GET',
      headers: { 'X-API-Key': config.apiKey, Accept: 'application/json' },
      signal,
    })
  } catch (error) {
    // Cancelada por TanStack Query (cambio de pantalla, nueva búsqueda): que la gestione él
    if (signal?.aborted) throw error
    throw new ApiError('network', error instanceof Error ? error.message : 'Network error')
  }

  if (response.status === 429) {
    throw new ApiError('rate-limited', 'Too many requests', {
      status: 429,
      retryAfterSeconds: parseRetryAfter(response.headers.get('Retry-After')),
    })
  }
  if (response.status === 404) {
    throw new ApiError('not-found', `Not found: ${path}`, { status: 404 })
  }
  if (!response.ok) {
    throw new ApiError('server', `HTTP ${response.status} on ${path}`, { status: response.status })
  }

  try {
    return (await response.json()) as T
  } catch {
    throw new ApiError('server', `Invalid JSON on ${path}`, { status: response.status })
  }
}

const enc = encodeURIComponent

/** Las conexiones de una estación pueden traer líneas de redes que la web no conoce. */
function withKnownConnections(station: Station): Station {
  return station.connections
    ? { ...station, connections: onlyKnownNetworks(station.connections, (line) => line.transport_type) }
    : station
}

// ---------------------------------------------------------------------------------------------
// Redes de transporte: /api/{metro|bus|tram|rodalies|fgc}/...

export function getLines(network: LineNetwork, options?: RequestOptions): Promise<Line[]> {
  return get<Line[]>(`/${network}/lines`, undefined, options)
}

export function getLine(network: LineNetwork, lineId: string, options?: RequestOptions): Promise<Line> {
  return get<Line>(`/${network}/lines/${enc(lineId)}`, undefined, options)
}

export async function getLineStations(network: LineNetwork, lineId: string, options?: RequestOptions): Promise<Station[]> {
  const stations = await get<Station[]>(
    `/${network}/lines/${enc(lineId)}/${STATION_NOUN[network]}`,
    { locale: API_LOCALE },
    options,
  )
  return stations.map(withKnownConnections)
}

/** Estación (o parada) por su código. El backend responde `null` si no existe. */
export async function getStation(network: LineNetwork, stationCode: string, options?: RequestOptions): Promise<Station | null> {
  const station = await get<Station | null>(`/${network}/${STATION_NOUN[network]}/${enc(stationCode)}`, undefined, options)
  return station ? withKnownConnections(station) : null
}

/** Tiempo real de todas las líneas que paran en la estación física. */
export function getStationRoutes(network: LineNetwork, physicalStationId: string, options?: RequestOptions): Promise<LineRoute[]> {
  return get<LineRoute[]>(`/${network}/${STATION_NOUN[network]}/${enc(physicalStationId)}/routes`, undefined, options)
}

/** Tiempo real de una línea en la estación física. */
export function getStationLineRoutes(
  network: LineNetwork,
  physicalStationId: string,
  lineId: string,
  options?: RequestOptions,
): Promise<LineRoute[]> {
  return get<LineRoute[]>(
    `/${network}/${STATION_NOUN[network]}/${enc(physicalStationId)}/routes/${enc(lineId)}`,
    undefined,
    options,
  )
}

/** Alertas de todas las líneas que paran en la estación física. */
export async function getStationAlerts(network: LineNetwork, physicalStationId: string, options?: RequestOptions): Promise<Alert[]> {
  const alerts = await get<Alert[]>(`/${network}/${STATION_NOUN[network]}/${enc(physicalStationId)}/alerts`, undefined, options)
  return onlyKnownNetworks(alerts ?? [], (alert) => alert.transport_type)
}

/** Accesos de la estación (solo metro tiene datos; el resto devuelve []). */
export function getStationAccesses(network: LineNetwork, stationCode: string, options?: RequestOptions): Promise<Access[]> {
  return get<Access[]>(`/${network}/${STATION_NOUN[network]}/${enc(stationCode)}/accesses`, undefined, options)
}

/** Estado de los ascensores (solo metro tiene datos; el resto devuelve []). */
export function getStationElevators(network: LineNetwork, stationCode: string, options?: RequestOptions): Promise<StationElevators[]> {
  return get<StationElevators[]>(
    `/${network}/${STATION_NOUN[network]}/${enc(stationCode)}/elevators`,
    { locale: API_LOCALE },
    options,
  )
}

/** Estaciones de toda la red para el mapa (metro, tram, rodalies y fgc; bus no lo tiene). */
export function getNetworkStations(network: Exclude<LineNetwork, 'bus'>, options?: RequestOptions): Promise<NetworkStation[]> {
  return get<NetworkStation[]>(`/${network}/network/stations`, undefined, options)
}

// ---------------------------------------------------------------------------------------------
// Bicing: /api/bicing/...

export function getBicingStations(options?: RequestOptions): Promise<BicingStation[]> {
  return get<BicingStation[]>('/bicing/stations', undefined, options)
}

export function getBicingStation(stationId: string, options?: RequestOptions): Promise<BicingStation | null> {
  return get<BicingStation | null>(`/bicing/stations/${enc(stationId)}`, undefined, options)
}

// ---------------------------------------------------------------------------------------------
// Búsqueda y cercanía: /api/results/...

export interface SearchParams {
  name: string
  lat?: number
  lon?: number
  /** Una fila por estación de metro/tren con todas sus líneas en `lines`. */
  groupStations?: boolean
}

export async function searchStations({ name, lat, lon, groupStations }: SearchParams, options?: RequestOptions): Promise<StationSearchResult[]> {
  const results = await get<StationSearchResult[]>(
    '/results/search',
    { name, lat, lon, group_stations: groupStations },
    options,
  )
  return onlyKnownNetworks(results, (result) => result.type)
}

/** Líneas por su nombre corto ("H6", "V15", "R2 Nord"). */
export async function searchLines(q: string, options?: RequestOptions): Promise<Line[]> {
  const lines = await get<Line[]>('/results/search/lines', { q }, options)
  return onlyKnownNetworks(lines, (line) => line.transport_type)
}

export async function getNearbyStations(lat: number, lon: number, radiusKm = 0.5, options?: RequestOptions): Promise<NearbyStation[]> {
  const stations = await get<NearbyStation[]>('/results/near', { lat, lon, radius: radiusKm }, options)
  return onlyKnownNetworks(stations, (station) => station.type)
}

/** "Cerca de ti": pocas estaciones variadas, ya elegidas y ordenadas por el backend. */
export async function getNearbyHighlights(
  lat: number,
  lon: number,
  { limit, includeDepartures }: { limit?: number; includeDepartures?: boolean } = {},
  options?: RequestOptions,
): Promise<NearbyStation[]> {
  const stations = await get<NearbyStation[]>(
    '/results/near/highlights',
    { lat, lon, limit, include_departures: includeDepartures },
    options,
  )
  return onlyKnownNetworks(stations, (station) => station.type)
}

/** Resumen de próximas llegadas de todas las líneas de una estación (detalle del mapa). */
export function getArrivals(
  network: LineNetwork,
  physicalStationId: string,
  limit = 4,
  options?: RequestOptions,
): Promise<ArrivalRoute[]> {
  return get<ArrivalRoute[]>('/results/arrivals', { type: network, physical_station_id: physicalStationId, limit }, options)
}

// ---------------------------------------------------------------------------------------------
// Planificador: /api/planner/... (límite: 10 rutas y 60 autocompletados por minuto e IP)

export interface PlannerRoutesParams {
  fromLat: number
  fromLon: number
  toLat: number
  toLon: number
  /** Salida (o llegada, con `arriveBy`) en ISO 8601. Sin ella: salir ahora. */
  departureOrArrivalTime?: string
  arriveBy?: boolean
  /** "TRANSIT,WALK" por defecto. */
  mode?: string
  /** "BEST_ROUTE" por defecto. */
  optimizationMode?: string
  maxWalkDistance?: number
}

export function getPlannerRoutes(params: PlannerRoutesParams, options?: RequestOptions): Promise<RouteOption[]> {
  return get<RouteOption[]>(
    '/planner/routes',
    {
      from_lat: params.fromLat,
      from_lon: params.fromLon,
      to_lat: params.toLat,
      to_lon: params.toLon,
      departure_or_arrival_time: params.departureOrArrivalTime,
      arrive_by: params.arriveBy,
      mode: params.mode,
      optimization_mode: params.optimizationMode,
      max_walk_distance: params.maxWalkDistance,
      locale: API_LOCALE,
    },
    options,
  )
}

/** Autocompletado de origen y destino: lugares, direcciones y estaciones propias. */
export async function searchPlaces(q: string, includeStations = true, options?: RequestOptions): Promise<PlaceSuggestion[]> {
  const places = await get<PlaceSuggestion[]>('/planner/places', { q, include_stations: includeStations }, options)
  // Las estaciones de una red desconocida fuera; los lugares (sin red) se quedan
  return places.filter((place) => !place.transport_type || parseTransportType(place.transport_type) !== null)
}

export function reverseGeocode(lat: number, lon: number, options?: RequestOptions): Promise<ReverseGeocode> {
  return get<ReverseGeocode>('/planner/places/reverse', { lat, lon }, options)
}

// ---------------------------------------------------------------------------------------------
// Alertas: /api/alerts/active

export async function getActiveAlerts(options?: RequestOptions): Promise<Alert[]> {
  const alerts = await get<Alert[]>('/alerts/active', undefined, options)
  return onlyKnownNetworks(alerts, (alert) => alert.transport_type)
}
