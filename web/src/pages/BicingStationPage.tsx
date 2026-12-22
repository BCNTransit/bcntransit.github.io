import { useParams } from 'react-router'
import { useBicingStation } from '../api/queries'
import type { BicingStation } from '../api/types'
import { FreshnessLabel } from '../components/ArrivalTime'
import { ErrorState, LoadingState } from '../components/ErrorState'
import { useNow } from '../hooks/useNow'
import { t } from '../i18n'
import { describeError } from '../lib/errorMessages'
import { bicingNotice } from '../lib/search'

/** Estación de Bicing: bicis (mecánicas y eléctricas) y plazas libres, cada minuto. */
export default function BicingStationPage() {
  const stationId = useParams().stationId ?? ''
  const query = useBicingStation(stationId)
  const nowMs = useNow(5_000)

  if (query.isPending) return <LoadingState />
  if (query.isLoadingError) return <ErrorState error={query.error} fallbackTitle={t.bicing.title} onRetry={() => query.refetch()} />
  if (!query.data) return <ErrorState error={null} fallbackTitle={t.bicing.title} fallbackMessage={t.bicing.notFound} />

  return (
    <section className="page">
      <BicingDetail station={query.data} />
      <FreshnessLabel updatedAtMs={query.dataUpdatedAt} failed={query.isRefetchError} nowMs={nowMs} />
      {query.isRefetchError && <p className="freshness freshness--stale">{describeError(query.error).message}</p>}
    </section>
  )
}

function BicingDetail({ station }: { station: BicingStation }) {
  const mechanical = Math.max(0, station.mechanical_bikes ?? 0)
  const electrical = Math.max(0, station.electrical_bikes ?? 0)
  const docks = Math.max(0, station.slots ?? 0)
  const notice = bicingNotice(station)
  const inService = station.status === undefined || station.status === 1
  const address = [station.streetName, station.streetNumber && station.streetNumber !== 'S/N' ? station.streetNumber : null]
    .filter(Boolean)
    .join(', ')

  return (
    <>
      <header className="station-header">
        <p className="station-header__network">
          {(station.provider ?? t.bicing.title).toUpperCase()} · {inService ? t.bicing.inService : t.bicing.outOfService}
        </p>
        <h1 className="page__title page__title--compact">{address || t.bicing.title}</h1>
      </header>

      {notice && (
        <p className={`notice${notice === 'out-of-service' || notice.startsWith('no-') ? ' notice--error' : ''}`} role="status">
          {t.bicing.notices[notice]}
        </p>
      )}

      <div className="bicing-stats">
        <Stat label={t.bicing.bikes} value={mechanical + electrical} detail={`${t.bicing.mechanical} ${mechanical} · ${t.bicing.electrical} ${electrical}`} />
        <Stat label={t.bicing.freeDocks} value={docks} />
      </div>
    </>
  )
}

function Stat({ label, value, detail }: { label: string; value: number; detail?: string }) {
  return (
    <div className="stat">
      <span className="stat__value">{value}</span>
      <span className="stat__label">{label}</span>
      {detail && <span className="stat__detail">{detail}</span>}
    </div>
  )
}
