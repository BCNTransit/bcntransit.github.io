import { describe, expect, it } from 'vitest'
import { countdown, dataAge } from './time'

// 2026-12-22 12:00:00 en Barcelona (UTC+1)
const NOW = Date.UTC(2026, 11, 22, 11, 0, 0) / 1000

describe('countdown', () => {
  it('a 40 s o menos dice que llega', () => {
    expect(countdown(NOW + 40, NOW)).toEqual({ kind: 'arriving' })
    expect(countdown(NOW - 10, NOW)).toEqual({ kind: 'arriving' })
  })

  it('hasta media hora cuenta minutos y segundos', () => {
    expect(countdown(NOW + 200, NOW)).toEqual({ kind: 'countdown', minutes: 3, seconds: 20 })
    expect(countdown(NOW + 30 * 60, NOW)).toEqual({ kind: 'countdown', minutes: 30, seconds: 0 })
  })

  it('sin segundos, menos de un minuto también es llegando', () => {
    expect(countdown(NOW + 50, NOW, false)).toEqual({ kind: 'arriving' })
    expect(countdown(NOW + 200, NOW, false)).toEqual({ kind: 'countdown', minutes: 3, seconds: null })
  })

  it('a más de media hora da la hora de Barcelona', () => {
    expect(countdown(NOW + 48 * 60, NOW)).toEqual({ kind: 'clock', time: '12:48', date: null })
  })

  it('otro día lleva también la fecha', () => {
    const result = countdown(NOW + 13 * 3600, NOW)
    expect(result.kind).toBe('clock')
    expect(result.kind === 'clock' && result.date).toBeTruthy()
  })
})

describe('dataAge', () => {
  it('menos de 10 s es ahora mismo', () => {
    expect(dataAge(1_000, 9_000)).toEqual({ unit: 'seconds', value: 8, justNow: true })
  })

  it('pasa a minutos al llegar al minuto', () => {
    expect(dataAge(0, 59_000)).toEqual({ unit: 'seconds', value: 59, justNow: false })
    expect(dataAge(0, 150_000)).toEqual({ unit: 'minutes', value: 2, justNow: false })
  })
})
