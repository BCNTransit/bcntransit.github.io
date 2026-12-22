import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useLineStations, useStationAlerts, useStationByCode, useStationRoutes } from '../api/queries'
import { TRANSPORT_NAMES, transportTypeFromId, type LineNetwork } from '../api/transport'
import type { LineRoute, NextTrip, Station } from '../api/types'
import { AlertList } from '../components/AlertList'
import { ArrivalTime, FreshnessLabel } from '../components/ArrivalTime'
import { ErrorState, LoadingState } from '../components/ErrorState'
import { describeError } from '../lib/errorMessages'
import { LineBadge } from '../components/LineBadge'
import { useNow } from '../hooks/useNow'
import { t } from '../i18n'
import { stationLineOptions, visibleAlerts, visibleRoutes } from '../lib/lines'
import { linkTo } from '../routes'

/** Próximas salidas que se enseñan de cada línea y sentido. */
const TRIPS_PER_ROUTE = 3

/**
 * Ficha de estación: próximas llegadas cada 20 s (solo con la pestaña a la vista) y avisos.
 * `?linea=` dice desde qué línea se llega (y de dónde sacar la estación); sin ella, `?codigo=`.
 */
export default function StationPage() {
  const stationId = useParams().stationId ?? ''
  const [searchParams] = useSearchParams()
  const lineId = searchParams.get('linea')
  const code = searchParams.get('codigo')
  const detected = transportTypeFromId(stationId)
  const network: LineNetwork | null = detected && detected !== 'bicing' ? detected : null

  const lineStations = useLineStations(network, lineId)
  const byCode = useStationByCode(network, lineId ? null : code)
  const query = lineId ? lineStations : byCode
  const station = lineId ? lineStations.data?.find((s) => s.id === stationId) : (byCode.data ?? undefined)

  if (!network) return <ErrorState error={null} fallbackTitle={t.station.title} fallbackMessage={t.lines.unknownNetwork} />
  if (!lineId && !code) return <ErrorState error={null} fallbackTitle={t.station.title} fallbackMessage={t.station.notFound} />
  if (query.isPending) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} fallbackTitle={t.station.title} onRetry={() => query.refetch()} />
  if (!station) return <ErrorState error={null} fallbackTitle={t.station.title} fallbackMessage={t.station.notFound} />

  return <StationDetail key={station.id} station={station} network={network} lineId={lineId} />
}

function StationDetail({ station, network, lineId }: { station: Station; network: LineNetwork; lineId: string | null }) {
  const options = useMemo(() => stationLineOptions(station, network), [station, network])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = options.find((o) => o.id === selectedId) ?? null

  const routesQuery = useStationRoutes(network, station.id, { lineId: lineId ?? station.line_id ?? null, allLines: options.length > 0 })
  const alertsQuery = useStationAlerts(network, station.id)
  const nowMs = useNow(1000)

  const routes = useMemo(() => visibleRoutes(routesQuery.data ?? [], selectedId, Math.floor(nowMs / 1000)), [routesQuery.data, selectedId, nowMs])
  const alerts = visibleAlerts(alertsQuery.data ?? station.alerts ?? [], selected)

  return (
    <section className="page">
      {lineId && (
        <Link to={linkTo.line(lineId)} className="back-link">
          ← {station.line_name ?? t.common.back}
        </Link>
      )}
      <header className="station-header">
        <p className="station-header__network">{TRANSPORT_NAMES[network]}</p>
        <h1 className="page__title page__title--compact">{station.name}</h1>
      </header>

      {options.length > 0 && (
        <div className="chips" role="group" aria-label={t.station.lineFilterLabel}>
          <button type="button" className="chip" aria-pressed={selectedId === null} onClick={() => setSelectedId(null)}>
            {t.station.allLines}
          </button>
          {options.map((option) => (
            <button key={option.id} type="button" className="chip chip--badge" aria-pressed={selectedId === option.id} onClick={() => setSelectedId(option.id)}>
              <LineBadge name={option.name} color={option.color} size="small" />
            </button>
          ))}
        </div>
      )}

      <AlertList alerts={alerts} />

      <div className="section-heading">
        <h2 className="section-title">{t.station.arrivalsTitle}</h2>
        <FreshnessLabel updatedAtMs={routesQuery.dataUpdatedAt} failed={routesQuery.isRefetchError} nowMs={nowMs} />
      </div>

      {routesQuery.isPending ? (
        <LoadingState />
      ) : routesQuery.isLoadingError ? (
        <ErrorState error={routesQuery.error} onRetry={() => routesQuery.refetch()} />
      ) : routes.length === 0 ? (
        <p className="page__lead">{t.station.noArrivals}</p>
      ) : (
        <ul className="arrivals" aria-live="off">
          {routes.map((route) => (
            <RouteRow key={`${route.route_id}-${route.line_id}-${route.direction}-${route.destination}`} route={route} nowMs={nowMs} />
          ))}
        </ul>
      )}
      {routesQuery.isRefetchError && <p className="freshness freshness--stale">{describeError(routesQuery.error).message}</p>}
    </section>
  )
}

function RouteRow({ route, nowMs }: { route: LineRoute; nowMs: number }) {
  const trips = route.next_trips.slice(0, TRIPS_PER_ROUTE)
  return (
    <li className="arrival-row">
      <LineBadge name={route.line_name} color={route.color} />
      <div className="arrival-row__body">
        <p className="arrival-row__destination">{route.destination}</p>
        {trips.length === 0 ? (
          <p className="arrival-row__empty">{t.station.noArrivals}</p>
        ) : (
          <ol className="arrival-row__trips">
            {trips.map((trip, index) => (
              <TripItem key={`${trip.id}-${trip.arrival_time}`} trip={trip} nowMs={nowMs} primary={index === 0} />
            ))}
          </ol>
        )}
      </div>
    </li>
  )
}

function TripItem({ trip, nowMs, primary }: { trip: NextTrip; nowMs: number; primary: boolean }) {
  const occupancy = trip.occupancy ? t.station.occupancy[trip.occupancy] : undefined
  return (
    <li className={`trip${primary ? ' trip--primary' : ''}`}>
      <ArrivalTime arrivalSeconds={trip.arrival_time} nowMs={nowMs} />
      <span className="trip__meta">
        {trip.is_real_time ? (
          <span className="realtime-dot" title={t.station.realtime} aria-label={t.station.realtime} />
        ) : (
          <span className="trip__scheduled">{t.station.scheduled}</span>
        )}
        {!!trip.delay_in_minutes && trip.delay_in_minutes > 0 && <span className="trip__delay">{t.station.delay(trip.delay_in_minutes)}</span>}
        {trip.platform && <span>{t.station.platform(trip.platform)}</span>}
        {occupancy && <span>{occupancy}</span>}
      </span>
    </li>
  )
}
