import { useEffect, useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useStationAlerts, useStationArrivals } from '../../api/queries'
import { TRANSPORT_NAMES } from '../../api/transport'
import { AlertList } from '../../components/AlertList'
import { ArrivalTime } from '../../components/ArrivalTime'
import { CloseIcon } from '../../components/Icons'
import { LineBadge } from '../../components/LineBadge'
import { NetworkIcon } from '../../components/NetworkIcon'
import { useNow } from '../../hooks/useNow'
import { t } from '../../i18n'
import { describeError } from '../../lib/errorMessages'
import { routeLabel } from '../../lib/lines'
import { lineForStation, nearbyConnections, visibleTrips, type MapLine, type MapStation } from '../../lib/map'
import { linkTo } from '../../routes'

/**
 * Panel del mapa: a la izquierda en pantallas anchas, abajo en móvil (el CSS decide). Escape lo
 * cierra, como un diálogo.
 */
function Panel({ label, header, onClose, children }: { label: string; header: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <section className="map-sheet" aria-label={label}>
      <header className="map-sheet__header">
        {header}
        <button type="button" className="icon-button" onClick={onClose} aria-label={t.common.close} title={t.common.close}>
          <CloseIcon size={22} />
        </button>
      </header>
      <div className="map-sheet__body">{children}</div>
    </section>
  )
}

interface StationPanelProps {
  station: MapStation
  /** Todas las estaciones del mapa, para las conexiones con otras redes. */
  stations: readonly MapStation[]
  linesById: ReadonlyMap<string, MapLine>
  highlightedLineId: string | null
  onHighlightLine: (lineId: string) => void
  onSelectStation: (stationId: string) => void
  onClose: () => void
}

/**
 * Estación tocada: sus líneas, avisos, próximas llegadas de todas ellas (cada 30 s) y las estaciones
 * de otras redes que están al lado.
 */
export function StationPanel({ station, stations, linesById, highlightedLineId, onHighlightLine, onSelectStation, onClose }: StationPanelProps) {
  const lines = station.lineIds.flatMap((id) => linesById.get(id) ?? [])
  const connections = useMemo(() => nearbyConnections(station, stations), [station, stations])
  const alertsQuery = useStationAlerts(station.network, station.id)
  const openLineId = lineForStation(station, highlightedLineId)

  return (
    <Panel
      label={station.name}
      onClose={onClose}
      header={
        <>
          <NetworkIcon type={station.network} size={40} />
          <div className="map-sheet__heading">
            <h2 className="map-sheet__title">{station.name}</h2>
            <p className="map-sheet__caption">{TRANSPORT_NAMES[station.network]}</p>
          </div>
        </>
      }
    >
      {lines.length > 0 && (
        <div className="map-sheet__lines" role="group" aria-label={t.map.linesTitle}>
          {lines.map((line) => (
            <button
              key={line.id}
              type="button"
              className="map-sheet__line"
              aria-pressed={line.id === highlightedLineId}
              onClick={() => onHighlightLine(line.id)}
              title={t.map.highlightLine(line.name)}
            >
              <LineBadge name={line.name} color={line.color} />
            </button>
          ))}
        </div>
      )}

      <AlertList alerts={alertsQuery.data ?? []} />

      <Arrivals station={station} />

      {connections.length > 0 && (
        <>
          <h3 className="map-sheet__subtitle">{t.map.connectionsTitle}</h3>
          <ul className="map-connections">
            {connections.map((connection) => (
              <li key={connection.id}>
                <button type="button" className="map-connections__row" onClick={() => onSelectStation(connection.id)}>
                  <NetworkIcon type={connection.network} size={24} />
                  <span className="map-connections__name">{connection.name}</span>
                  <span className="map-connections__lines">
                    {connection.lineIds.flatMap((id) => {
                      const line = linesById.get(id)
                      return line ? [<LineBadge key={id} name={line.name} color={line.color} size="small" />] : []
                    })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {openLineId && (
        <Link to={linkTo.station(station.id, { lineId: openLineId })} className="button map-sheet__action">
          {t.map.openStation}
        </Link>
      )}
    </Panel>
  )
}

function Arrivals({ station }: { station: MapStation }) {
  const query = useStationArrivals(station.network, station.id)
  // Los pasos son horas absolutas: los minutos bajan solos entre refrescos
  const nowMs = useNow(10_000)
  const rows = (query.data ?? [])
    .map((route) => ({ route, trips: visibleTrips(route.next_trips ?? [], nowMs / 1000) }))
    .filter(({ trips }) => trips.length > 0)

  return (
    <>
      <h3 className="map-sheet__subtitle">{t.map.arrivalsTitle}</h3>
      {query.isPending ? (
        <p className="map-sheet__message" role="status">
          {t.common.loading}
        </p>
      ) : query.isError && !query.data ? (
        <p className="map-sheet__message">{describeError(query.error, undefined, t.map.arrivalsError).message}</p>
      ) : rows.length === 0 ? (
        <p className="map-sheet__message">{t.map.noLiveData}</p>
      ) : (
        <ul className="map-arrivals">
          {rows.map(({ route, trips }) => {
            const lineId = route.line_id ?? station.lineIds[0]
            const content = (
              <>
                <LineBadge name={route.line_name} color={route.color} size="small" />
                <span className="departure__destination">{route.destination}</span>
                <span className="map-arrivals__times">
                  {trips.map((trip) => (
                    <span key={trip.arrival_time} className="departure__time">
                      {trip.is_real_time && <span className="realtime-dot" aria-label={t.station.realtime} />}
                      <ArrivalTime arrivalSeconds={trip.arrival_time} nowMs={nowMs} showSeconds={false} />
                    </span>
                  ))}
                </span>
              </>
            )
            return (
              <li key={`${route.line_id ?? route.line_name}-${route.destination}`}>
                {lineId ? (
                  <Link to={linkTo.station(station.id, { lineId })} className="map-arrivals__row">
                    {content}
                  </Link>
                ) : (
                  <span className="map-arrivals__row">{content}</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

/** Línea resaltada: de dónde a dónde va, si tiene avisos y el enlace a sus paradas. */
export function LinePanel({ line, onClose }: { line: MapLine; onClose: () => void }) {
  const label = routeLabel(line.line)
  return (
    <Panel
      label={line.name}
      onClose={onClose}
      header={
        <>
          <LineBadge name={line.name} color={line.color} size="large" />
          <div className="map-sheet__heading">
            <h2 className="map-sheet__title">{label || line.name}</h2>
            <p className="map-sheet__caption">{TRANSPORT_NAMES[line.network]}</p>
          </div>
        </>
      }
    >
      {line.line.has_alerts && (
        <p className="notice" role="status">
          {t.map.lineHasAlerts}
        </p>
      )}
      {line.path.length === 0 && <p className="map-sheet__message">{t.map.noLinePath}</p>}
      <Link to={linkTo.line(line.id)} className="button map-sheet__action">
        {t.map.openLine}
      </Link>
    </Panel>
  )
}
