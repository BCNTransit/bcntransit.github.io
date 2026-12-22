/**
 * Formato de las llegadas, como `ArrivalCountdown.kt` de la app:
 * - hasta 40 s: "Llegando";
 * - hasta media hora: cuenta atrás ("3 min 20 s", o "3 min" sin segundos);
 * - más de media hora: la hora ("12:48h"), y la fecha si no es hoy. Con un tren a más de media hora
 *   ya no se decide si correr, se planifica.
 */
export const ARRIVING_SECONDS = 40
export const SHOW_CLOCK_ABOVE_SECONDS = 30 * 60

export type Countdown =
  | { kind: 'arriving' }
  | { kind: 'countdown'; minutes: number; seconds: number | null }
  | { kind: 'clock'; time: string; date: string | null }

const TIME_ZONE = 'Europe/Madrid'

const timeFormat = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE })
const dateFormat = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: TIME_ZONE })
const dayKeyFormat = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TIME_ZONE })

/** [arrivalSeconds] y [nowSeconds] en epoch de segundos. */
export function countdown(arrivalSeconds: number, nowSeconds: number, showSeconds = true): Countdown {
  const diff = Math.floor(arrivalSeconds - nowSeconds)
  if (diff > SHOW_CLOCK_ABOVE_SECONDS) {
    const arrival = new Date(arrivalSeconds * 1000)
    const sameDay = dayKeyFormat.format(arrival) === dayKeyFormat.format(new Date(nowSeconds * 1000))
    return { kind: 'clock', time: timeFormat.format(arrival), date: sameDay ? null : dateFormat.format(arrival) }
  }
  if (diff <= ARRIVING_SECONDS) return { kind: 'arriving' }
  const minutes = Math.floor(diff / 60)
  if (!showSeconds) return minutes === 0 ? { kind: 'arriving' } : { kind: 'countdown', minutes, seconds: null }
  return { kind: 'countdown', minutes, seconds: diff % 60 }
}

/** Hora "HH:MM" en Barcelona de un epoch en segundos. */
export function clockTime(epochSeconds: number): string {
  return timeFormat.format(new Date(epochSeconds * 1000))
}

/** Edad de unos datos: segundos hasta el minuto, luego minutos (`StationFreshness.kt`). */
export type DataAge = { unit: 'seconds' | 'minutes'; value: number; justNow: boolean }

export function dataAge(updatedAtMs: number, nowMs: number): DataAge {
  const seconds = Math.max(0, Math.floor((nowMs - updatedAtMs) / 1000))
  return seconds < 60
    ? { unit: 'seconds', value: seconds, justNow: seconds < 10 }
    : { unit: 'minutes', value: Math.floor(seconds / 60), justNow: false }
}
