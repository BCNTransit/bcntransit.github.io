import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useLine, useLineStations } from '../api/queries'
import { lineColor, transportTypeFromId, type LineNetwork } from '../api/transport'
import type { Line, Station } from '../api/types'
import { AlertList } from '../components/AlertList'
import { ErrorState, LoadingState } from '../components/ErrorState'
import { SwapIcon } from '../components/Icons'
import { LineBadge } from '../components/LineBadge'
import { t } from '../i18n'
import { canSwapDirection, directionHeadsign, routeLabel, stationsForDirection, visibleConnections, type LineDirection } from '../lib/lines'
import { linkTo } from '../routes'

/** Detalle de línea: sus paradas en orden ("el termómetro"), con sentido, enlaces y avisos. */
export default function LineDetailPage() {
  const lineId = useParams().lineId ?? ''
  const detected = transportTypeFromId(lineId)
  const network: LineNetwork | null = detected && detected !== 'bicing' ? detected : null

  const lineQuery = useLine(network, lineId)
  const stationsQuery = useLineStations(network, lineId)
  const line = lineQuery.data

  if (!network) return <ErrorState error={null} fallbackTitle={t.lines.errorTitle} fallbackMessage={t.lines.unknownNetwork} />
  if (lineQuery.isPending || stationsQuery.isPending) return <LoadingState />
  if (lineQuery.isError || stationsQuery.isError) {
    return (
      <ErrorState
        error={lineQuery.error ?? stationsQuery.error}
        fallbackTitle={t.lines.errorTitle}
        fallbackMessage={t.lines.errorMessage}
        onRetry={() => {
          void lineQuery.refetch()
          void stationsQuery.refetch()
        }}
      />
    )
  }
  if (!line) return <ErrorState error={null} fallbackTitle={t.lines.errorTitle} fallbackMessage={t.errors.notFound} />

  return <LineDetail key={line.id} line={line} network={network} stations={stationsQuery.data} />
}

function LineDetail({ line, network, stations }: { line: Line; network: LineNetwork; stations: Station[] }) {
  const [direction, setDirection] = useState<LineDirection>('forward')
  const shown = useMemo(() => stationsForDirection(stations, network, direction), [stations, network, direction])
  const color = lineColor(line.color)

  return (
    <section className="page">
      <Link to={linkTo.networkLines(network)} className="back-link">
        ← {t.lines.title}
      </Link>
      <header className="line-header">
        <LineBadge name={line.name} color={line.color} size="large" />
        <div>
          <h1 className="page__title page__title--compact">{routeLabel(line)}</h1>
          <p className="page__lead">{t.line.stopsCount(shown.length)}</p>
        </div>
      </header>

      <AlertList alerts={line.alerts ?? []} summary={t.line.alertsCount} />

      <div className="direction">
        <span>
          <span className="direction__label">{t.line.towards}</span> <strong>{directionHeadsign(line, direction, shown)}</strong>
        </span>
        {canSwapDirection(stations, network) && (
          <button
            type="button"
            className="icon-button icon-button--tonal"
            onClick={() => setDirection((d) => (d === 'forward' ? 'return' : 'forward'))}
            aria-label={t.line.swapDirection}
            title={t.line.swapDirection}
          >
            <SwapIcon size={20} />
          </button>
        )}
      </div>

      <ol className="stops" aria-label={t.line.stationsLabel} style={{ '--line-color': color } as React.CSSProperties}>
        {shown.map((station) => (
          <StopRow key={station.id} station={station} lineId={line.id} />
        ))}
      </ol>
    </section>
  )
}

function StopRow({ station, lineId }: { station: Station; lineId: string }) {
  const connections = visibleConnections(station)
  const notice = station.stop_notice
  return (
    <li className={`stop${notice ? ' stop--notice' : ''}`}>
      <Link to={linkTo.station(station.id, { lineId })} className="stop__link">
        <span className="stop__marker" aria-hidden="true" />
        <span className="stop__body">
          <span className="stop__name">
            {station.name}
            {station.has_alerts && (
              <span className="alert-dot alert-dot--inline" aria-label={t.station.alertsTitle}>
                !
              </span>
            )}
          </span>
          {notice && (
            <span className="stop__notice">
              {notice.status === 'CANCELLED' ? t.line.stopCancelled : t.line.stopMoved}
              {notice.alternative && ` · ${t.line.useAlternative(notice.alternative)}`}
            </span>
          )}
          {connections.length > 0 && (
            <span className="stop__connections" aria-label={t.line.connections}>
              {connections.map((c) => (
                <LineBadge key={c.id} name={c.name} color={c.color} size="small" />
              ))}
            </span>
          )}
        </span>
      </Link>
    </li>
  )
}
