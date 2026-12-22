import { describe, expect, it } from 'vitest'
import type { Alert, Line, LineRoute, Station } from '../api/types'
import {
  canSwapDirection,
  compareLineNames,
  directionHeadsign,
  groupBusLines,
  routeLabel,
  searchLines,
  stationLineOptions,
  stationsForDirection,
  visibleAlerts,
  visibleConnections,
  visibleRoutes,
} from './lines'

const line = (fields: Partial<Line> & { id: string; name: string }): Line => ({
  code: fields.name,
  transport_type: fields.id.split('-')[0],
  ...fields,
})

const station = (fields: Partial<Station> & { id: string; name: string }): Station => ({
  code: fields.id,
  latitude: 41.38,
  longitude: 2.17,
  transport_type: fields.id.split('-')[0],
  ...fields,
})

describe('routeLabel', () => {
  it('une origen y destino si son distintos', () => {
    expect(routeLabel(line({ id: 'metro-1', name: 'L1', origin: 'Hospital de Bellvitge', destination: 'Fondo' }))).toBe(
      'Hospital de Bellvitge → Fondo',
    )
  })

  it('en las circulares usa la descripción o el nombre', () => {
    expect(routeLabel(line({ id: 'bus-1', name: 'V1', origin: 'Pl. X', destination: 'pl. x', description: 'Circular' }))).toBe('Circular')
    expect(routeLabel(line({ id: 'bus-2', name: '120', origin: '', destination: '' }))).toBe('120')
  })
})

describe('compareLineNames', () => {
  it('ordena de forma natural', () => {
    expect(['R11', 'R2 Nord', 'R2', 'R1'].sort(compareLineNames)).toEqual(['R1', 'R2', 'R2 Nord', 'R11'])
  })
})

describe('groupBusLines', () => {
  it('agrupa sin reordenar y manda las líneas sin grupo a OTHER', () => {
    const groups = groupBusLines([
      line({ id: 'bus-H2', name: 'H2', group_id: 'ORTHOGONAL_H' }),
      line({ id: 'bus-V3', name: 'V3', group_id: 'ORTHOGONAL_V' }),
      line({ id: 'bus-H4', name: 'H4', group_id: 'ORTHOGONAL_H' }),
      line({ id: 'bus-X', name: 'X', group_id: null }),
    ])
    expect(groups.map((g) => [g.id, g.lines.map((l) => l.name)])).toEqual([
      ['ORTHOGONAL_H', ['H2', 'H4']],
      ['ORTHOGONAL_V', ['V3']],
      ['OTHER', ['X']],
    ])
  })
})

describe('searchLines', () => {
  const lines = [
    line({ id: 'bus-V15', name: 'V15', origin: 'Barceloneta', destination: 'Ciutat Sanitària' }),
    line({ id: 'bus-V1', name: 'V1', origin: 'Plaça Espanya', destination: 'Bon Pastor' }),
    line({ id: 'bus-115', name: '115' }),
  ]

  it('primero el nombre exacto, luego el que empieza y el que contiene', () => {
    expect(searchLines(lines, 'v1').map((l) => l.name)).toEqual(['V1', 'V15'])
    expect(searchLines(lines, '1').map((l) => l.name)).toEqual(['115', 'V15', 'V1'])
  })

  it('busca también en el recorrido sin acentos', () => {
    expect(searchLines(lines, 'placa').map((l) => l.name)).toEqual(['V1'])
  })

  it('sin texto no devuelve nada', () => {
    expect(searchLines(lines, '  ')).toEqual([])
  })
})

describe('stationsForDirection', () => {
  const metro = [station({ id: 'metro-1', name: 'A' }), station({ id: 'metro-2', name: 'B' }), station({ id: 'metro-3', name: 'C' })]

  it('fuera del bus, la vuelta es la ida al revés', () => {
    expect(stationsForDirection(metro, 'metro', 'forward').map((s) => s.name)).toEqual(['A', 'B', 'C'])
    expect(stationsForDirection(metro, 'metro', 'return').map((s) => s.name)).toEqual(['C', 'B', 'A'])
    expect(canSwapDirection(metro, 'metro')).toBe(true)
  })

  it('en bus cada sentido tiene sus paradas y la ida es la 1', () => {
    const bus = [
      station({ id: 'bus-1', name: 'Ida 1', direction: 1 }),
      station({ id: 'bus-2', name: 'Vuelta 1', direction: 0 }),
      station({ id: 'bus-3', name: 'Ida 2', direction: 1 }),
    ]
    expect(stationsForDirection(bus, 'bus', 'forward').map((s) => s.name)).toEqual(['Ida 1', 'Ida 2'])
    expect(stationsForDirection(bus, 'bus', 'return').map((s) => s.name)).toEqual(['Vuelta 1'])
  })

  it('un bus con un solo sentido no se puede girar', () => {
    const circular = [station({ id: 'bus-1', name: 'A', direction: 0 }), station({ id: 'bus-2', name: 'B', direction: 0 })]
    expect(stationsForDirection(circular, 'bus', 'forward')).toHaveLength(2)
    expect(canSwapDirection(circular, 'bus')).toBe(false)
  })
})

