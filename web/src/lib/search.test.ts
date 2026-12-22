import { describe, expect, it } from 'vitest'
import type { BicingStation, NearbyStation, StationSearchResult } from '../api/types'
import { bicingNotice, formatDistance, nearbyDepartures, otherNearbyLines, searchableQuery, visibleStopCode } from './search'

describe('searchableQuery', () => {
  it('pide al menos dos letras y quita los espacios', () => {
    expect(searchableQuery(' d ')).toBeNull()
    expect(searchableQuery(' di ')).toBe('di')
  })
})

describe('formatDistance', () => {
  it('metros por debajo del kilómetro y kilómetros con un decimal', () => {
    expect(formatDistance(0.3504)).toBe('350 m')
    expect(formatDistance(1.25)).toMatch(/^1,[23] km$/)
  })
})

describe('visibleStopCode', () => {
  const result = (type: string, code: string) => ({ type, station_external_code: code }) as StationSearchResult
  it('solo en bus', () => {
    expect(visibleStopCode(result('bus', '1797'))).toBe('1797')
    expect(visibleStopCode(result('metro', '126'))).toBeNull()
  })
})

describe('Cerca de ti', () => {
  const station: NearbyStation = {
    type: 'metro',
    station_name: 'Catalunya',
    physical_station_id: 'metro-84',
    coordinates: [41.38, 2.17],
    distance_km: 0.1,
    lines: [
      { id: 'metro-1', name: 'L1' },
      { id: 'metro-3', name: 'L3' },
    ],
    next_departures: [
      { line_name: 'L1', line_id: 'metro-1', destination: 'Fondo', next_trips: [{ arrival_time: 900 }, { arrival_time: 1100 }] },
      { line_name: 'L1', line_id: 'metro-1', destination: 'Bellvitge', next_trips: [{ arrival_time: 980 }] },
    ],
  }

  it('la primera salida visible de cada destino, sin las ya pasadas', () => {
    const departures = nearbyDepartures(station, 1000)
    expect(departures.map((d) => [d.route.destination, d.trip.arrival_time])).toEqual([
      ['Fondo', 1100],
      ['Bellvitge', 980],
    ])
  })

  it('las líneas sin salida se nombran aparte', () => {
    expect(otherNearbyLines(station, nearbyDepartures(station, 1000)).map((l) => l.name)).toEqual(['L3'])
  })
})

describe('bicingNotice', () => {
  const bicing = (fields: Partial<BicingStation>): BicingStation => ({
    id: '1',
    latitude: 0,
    longitude: 0,
    status: 1,
    mechanical_bikes: 5,
    electrical_bikes: 5,
    slots: 10,
    ...fields,
  })

  it('elige el aviso más grave', () => {
    expect(bicingNotice(bicing({ status: 0, mechanical_bikes: 0, electrical_bikes: 0 }))).toBe('out-of-service')
    expect(bicingNotice(bicing({ mechanical_bikes: 0, electrical_bikes: 0, slots: 0 }))).toBe('no-bikes')
    expect(bicingNotice(bicing({ slots: 0 }))).toBe('no-docks')
    expect(bicingNotice(bicing({ mechanical_bikes: 1, electrical_bikes: 1 }))).toBe('few-bikes')
    expect(bicingNotice(bicing({ slots: 2 }))).toBe('few-docks')
    expect(bicingNotice(bicing({}))).toBeNull()
  })
})
