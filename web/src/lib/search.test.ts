import { describe, expect, it } from 'vitest'
import type { BicingStation, StationSearchResult } from '../api/types'
import { bicingNotice, formatDistance, searchableQuery, visibleStopCode } from './search'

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
