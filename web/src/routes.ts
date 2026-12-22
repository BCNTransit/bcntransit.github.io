/**
 * Rutas de la web. Van tras la almohadilla (`/web/#/lineas`) porque GitHub Pages no reescribe
 * rutas: cualquier otra URL bajo /web/ daría 404.
 */
import type { LineNetwork } from './api/transport'

export const paths = {
  map: '/',
  lines: '/lineas',
  search: '/buscar',
  planner: '/planificar',
} as const

/** Patrones de React Router. */
export const patterns = {
  networkLines: '/lineas/:network',
  line: '/linea/:lineId',
  station: '/estacion/:stationId',
  bicing: '/bicing/:stationId',
} as const

const enc = encodeURIComponent

export const linkTo = {
  networkLines: (network: LineNetwork) => `/lineas/${network}`,
  line: (lineId: string) => `/linea/${enc(lineId)}`,
  /**
   * Ficha de estación. `stationId` es el id físico ("metro-82"). La estación se carga desde las
   * paradas de `lineId` o, si no se conoce la línea, por su código (`/stations/{code}`).
   */
  station: (stationId: string, { lineId, code }: { lineId?: string | null; code?: string | null } = {}) => {
    const params = new URLSearchParams()
    if (lineId) params.set('linea', lineId)
    if (code) params.set('codigo', code)
    const search = params.toString()
    return `/estacion/${enc(stationId)}${search ? `?${search}` : ''}`
  },
  /** Estación de Bicing; acepta el id con prefijo ("bicing-62") o sin él. */
  bicing: (stationId: string) => `/bicing/${enc(stationId)}`,
  /** Buscar, con el texto en la URL para poder volver atrás sin perderlo. */
  search: (query: string) => (query ? `/buscar?q=${enc(query)}` : '/buscar'),
}
