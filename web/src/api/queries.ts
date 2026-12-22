/** Consultas de TanStack Query sobre el cliente: claves, caché y refresco del tiempo real. */
import { useCallback } from 'react'
import { keepPreviousData, useQueries, useQuery, useQueryClient, type QueryClient, type UseQueryResult } from '@tanstack/react-query'
import {
  getArrivals,
  getBicingStation,
  getLine,
  getLines,
  getNetworkStations,
  getLineStations,
  getStation,
  getStationAlerts,
  getStationLineRoutes,
  getStationRoutes,
  searchLines,
  searchStations,
} from './client'
import { isApiError } from './errors'
import type { LineNetwork } from './transport'
import { buildNetworkData, type MapLine, type MapNetwork, type MapStation, type NetworkMapData } from '../lib/map'
import { trainStationsInOrder, type TrainStation } from '../lib/trains'
import type { Line, LineRoute } from './types'

/** Cada cuánto se piden las llegadas de una estación, como la app (`ROUTES_REFRESH_MS`). */
export const ARRIVALS_REFRESH_MS = 20_000

/** Catálogo (líneas, paradas): cambia como mucho una vez por semana. */
const CATALOG_STALE_MS = 30 * 60_000

/**
 * Intervalo de refresco que respeta el límite: tras un 429 se espera lo que diga `Retry-After` (o un
 * minuto) antes de volver a pedir, en vez de insistir cada 20 s.
 */
export function refreshIntervalAfter(error: unknown, baseMs: number): number {
  if (isApiError(error) && error.kind === 'rate-limited') {
    return Math.max(baseMs, (error.retryAfterSeconds ?? 60) * 1000)
  }
  return baseMs
}

export const queryKeys = {
  lines: (network: LineNetwork) => ['lines', network] as const,
  line: (network: LineNetwork, lineId: string) => ['line', network, lineId] as const,
  lineStations: (network: LineNetwork, lineId: string) => ['lineStations', network, lineId] as const,
  stationByCode: (network: LineNetwork, code: string) => ['station', network, code] as const,
  stationRoutes: (network: LineNetwork, stationId: string, lineId: string | null) => ['stationRoutes', network, stationId, lineId] as const,
  stationAlerts: (network: LineNetwork, stationId: string) => ['stationAlerts', network, stationId] as const,
  searchStations: (query: string, coords: Coords | null) => ['searchStations', query, coords?.lat, coords?.lon] as const,
  searchLines: (query: string) => ['searchLines', query] as const,
  bicingStation: (stationId: string) => ['bicingStation', stationId] as const,
  networkMap: (network: MapNetwork) => ['networkMap', network] as const,
  stationArrivals: (network: LineNetwork, stationId: string) => ['stationArrivals', network, stationId] as const,
  lineTrains: (network: LineNetwork, lineId: string) => ['lineTrains', network, lineId] as const,
}

export interface Coords {
  lat: number
  lon: number
}

/** Disponibilidad de Bicing: el backend la renueva cada minuto. */
export const BICING_REFRESH_MS = 60_000

export function useLines(network: LineNetwork | null) {
  return useQuery({
    queryKey: queryKeys.lines(network ?? 'metro'),
    queryFn: ({ signal }) => getLines(network!, { signal }),
    enabled: network !== null,
    staleTime: CATALOG_STALE_MS,
  })
}

/**
 * Una línea. Si la lista de su red ya está en caché (se llega desde ella), sale de ahí al momento;
 * si se entra directo, se pide sola: la lista de bus pesa ~230 KB y una línea, ~3 KB.
 */
export function useLine(network: LineNetwork | null, lineId: string | null) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: queryKeys.line(network ?? 'metro', lineId ?? ''),
    queryFn: ({ signal }) => getLine(network!, lineId!, { signal }),
    enabled: network !== null && !!lineId,
    staleTime: CATALOG_STALE_MS,
    initialData: () => (network ? queryClient.getQueryData<Line[]>(queryKeys.lines(network))?.find((l) => l.id === lineId) : undefined),
    initialDataUpdatedAt: () => (network ? queryClient.getQueryState(queryKeys.lines(network))?.dataUpdatedAt : undefined),
  })
}

function lineStationsQuery(network: LineNetwork, lineId: string) {
  return {
    queryKey: queryKeys.lineStations(network, lineId),
    queryFn: ({ signal }: { signal: AbortSignal }) => getLineStations(network, lineId, { signal }),
    staleTime: CATALOG_STALE_MS,
  }
}

export function useLineStations(network: LineNetwork | null, lineId: string | null) {
  return useQuery({
    ...lineStationsQuery(network ?? 'metro', lineId ?? ''),
    enabled: network !== null && !!lineId,
  })
}

export function useStationByCode(network: LineNetwork | null, code: string | null) {
  return useQuery({
    queryKey: queryKeys.stationByCode(network ?? 'metro', code ?? ''),
    queryFn: ({ signal }) => getStation(network!, code!, { signal }),
    enabled: network !== null && !!code,
    staleTime: CATALOG_STALE_MS,
  })
}

