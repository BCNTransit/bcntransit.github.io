import { describe, expect, it } from 'vitest'
import { buildUrl } from './client'
import { ApiError, parseRetryAfter, shouldRetry } from './errors'
import { lineColor, onlyKnownNetworks, parseTransportType, transportTypeFromId } from './transport'

describe('parseTransportType', () => {
  it('acepta mayúsculas y espacios ("BICING" llega así en /search)', () => {
    expect(parseTransportType(' BICING ')).toBe('bicing')
    expect(parseTransportType('metro')).toBe('metro')
  })

  it('una red desconocida o vacía es null, nunca un error', () => {
    expect(parseTransportType('interurbano')).toBeNull()
    expect(parseTransportType('')).toBeNull()
    expect(parseTransportType(undefined)).toBeNull()
  })

  it('saca la red del prefijo de un id', () => {
    expect(transportTypeFromId('rodalies-R2 Nord')).toBe('rodalies')
    expect(transportTypeFromId('interurbano-L0119')).toBeNull()
    expect(transportTypeFromId('sinprefijo')).toBeNull()
  })

  it('filtra los elementos de redes desconocidas', () => {
    const items = [{ type: 'metro' }, { type: 'interurbano' }, { type: 'BICING' }]
    expect(onlyKnownNetworks(items, (i) => i.type)).toEqual([{ type: 'metro' }, { type: 'BICING' }])
  })
})

describe('lineColor', () => {
  it('admite el color con o sin almohadilla y cae al de reserva si no es válido', () => {
    expect(lineColor('CE1126')).toBe('#CE1126')
    expect(lineColor('#0062a1')).toBe('#0062a1')
    expect(lineColor('', '#000')).toBe('#000')
    expect(lineColor('rojo', '#000')).toBe('#000')
  })
})

describe('errores', () => {
  it('Retry-After en segundos o como fecha', () => {
    expect(parseRetryAfter('30')).toBe(30)
    expect(parseRetryAfter(new Date(10_000 + 5_000).toUTCString(), 10_000)).toBe(5)
    expect(parseRetryAfter(null)).toBeNull()
  })

  it('solo reintenta una vez los errores de red, nunca un 429', () => {
    expect(shouldRetry(0, new ApiError('network', 'x'))).toBe(true)
    expect(shouldRetry(1, new ApiError('network', 'x'))).toBe(false)
    expect(shouldRetry(0, new ApiError('rate-limited', 'x', { status: 429 }))).toBe(false)
    expect(shouldRetry(0, new ApiError('not-found', 'x', { status: 404 }))).toBe(false)
  })
})

describe('buildUrl', () => {
  it('omite parámetros vacíos y codifica el resto', () => {
    expect(buildUrl('/results/search', { name: 'Pl. Catalunya & co', lat: undefined, group_stations: true }, 'https://api.test')).toBe(
      'https://api.test/api/results/search?name=Pl.+Catalunya+%26+co&group_stations=true',
    )
  })
})
