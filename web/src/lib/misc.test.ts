import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/errors'
import { refreshIntervalAfter } from '../api/queries'
import { textColorOn } from './color'
import { describeError } from './errorMessages'

describe('refreshIntervalAfter', () => {
  it('sin error refresca a su ritmo', () => {
    expect(refreshIntervalAfter(null, 20_000)).toBe(20_000)
    expect(refreshIntervalAfter(new ApiError('network', 'x'), 20_000)).toBe(20_000)
  })

  it('tras un 429 espera lo que diga Retry-After, o un minuto', () => {
    expect(refreshIntervalAfter(new ApiError('rate-limited', 'x', { retryAfterSeconds: 45 }), 20_000)).toBe(45_000)
    expect(refreshIntervalAfter(new ApiError('rate-limited', 'x'), 20_000)).toBe(60_000)
    expect(refreshIntervalAfter(new ApiError('rate-limited', 'x', { retryAfterSeconds: 5 }), 20_000)).toBe(20_000)
  })
})

describe('describeError', () => {
  it('un 429 no ofrece reintentar y dice cuánto esperar', () => {
    const result = describeError(new ApiError('rate-limited', 'x', { retryAfterSeconds: 90 }))
    expect(result.canRetry).toBe(false)
    expect(result.message).toContain('2 minutos')
  })

  it('un error de red (o un 500 sin CORS) se puede reintentar', () => {
    expect(describeError(new ApiError('network', 'x')).canRetry).toBe(true)
  })
})

describe('textColorOn', () => {
  it('texto oscuro sobre colores claros y blanco sobre oscuros', () => {
    expect(textColorOn('#FFDD00')).toBe('#1c1b1f')
    expect(textColorOn('#CE1126')).toBe('#ffffff')
    expect(textColorOn('#005A97')).toBe('#ffffff')
  })
})
