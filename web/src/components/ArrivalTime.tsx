import { t } from '../i18n'
import { countdown, dataAge } from '../lib/time'

/** Una llegada como la app: "Llegando", "3 min 20 s" o "12:48h" (más la fecha si no es hoy). */
export function ArrivalTime({ arrivalSeconds, nowMs, showSeconds = true }: { arrivalSeconds: number; nowMs: number; showSeconds?: boolean }) {
  const value = countdown(arrivalSeconds, nowMs / 1000, showSeconds)
  switch (value.kind) {
    case 'arriving':
      return <span className="arrival arrival--now">{t.station.arriving}</span>
    case 'countdown':
      return (
        <span className={`arrival${value.minutes === 0 ? ' arrival--now' : ''}`}>
          {value.seconds === null
            ? t.station.countdownMin(value.minutes)
            : value.minutes === 0
              ? t.station.countdownSec(value.seconds)
              : t.station.countdownMinSec(value.minutes, value.seconds)}
        </span>
      )
    case 'clock':
      return (
        <span className="arrival">
          {t.station.clock(value.time)}
          {value.date && <span className="arrival__date">{value.date}</span>}
        </span>
      )
  }
}

/** "Actualizado hace 12 s", o el aviso de que el último refresco falló y los datos son de antes. */
export function FreshnessLabel({ updatedAtMs, failed, nowMs }: { updatedAtMs: number; failed: boolean; nowMs: number }) {
  if (!updatedAtMs) return null
  const age = dataAge(updatedAtMs, nowMs)
  const ageText = age.unit === 'seconds' ? t.station.seconds(age.value) : t.station.minutes(age.value)
  if (failed) {
    return (
      <p className="freshness freshness--stale" role="status">
        {t.station.staleData(ageText)}
      </p>
    )
  }
  return <p className="freshness">{age.justNow ? t.station.updatedNow : t.station.updatedAgo(ageText)}</p>
}
