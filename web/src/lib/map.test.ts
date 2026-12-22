import { describe, expect, it } from 'vitest'
import type { NearbyStation } from '../api/types'
import {
  circleRing,
  distanceMeters,
  isTooFarOut,
  isVisible,
  mapFilterTypeOf,
  nearbyBikes,
  radiusExpansionsFrom,
  shouldSearch,
  stationKey,
  visibleTrips,
} from './map'

const station = (over: Partial<NearbyStation>): NearbyStation => ({
  type: 'metro',
  station_name: 'Catalunya',
  physical_station_id: 'metro-84',
  coordinates: [41.387, 2.17],
  distance_km: 0.1,
  ...over,
})

describe('Filtros del mapa', () => {
  it('distingue Bicing de AMBici e ignora las redes desconocidas', () => {
    expect(mapFilterTypeOf({ type: 'BICING', provider: 'BICING' })).toBe('bicing')
    expect(mapFilterTypeOf({ type: 'BICING', provider: 'AMBICI' })).toBe('ambici')
    expect(mapFilterTypeOf({ type: 'bus' })).toBe('bus')
    expect(mapFilterTypeOf({ type: 'interurbano' })).toBeNull()
    expect(mapFilterTypeOf({ type: 'ferry' })).toBeNull()
  })

  it('oculta las redes desactivadas y las desconocidas', () => {
    const hidden = new Set(['bus'] as const)
    expect(isVisible(station({ type: 'metro' }), hidden)).toBe(true)
    expect(isVisible(station({ type: 'bus' }), hidden)).toBe(false)
    expect(isVisible(station({ type: 'interurbano' }), hidden)).toBe(false)
  })

  it('la clave separa operadores con el mismo id', () => {
    expect(stationKey({ type: 'BICING', provider: 'AMBICI', physical_station_id: '5' })).not.toBe(
      stationKey({ type: 'BICING', provider: 'BICING', physical_station_id: '5' }),
    )
  })

  it('cuenta bicis mecánicas y eléctricas', () => {
    expect(nearbyBikes({ mechanical: 3, electrical: 4 })).toBe(7)
    expect(nearbyBikes({ mechanical: null, electrical: undefined })).toBe(0)
  })
})

describe('Radio y búsqueda automática', () => {
  it('amplía el radio por pasos', () => {
    expect(radiusExpansionsFrom(0.5)).toEqual([1, 2])
    expect(radiusExpansionsFrom(1)).toEqual([2])
    expect(radiusExpansionsFrom(2)).toEqual([])
  })

  it('no busca con el mapa demasiado alejado', () => {
    expect(isTooFarOut(0.5, 41.39, 15)).toBe(false)
    expect(isTooFarOut(0.5, 41.39, 9)).toBe(true)
    expect(shouldSearch(null, 0.5, 41.39, 9)).toBe(false)
  })

  it('busca la primera vez y al moverse más de un 20 % del radio', () => {
    expect(shouldSearch(null, 0.5, 41.39, 15)).toBe(true)
    expect(shouldSearch(50, 0.5, 41.39, 15)).toBe(false)
    expect(shouldSearch(150, 0.5, 41.39, 15)).toBe(true)
  })

  it('mide distancias y dibuja el círculo a esa distancia', () => {
    const catalunya = { lat: 41.387, lon: 2.17 }
    const sants = { lat: 41.3792, lon: 2.1404 }
    expect(distanceMeters(catalunya, sants)).toBeGreaterThan(2400)
    expect(distanceMeters(catalunya, sants)).toBeLessThan(2700)

    const ring = circleRing(catalunya, 500, 8)
    expect(ring).toHaveLength(9)
    expect(ring[0]).toEqual(ring[8])
    for (const [lon, lat] of ring) expect(distanceMeters(catalunya, { lat, lon })).toBeCloseTo(500, 0)
  })
})

describe('Pasos del detalle', () => {
  it('quita los ya pasados, deja un solo "Llegando" y como mucho dos', () => {
    const now = 1000
    const trips = [{ arrival_time: 900 }, { arrival_time: 980 }, { arrival_time: 1020 }, { arrival_time: 1200 }, { arrival_time: 1500 }]
    expect(visibleTrips(trips, now).map((t) => t.arrival_time)).toEqual([980, 1200])
  })
})