/**
 * Llegadas de una estación, cada 20 s mientras la pestaña está a la vista (TanStack Query para el
 * intervalo en segundo plano). Con `allLines` se piden las de todas las líneas que paran en ella; si
 * no, las de `lineId` (en bus esa consulta ya trae todas las líneas de la parada).
 */
export function useStationRoutes(
  network: LineNetwork | null,
  stationId: string | null,
  { lineId, allLines }: { lineId: string | null; allLines: boolean },
) {
  const perLine = !allLines && !!lineId
  return useQuery({
    queryKey: queryKeys.stationRoutes(network ?? 'metro', stationId ?? '', perLine ? lineId : null),
    queryFn: async ({ signal }) => {
      if (!perLine) return getStationRoutes(network!, stationId!, { signal })
      const routes = await getStationLineRoutes(network!, stationId!, lineId!, { signal })
      return network === 'bus' ? routes : routes.filter((route) => route.line_id === lineId)
    },
    enabled: network !== null && !!stationId,
    refetchInterval: (query) => refreshIntervalAfter(query.state.error, ARRIVALS_REFRESH_MS),
    staleTime: 0,
  })
}

export function useStationAlerts(network: LineNetwork | null, stationId: string | null) {
  return useQuery({
    queryKey: queryKeys.stationAlerts(network ?? 'metro', stationId ?? ''),
    queryFn: ({ signal }) => getStationAlerts(network!, stationId!, { signal }),
    enabled: network !== null && !!stationId,
    staleTime: 5 * 60_000,
  })
}

/**
 * Estaciones y paradas por nombre o código (una fila por estación con todas sus líneas). Con la
 * ubicación, el backend ordena también por cercanía y da la distancia. Mientras llega una búsqueda
 * nueva se siguen viendo los resultados anteriores.
 */
export function useStationSearch(query: string | null, coords: Coords | null) {
  return useQuery({
    queryKey: queryKeys.searchStations(query ?? '', coords),
    queryFn: ({ signal }) => searchStations({ name: query!, lat: coords?.lat, lon: coords?.lon, groupStations: true }, { signal }),
    enabled: !!query,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  })
}

