import { describe, expect, it } from 'vitest'
import type { Line, NetworkStation, StationSearchResult } from '../api/types'
import {
  boundsOf,
  buildNetworkData,
  decodePolyline,
  isMapNetwork,
  labelPriority,
  lineForStation,
  lineIdNeedle,
  lineIdsKey,
  nearbyConnections,
  pinnedPlaceOf,
  type MapStation,
  visibleTrips,
} from './map'

/** El ejemplo de la documentación de Google. */
const GOOGLE_EXAMPLE = '_p~iF~ps|U_ulLnnqC_mqNvxq`@'

const line = (over: Partial<Line>): Line => ({
  id: 'metro-1',
  code: '1',
  name: 'L1',
  transport_type: 'metro',
  color: 'CE1126',
  polyline_origin: GOOGLE_EXAMPLE,
  ...over,
})

const networkStation = (over: Partial<NetworkStation>): NetworkStation => ({
  physical_station_id: 'metro-104',
  name: 'Bon Pastor',
  latitude: 41.436,
  longitude: 2.205,
  line_ids: ['metro-94', 'metro-104'],
  ...over,
})

describe('Polilíneas', () => {
  it('decodifica a [lng, lat]', () => {
    expect(decodePolyline(GOOGLE_EXAMPLE)).toEqual([
      [-120.2, 38.5],
      [-120.95, 40.7],
      [-126.453, 43.252],
    ])
  })

  it('se queda con lo leído si la cadena viene cortada o rota', () => {
    expect(decodePolyline(GOOGLE_EXAMPLE.slice(0, 12))).toEqual([[-120.2, 38.5]])
    expect(decodePolyline('')).toEqual([])
    expect(decodePolyline('\u0001\u0002')).toEqual([])
  })
})

describe('Datos del mapa', () => {
  it('usa el trazado de ida, o el de vuelta si no hay; sin ninguno, la línea no tiene trazado', () => {
    const { lines } = buildNetworkData('metro', [
      line({}),
      line({ id: 'metro-2', polyline_origin: '', polyline_destination: GOOGLE_EXAMPLE }),
      line({ id: 'metro-3', polyline_origin: null, polyline_destination: null }),
    ], [])
    expect(lines.map((l) => l.path.length)).toEqual([3, 3, 0])
  })

  it('normaliza el color y pinta cada estación con el de su primera línea', () => {
    const data = buildNetworkData(
      'metro',
      [line({ id: 'metro-94', color: '#FB712B' }), line({ id: 'metro-104', color: '00A6D6' })],
      [networkStation({}), networkStation({ physical_station_id: 'metro-1', line_ids: [] })],
    )
    expect(data.lines.map((l) => l.color)).toEqual(['#FB712B', '#00A6D6'])
    expect(data.stations[0]).toMatchObject({ id: 'metro-104', network: 'metro', lng: 2.205, lat: 41.436, color: '#FB712B' })
    // Sin líneas: el color de la red
    expect(data.stations[1].color).toBe('#D62E2E')
  })

  it('descarta estaciones sin coordenadas', () => {
    const { stations } = buildNetworkData('tram', [], [networkStation({ latitude: Number.NaN })])
    expect(stations).toEqual([])
  })

  it('la clave de líneas no confunde metro-1 con metro-11', () => {
    const key = lineIdsKey(['metro-11', 'metro-5'])
    expect(key.includes(lineIdNeedle('metro-11'))).toBe(true)
    expect(key.includes(lineIdNeedle('metro-1'))).toBe(false)
  })

  it('los nombres de las correspondencias y del metro ganan', () => {
    expect(labelPriority({ network: 'metro', lineIds: ['a', 'b'] })).toBeLessThan(labelPriority({ network: 'tram', lineIds: ['a', 'b'] }))
    expect(labelPriority({ network: 'tram', lineIds: ['a', 'b'] })).toBeLessThan(labelPriority({ network: 'metro', lineIds: ['a'] }))
  })

  it('abre la ficha con la línea resaltada si pasa por la estación', () => {
    const station = { lineIds: ['metro-94', 'metro-104'] }
    expect(lineForStation(station, 'metro-104')).toBe('metro-104')
    expect(lineForStation(station, 'metro-1')).toBe('metro-94')
    expect(lineForStation({ lineIds: [] }, null)).toBeNull()
  })

  it('encuadra los puntos', () => {
    expect(boundsOf([[2, 41], [2.2, 41.5], [2.1, 41.2]])).toEqual([[2, 41], [2.2, 41.5]])
    expect(boundsOf([[2, 41]])).toBeNull()
    expect(boundsOf([[2, 41], [2, 41]])).toBeNull()
  })

  it('solo conoce las redes del mapa', () => {
    expect(isMapNetwork('rodalies')).toBe(true)
    expect(isMapNetwork('bus')).toBe(false)
    expect(isMapNetwork(null)).toBe(false)
  })
})

describe('Conexiones', () => {
  const at = (id: string, network: MapStation['network'], lat: number, lng: number): MapStation => ({
    id,
    network,
    name: id,
    lat,
    lng,
    lineIds: [],
    color: '#000',
  })
  const metro = at('metro-catalunya', 'metro', 41.3866, 2.1700)

  it('las estaciones de otras redes a menos de 250 m, de la más cercana a la más lejana', () => {
    const stations = [
      metro,
      at('metro-universitat', 'metro', 41.3866, 2.1705), // misma red: no
      at('rodalies-catalunya', 'rodalies', 41.3866, 2.1720), // ~170 m
      at('fgc-catalunya', 'fgc', 41.3868, 2.1702), // ~30 m
      at('fgc-provenca', 'fgc', 41.3925, 2.1590), // ~1,1 km
    ]
    expect(nearbyConnections(metro, stations).map((s) => s.id)).toEqual(['fgc-catalunya', 'rodalies-catalunya'])
  })
})

describe('Chincheta del buscador', () => {
  const result = (over: Partial<StationSearchResult>): StationSearchResult => ({
    physical_station_id: 'bus-2689',
    station_external_code: '2689',
    line_id: 'bus-216',
    station_name: 'Diagonal - Pg. de Gràcia ',
    line_name: 'H16',
    type: 'bus',
    provider: 'TMB',
    coordinates: [41.395, 2.16],
    ...over,
  })

  it('bus y Bicing van con chincheta, con su código de parada en bus', () => {
    expect(pinnedPlaceOf(result({}))).toEqual({
      id: 'bus-2689',
      network: 'bus',
      type: 'bus',
      name: 'Diagonal - Pg. de Gràcia',
      lng: 2.16,
      lat: 41.395,
      lineId: 'bus-216',
      code: '2689',
      provider: 'TMB',
    })
    expect(pinnedPlaceOf(result({ type: 'BICING', provider: 'AMBICI', physical_station_id: 'bicing-5' }))).toMatchObject({
      network: 'bicing',
      type: 'ambici',
      code: null,
    })
  })

  it('las redes del mapa no (se abren en él) y sin coordenadas tampoco', () => {
    expect(pinnedPlaceOf(result({ type: 'metro' }))).toBeNull()
    expect(pinnedPlaceOf(result({ coordinates: null }))).toBeNull()
  })
})

describe('Pasos del panel', () => {
  it('quita los ya pasados, deja un solo "Llegando" y como mucho dos', () => {
    const now = 1000
    const trips = [{ arrival_time: 900 }, { arrival_time: 980 }, { arrival_time: 1020 }, { arrival_time: 1200 }, { arrival_time: 1500 }]
    expect(visibleTrips(trips, now).map((t) => t.arrival_time)).toEqual([980, 1200])
  })
})