describe('directionHeadsign', () => {
  it('usa el destino de la línea o, en circulares, la última parada', () => {
    const l1 = line({ id: 'metro-1', name: 'L1', origin: 'Bellvitge', destination: 'Fondo' })
    expect(directionHeadsign(l1, 'forward', [])).toBe('Fondo')
    expect(directionHeadsign(l1, 'return', [])).toBe('Bellvitge')
    const circular = line({ id: 'bus-1', name: 'V1', origin: 'X', destination: 'X' })
    expect(directionHeadsign(circular, 'forward', [station({ id: 'bus-9', name: 'Última' })])).toBe('Última')
  })
})

describe('visibleConnections', () => {
  it('deja las del mismo modo y las de raíl, sin la propia línea, ni bus de otros modos, ni redes desconocidas', () => {
    const s = station({
      id: 'metro-28',
      name: 'Diagonal',
      line_name: 'L5',
      connections: [
        line({ id: 'bus-7', name: '7' }),
        line({ id: 'fgc-L6', name: 'L6' }),
        line({ id: 'metro-3', name: 'L3' }),
        line({ id: 'metro-5', name: 'L5' }),
        line({ id: 'interurbano-e4', name: 'e4' }),
      ],
    })
    expect(visibleConnections(s).map((l) => l.id)).toEqual(['metro-3', 'fgc-L6'])
  })
})

describe('stationLineOptions', () => {
  it('junta la línea y sus enlaces de la misma red en orden natural', () => {
    const s = station({
      id: 'metro-10',
      name: 'Sants',
      line_id: 'metro-5',
      line_name: 'L5',
      connections: [line({ id: 'metro-3', name: 'L3' }), line({ id: 'rodalies-R2', name: 'R2' }), line({ id: 'unknown-x', name: 'L9', transport_type: 'metro' })],
    })
    expect(stationLineOptions(s, 'metro').map((o) => o.name)).toEqual(['L3', 'L5'])
  })

  it('en bus o con una sola línea no hay filtro', () => {
    expect(stationLineOptions(station({ id: 'bus-1', name: 'P', line_id: 'bus-V15', connections: [line({ id: 'bus-7', name: '7' })] }), 'bus')).toEqual([])
    expect(stationLineOptions(station({ id: 'metro-1', name: 'A', line_id: 'metro-1', line_name: 'L1' }), 'metro')).toEqual([])
  })
})

describe('visibleRoutes', () => {
  const route = (lineId: string, lineType: string, times: number[]): LineRoute => ({
    route_id: lineId,
    line_type: lineType,
    line_name: lineId,
    line_id: lineId,
    destination: 'X',
    next_trips: times.map((t, i) => ({ id: String(i), arrival_time: t })),
  })

  it('quita lo ya pasado y las redes desconocidas, filtra y ordena por la más inminente', () => {
    const routes = [route('metro-3', 'metro', [980, 1500]), route('metro-5', 'metro', [100, 1200]), route('x-1', 'hyperloop', [1000])]
    const visible = visibleRoutes(routes, null, 1000)
    expect(visible.map((r) => r.line_id)).toEqual(['metro-3', 'metro-5'])
    expect(visible[1].next_trips.map((t) => t.arrival_time)).toEqual([1200])
    expect(visibleRoutes(routes, 'metro-5', 1000).map((r) => r.line_id)).toEqual(['metro-5'])
  })
})

describe('visibleAlerts', () => {
  const alert = (id: string, lineId?: string): Alert => ({
    id,
    transport_type: 'metro',
    affected_entities: lineId ? [{ line_id: lineId, line_name: lineId }] : [{ station_name: 'Sants' }],
  })

  it('con una línea elegida deja las suyas y las generales', () => {
    const alerts = [alert('a', 'metro-3'), alert('b', 'metro-5'), alert('c')]
    expect(visibleAlerts(alerts, { id: 'metro-3', name: 'L3' }).map((a) => a.id)).toEqual(['a', 'c'])
    expect(visibleAlerts(alerts, null)).toHaveLength(3)
  })
})