/** Líneas por su nombre corto ("V15", "R2 Nord"). Son un extra: si fallan quedan las estaciones. */
export function useLineSearch(query: string | null) {
  return useQuery({
    queryKey: queryKeys.searchLines(query ?? ''),
    queryFn: ({ signal }) => searchLines(query!, { signal }),
    enabled: !!query,
    staleTime: CATALOG_STALE_MS,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

export function useBicingStation(stationId: string | null) {
  return useQuery({
    queryKey: queryKeys.bicingStation(stationId ?? ''),
    queryFn: ({ signal }) => getBicingStation(stationId!, { signal }),
    enabled: !!stationId,
    refetchInterval: (query) => refreshIntervalAfter(query.state.error, BICING_REFRESH_MS),
    staleTime: 0,
  })
}

// --- Mapa ----------------------------------------------------------------------------------------

function linesQuery(network: LineNetwork) {
  return {
    queryKey: queryKeys.lines(network),
    queryFn: ({ signal }: { signal: AbortSignal }) => getLines(network, { signal }),
    staleTime: CATALOG_STALE_MS,
  }
}

/** Líneas (de la caché de la pestaña Líneas si ya están) y estaciones de una red, listas para pintar. */
async function fetchNetworkMap(queryClient: QueryClient, network: MapNetwork, signal: AbortSignal): Promise<NetworkMapData> {
  const [lines, stations] = await Promise.all([
    queryClient.ensureQueryData(linesQuery(network)),
    getNetworkStations(network, { signal }),
  ])
  return buildNetworkData(network, lines, stations)
}

export interface NetworkMapState {
  /** Líneas y estaciones de las redes ya cargadas. */
  lines: MapLine[]
  stations: MapStation[]
  /** Alguna red todavía sin datos. */
  isPending: boolean
  /** Redes que no se han podido cargar (y su primer error), para avisar y reintentar. */
  failed: MapNetwork[]
  error: unknown
  retry: () => void
}

/**
 * Mapa de la red: una consulta por red visible (las ocultas ni se piden). Es catálogo: se pide una
 * vez y vale media hora. El resultado combinado solo cambia cuando cambia alguna red.
 */
export function useNetworkMap(networks: readonly MapNetwork[]): NetworkMapState {
  const queryClient = useQueryClient()
  const combine = useCallback(
    (results: UseQueryResult<NetworkMapData>[]): NetworkMapState => {
      const loaded = results.flatMap((result) => (result.data ? [result.data] : []))
      const failedResults = results.filter((result) => result.isError && !result.data)
      return {
        lines: loaded.flatMap((data) => data.lines),
        stations: loaded.flatMap((data) => data.stations),
        isPending: results.some((result) => result.isPending && !result.isError),
        failed: networks.filter((_, index) => results[index]?.isError && !results[index].data),
        error: failedResults[0]?.error ?? null,
        retry: () => failedResults.forEach((result) => void result.refetch()),
      }
    },
    [networks],
  )
  return useQueries({
    queries: networks.map((network) => ({
      queryKey: queryKeys.networkMap(network),
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchNetworkMap(queryClient, network, signal),
      staleTime: CATALOG_STALE_MS,
    })),
    combine,
  })
}

/** Cada cuánto se refrescan las llegadas del panel del mapa (`MapViewModel.ARRIVALS_REFRESH_MS`). */
export const MAP_ARRIVALS_REFRESH_MS = 30_000

/** Resumen de llegadas de todas las líneas de una estación, solo mientras su panel está abierto. */
export function useStationArrivals(network: LineNetwork | null, stationId: string | null) {
  return useQuery({
    queryKey: queryKeys.stationArrivals(network ?? 'metro', stationId ?? ''),
    queryFn: ({ signal }) => getArrivals(network!, stationId!, 4, { signal }),
    enabled: network !== null && !!stationId,
    refetchInterval: (query) => refreshIntervalAfter(query.state.error, MAP_ARRIVALS_REFRESH_MS),
    staleTime: 0,
  })
}

// --- Trenes de una línea -------------------------------------------------------------------------

/**
 * Cada cuánto se vuelven a pedir los trenes de la línea resaltada. Cuesta una petición por estación
 * (hasta 44 en la RG1: ~90 por minuto de las 600 que permite el backend por IP).
 */
export const LINE_TRAINS_REFRESH_MS = 30_000
/** Peticiones a la vez: no satura la conexión del móvil ni el backend. */
const LINE_TRAINS_CONCURRENCY = 6
/** Una estación que tarda más que esto se da por fallida: no retiene los trenes de toda la línea. */
const LINE_TRAINS_STATION_TIMEOUT_MS = 8_000

/** La señal de la consulta más un tiempo máximo (si el navegador sabe combinarlas). */
function withTimeout(signal: AbortSignal, ms: number): AbortSignal {
  return typeof AbortSignal.any === 'function' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.any([signal, AbortSignal.timeout(ms)])
    : signal
}

export interface LineTrainsData {
  stations: TrainStation[]
  /** Rutas de la línea en cada estación que ha respondido. */
  routesByStation: Record<string, LineRoute[]>
  /** Estaciones que han fallado en este refresco: sus trenes pueden salir peor situados. */
  failedStations: number
}

/** Hace [task] con cada elemento, [limit] a la vez. Si una tarea lanza, no se empiezan más. */
async function forEachLimited<T>(items: readonly T[], limit: number, task: (item: T) => Promise<void>) {
  let next = 0
  let stopped = false
  const worker = async () => {
    while (!stopped && next < items.length) {
      const item = items[next++]
      try {
        await task(item)
      } catch (error) {
        stopped = true
        throw error
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
}

async function fetchLineTrains(
  queryClient: QueryClient,
  network: MapNetwork,
  lineId: string,
  signal: AbortSignal,
): Promise<LineTrainsData> {
  const stations = trainStationsInOrder(await queryClient.ensureQueryData(lineStationsQuery(network, lineId)))
  const routesByStation: Record<string, LineRoute[]> = {}
  let failedStations = 0
  let firstError: unknown = null
  await forEachLimited(stations, LINE_TRAINS_CONCURRENCY, async (station) => {
    try {
      const routes = await getStationLineRoutes(network, station.id, lineId, {
        signal: withTimeout(signal, LINE_TRAINS_STATION_TIMEOUT_MS),
      })
      routesByStation[station.id] = routes.filter((route) => !route.line_id || route.line_id === lineId)
    } catch (error) {
      // Con el límite superado o la consulta cancelada se para todo; un fallo suelto (o lento), se salta
      if (signal.aborted || (isApiError(error) && error.kind === 'rate-limited')) throw error
      failedStations++
      firstError ??= error
    }
  })
  // Con menos de la mitad de las estaciones los trenes saldrían mal situados: mejor el error
  if (stations.length > 0 && failedStations > stations.length / 2) throw firstError
  return { stations, routesByStation, failedStations }
}

/**
 * Próximas llegadas de una línea en todas sus estaciones, para situar sus trenes. Solo con la línea
 * resaltada y la pestaña a la vista; tras un 429 espera lo que diga el backend.
 */
export function useLineTrains(network: MapNetwork | null, lineId: string | null) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: queryKeys.lineTrains(network ?? 'metro', lineId ?? ''),
    queryFn: ({ signal }) => fetchLineTrains(queryClient, network!, lineId!, signal),
    enabled: network !== null && !!lineId,
    refetchInterval: (query) => refreshIntervalAfter(query.state.error, LINE_TRAINS_REFRESH_MS),
    staleTime: LINE_TRAINS_REFRESH_MS / 2,
    // Un reintento cuesta otra tanda entera de peticiones: uno como mucho, y nunca tras un 429
    retry: (failures, error) => failures < 1 && !(isApiError(error) && error.kind === 'rate-limited'),
    // Fuera de la línea los datos no sirven para nada; se liberan pronto
    gcTime: 60_000,
  })
}
