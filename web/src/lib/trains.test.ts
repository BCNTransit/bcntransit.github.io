import { describe, expect, it } from 'vitest'
import type { LineRoute, NextTrip, Station } from '../api/types'
import { estimateTrains, trainStationsInOrder, type TrainStation } from './trains'

const NOW = 1_800_000_000

/** Cuatro estaciones en línea recta hacia el norte, a ~1,1 km. */
const STATIONS: TrainStation[] = [0, 1, 2, 3].map((i) => ({ id: `s${i}`, name: `Estación ${i}`, lng: 2.15, lat: 41.38 + i * 0.01 }))
const PATH = STATIONS.map((s) => [s.lng, s.lat] as [number, number])

const trip = (id: string | number | null, inSeconds: number): NextTrip => ({ id: id as string, arrival_time: NOW + inSeconds, is_real_time: true })
const route = (destination: string, direction: 0 | 1, trips: NextTrip[]): LineRoute => ({
  route_id: destination,
  line_type: 'metro',
  line_name: 'L1',
  destination,
  direction,
  next_trips: trips,
})

const estimate = (routesByStation: Record<string, LineRoute[]>, path = PATH) =>
  estimateTrains({ network: 'metro', stations: STATIONS, routesByStation, path, nowSeconds: NOW })

describe('trainStationsInOrder', () => {
  it('ordena por order y quita repetidas y sin coordenadas', () => {
    const station = (id: string, order: number, latitude = 41.4): Station => ({
      id,
      code: id,
      name: id,
      latitude,
      longitude: 2.1,
      transport_type: 'rodalies',
      order,
    })
    const result = trainStationsInOrder([station('b', 2), station('a', 1), station('b', 3), station('x', 4, Number.NaN)])
    expect(result.map((s) => s.id)).toEqual(['a', 'b'])
  })
})

describe('estimateTrains', () => {
  it('sitúa el tren entre la estación anterior y la próxima según lo que le falta', () => {
    // El viaje 7 llega a s2 en 60 s y a s3 en 180 s: tramo de 120 s, va por la mitad entre s1 y s2
    const [train] = estimate({
      s2: [route('Final', 0, [trip('7', 60)])],
      s3: [route('Final', 0, [trip('7', 180)])],
    })
    expect(train).toMatchObject({ id: '7', nextStationId: 's2', destination: 'Final', atStation: false })
    expect(train.lat).toBeCloseTo(41.395, 3)
    expect(train.bearing).toBeCloseTo(0, 0)
  })

  it('el sentido sale de los horarios, no del campo direction', () => {
    // Hacia el principio de la lista (direction 0 aquí no quiere decir "hacia el final")
    const [train] = estimate({
      s1: [route('Inicio', 0, [trip('9', 60)])],
      s0: [route('Inicio', 0, [trip('9', 180)])],
    })
    expect(train.nextStationId).toBe('s1')
    expect(train.lat).toBeCloseTo(41.395, 3)
    expect(train.bearing).toBeCloseTo(180, 0)
  })

  it('con un solo avistamiento usa el sentido de otros viajes de la misma ruta', () => {
    const [lone] = estimate({
      s2: [route('Final', 0, [trip('2', 45)])],
      s3: [route('Final', 0, [trip('3', 20), trip('2', 165)])],
    }).filter((train) => train.id === '3')
    // El 3 solo se ve en s3; el 2 dice que la ruta va hacia el final: viene de s2
    expect(lone.nextStationId).toBe('s3')
    expect(lone.lat).toBeGreaterThan(41.4)
    expect(lone.lat).toBeLessThan(41.41)
  })

  it('el mismo viaje que da la vuelta en cabecera sale una vez, hacia su próxima estación', () => {
    const trains = estimate({
      s1: [route('Inicio', 1, [trip('5', 20)])],
      s0: [route('Final', 0, [trip('5', 300)])],
    })
    expect(trains).toHaveLength(1)
    expect(trains[0].nextStationId).toBe('s1')
  })

  it('ignora viajes sin id (solo horario) y los que ya pasaron', () => {
    expect(
      estimate({
        s1: [route('Final', 0, [trip('', 60), trip(null, 90), trip('4', -120)])],
        s2: [route('Final', 0, [trip('', 180)])],
      }),
    ).toEqual([])
  })

  it('acepta ids numéricos (Rodalies)', () => {
    const trains = estimate({ s2: [route('Final', 0, [trip(77554, 60)])], s3: [route('Final', 0, [trip(77554, 180)])] })
    expect(trains.map((train) => train.id)).toEqual(['77554'])
  })

  it('un tren recién llegado está en la estación', () => {
    const [train] = estimate({ s2: [route('Final', 0, [trip('7', -10)])], s3: [route('Final', 0, [trip('7', 110)])] })
    expect(train.atStation).toBe(true)
    expect(train.lat).toBeCloseTo(41.4, 4)
  })

  it('en cabecera de salida solo se enseña si sale pronto', () => {
    // Sale de s0 hacia el final: no hay estación anterior
    expect(estimate({ s0: [route('Final', 0, [trip('8', 60)])], s1: [route('Final', 0, [trip('8', 150)])] })).toHaveLength(1)
    expect(estimate({ s0: [route('Final', 0, [trip('8', 600)])], s1: [route('Final', 0, [trip('8', 690)])] })).toHaveLength(0)
  })

  it('descarta un tren al que le falta mucho más que un tramo: no se sabe dónde está', () => {
    expect(estimate({ s2: [route('Final', 0, [trip('7', 5400)])], s3: [route('Final', 0, [trip('7', 5520)])] })).toEqual([])
  })

  it('sin trazado va en línea recta entre estaciones', () => {
    const [train] = estimate({ s2: [route('Final', 0, [trip('7', 60)])], s3: [route('Final', 0, [trip('7', 180)])] }, [])
    expect(train.lat).toBeCloseTo(41.395, 3)
  })
})
