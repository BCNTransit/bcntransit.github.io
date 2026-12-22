/**
 * Tipos de estación que la web distingue con un icono propio: las redes y, aparte, AMBici (llega
 * como Bicing con otro proveedor). Los usan los resultados de Buscar y `NetworkIcon`.
 */
import { parseTransportType, TRANSPORT_COLORS, TRANSPORT_NAMES } from '../api/transport'
import type { NearbyStation } from '../api/types'

export const STATION_TYPES = ['metro', 'bus', 'tram', 'rodalies', 'fgc', 'bicing', 'ambici'] as const
export type StationType = (typeof STATION_TYPES)[number]

/** Son nombres propios: no se traducen. */
export const STATION_TYPE_NAMES: Record<StationType, string> = {
  ...TRANSPORT_NAMES,
  ambici: 'AMBici',
}

export const STATION_TYPE_COLORS: Record<StationType, string> = {
  ...TRANSPORT_COLORS,
  ambici: '#20385D',
}

/** Lo que va dentro del icono de cada red. */
export const STATION_TYPE_INITIALS: Record<StationType, string> = {
  metro: 'M',
  bus: 'B',
  tram: 'T',
  rodalies: 'R',
  fgc: 'FGC',
  bicing: 'Bi',
  ambici: 'AMB',
}

/**
 * Tipo de una estación, o null si es de una red que la web no conoce (se ignora). AMBici llega
 * como `type: "BICING"` con `provider: "AMBICI"`.
 */
export function stationTypeOf(station: Pick<NearbyStation, 'type' | 'provider'>): StationType | null {
  const type = station.type?.toLowerCase()
  if (type === 'bicing' || type === 'ambici') {
    return type === 'ambici' || station.provider?.toLowerCase() === 'ambici' ? 'ambici' : 'bicing'
  }
  return parseTransportType(station.type)
}
