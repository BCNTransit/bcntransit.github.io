/**
 * Redes que la web sabe mostrar. Como en la app (`TransportType.fromOrNull`), un tipo desconocido
 * nunca rompe: el elemento se ignora. El interurbano queda fuera hasta que la app lo soporte.
 */
export const TRANSPORT_TYPES = ['metro', 'bus', 'tram', 'rodalies', 'fgc', 'bicing'] as const

export type TransportType = (typeof TRANSPORT_TYPES)[number]

/** Redes con líneas y estaciones (Bicing no tiene líneas). */
export type LineNetwork = Exclude<TransportType, 'bicing'>

export const LINE_NETWORKS: readonly LineNetwork[] = ['metro', 'bus', 'tram', 'rodalies', 'fgc']

/** Segmento de URL de las paradas de cada red en el backend. */
export const STATION_NOUN: Record<LineNetwork, 'stations' | 'stops'> = {
  metro: 'stations',
  bus: 'stops',
  tram: 'stops',
  rodalies: 'stations',
  fgc: 'stations',
}

/** Redes con `/network/stations` (mapa de toda la red); bus no, es demasiado grande. */
export const NETWORK_MAP_NETWORKS: readonly LineNetwork[] = ['metro', 'tram', 'rodalies', 'fgc']

/** Colores de cada red, los de `TransportType.kt` de la app. */
export const TRANSPORT_COLORS: Record<TransportType, string> = {
  metro: '#D62E2E',
  bus: '#D62E2E',
  tram: '#00966D',
  rodalies: '#E86200',
  fgc: '#93D500',
  bicing: '#D50000',
}

/** Nombre visible de cada red. Son nombres propios: no se traducen. */
export const TRANSPORT_NAMES: Record<TransportType, string> = {
  metro: 'Metro',
  bus: 'Bus',
  tram: 'Tram',
  rodalies: 'Rodalies',
  fgc: 'FGC',
  bicing: 'Bicing',
}

/** Red de un tipo del backend ("metro", "BUS"...). null si la web no la conoce. */
export function parseTransportType(value: string | null | undefined): TransportType | null {
  const type = value?.trim().toLowerCase()
  if (!type) return null
  return (TRANSPORT_TYPES as readonly string[]).includes(type) ? (type as TransportType) : null
}

/** Red de un id con prefijo ("metro-L1", "METRO-ESP"). null si no tiene o no se conoce. */
export function transportTypeFromId(id: string | null | undefined): TransportType | null {
  if (!id || !id.includes('-')) return null
  return parseTransportType(id.slice(0, id.indexOf('-')))
}

/** Deja solo los elementos de redes conocidas (respuestas que mezclan redes). */
export function onlyKnownNetworks<T>(items: readonly T[], typeOf: (item: T) => string | null | undefined): T[] {
  return items.filter((item) => parseTransportType(typeOf(item)) !== null)
}

/** Color de línea del backend ("D9303D", "#D9303D" o vacío) listo para CSS. */
export function lineColor(color: string | null | undefined, fallback = '#757575'): string {
  const value = color?.trim()
  if (!value) return fallback
  const hex = value.startsWith('#') ? value.slice(1) : value
  return /^[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(hex) ? `#${hex}` : fallback
}
