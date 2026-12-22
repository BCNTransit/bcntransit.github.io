import type { Alert } from '../api/types'
import { t } from '../i18n'

const dateFormat = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' })

function alertTitle(alert: Alert): string {
  const publication = alert.publications?.[0]
  return publication?.headerEs?.trim() || publication?.textEs?.trim().split('\n')[0] || alert.cause || t.station.alertsTitle
}

/**
 * Avisos: cada uno con el titular a la vista y el texto al desplegar. Con más de uno, todos juntos
 * bajo un resumen ("3 avisos") para no tapar lo importante de la pantalla.
 */
export function AlertList({ alerts, summary }: { alerts: readonly Alert[]; summary?: (count: number) => string }) {
  if (alerts.length === 0) return null
  if (alerts.length === 1) return <AlertItems alerts={alerts} />
  return (
    <details className="alert-group">
      <summary className="alert-group__summary">
        <span className="alert__icon" aria-hidden="true">!</span>
        <span>{(summary ?? t.station.alertsCollapsed)(alerts.length)}</span>
      </summary>
      <AlertItems alerts={alerts} />
    </details>
  )
}

function AlertItems({ alerts }: { alerts: readonly Alert[] }) {
  return (
    <section className="alerts" aria-label={t.station.alertsTitle}>
      {alerts.map((alert) => {
        const text = alert.publications?.[0]?.textEs?.trim()
        const end = alert.end_date ? new Date(alert.end_date) : null
        return (
          <details key={alert.id} className="alert">
            <summary className="alert__summary">
              <span className="alert__icon" aria-hidden="true">!</span>
              <span>{alertTitle(alert)}</span>
            </summary>
            {text && <p className="alert__text">{text}</p>}
            {end && !Number.isNaN(end.getTime()) && end.getFullYear() < 2100 && (
              <p className="alert__meta">{t.station.alertUntil(dateFormat.format(end))}</p>
            )}
          </details>
        )
      })}
    </section>
  )
}
