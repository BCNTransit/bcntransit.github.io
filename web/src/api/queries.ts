/** Consultas de TanStack Query sobre el cliente: claves, caché y refresco del tiempo real. */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getLine,
  getLines,
  getLineStations,
  getStation,
  getStationAlerts,
  getStationLineRoutes,
  getStationRoutes,
} from './client'
import { isApiError } from './errors'
import type { LineNetwork } from './transport'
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
}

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
