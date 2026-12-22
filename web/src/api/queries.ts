/** Consultas de TanStack Query sobre el cliente: claves, caché y refresco del tiempo real. */
import { useCallback } from 'react'
import { keepPreviousData, useQueries, useQuery, useQueryClient, type QueryClient, type UseQueryResult } from '@tanstack/react-query'
import {
  getArrivals,
  getBicingStation,
  getLine,
  getNearbyHighlights,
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
import type { Line } from './types'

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
  nearby: (coords: Coords | null) => ['nearby', coords?.lat, coords?.lon] as const,
  bicingStation: (stationId: string) => ['bicingStation', stationId] as const,
  networkMap: (network: MapNetwork) => ['networkMap', network] as const,
  stationArrivals: (network: LineNetwork, stationId: string) => ['stationArrivals', network, stationId] as const,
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

export function useLineStations(network: LineNetwork | null, lineId: string | null) {
  return useQuery({
    queryKey: queryKeys.lineStations(network ?? 'metro', lineId ?? ''),
    queryFn: ({ signal }) => getLineStations(network!, lineId!, { signal }),
    enabled: network !== null && !!lineId,
    staleTime: CATALOG_STALE_MS,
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

/** "Cerca de ti": pocas estaciones variadas, elegidas por el backend, con sus próximas salidas. */
export function useNearbyHighlights(coords: Coords | null) {
  return useQuery({
    queryKey: queryKeys.nearby(coords),
    queryFn: ({ signal }) => getNearbyHighlights(coords!.lat, coords!.lon, { limit: 6, includeDepartures: true }, { signal }),
    enabled: coords !== null,
    // Como la app: no se repite a cada vuelta a la pestaña, pero sí pasados dos minutos
    staleTime: 2 * 60_000,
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
