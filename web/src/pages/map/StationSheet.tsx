import { useEffect } from 'react'
import { Link } from 'react-router'
import { useStationArrivals } from '../../api/queries'
import { parseTransportType, type LineNetwork } from '../../api/transport'
import type { NearbyStation } from '../../api/types'
import { ArrivalTime } from '../../components/ArrivalTime'
import { CloseIcon } from '../../components/Icons'
import { LineBadge } from '../../components/LineBadge'
import { NetworkIcon } from '../../components/NetworkIcon'
import { useNow } from '../../hooks/useNow'
import { t } from '../../i18n'
import { describeError } from '../../lib/errorMessages'
import { isBikeSharing, mapFilterTypeOf, nearbyBikes, visibleTrips } from '../../lib/map'
import { bicingNotice } from '../../lib/search'
import { linkTo } from '../../routes'

/** Ficha de la estación tocada en el mapa: llegadas de todas sus líneas, o la disponibilidad de Bicing. */
export function StationSheet({ station, onClose }: { station: NearbyStation; onClose: () => void }) {
  const type = mapFilterTypeOf(station)

  // Escape cierra la ficha, como un diálogo
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!type) return null
  const network = parseTransportType(station.type)

  return (
    <section className="map-sheet" aria-label={station.station_name}>
      <header className="map-sheet__header">
        <NetworkIcon type={type} size={40} />
        <h2 className="map-sheet__title">{station.station_name}</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label={t.common.close} title={t.common.close}>
          <CloseIcon size={22} />
        </button>
      </header>
      {isBikeSharing(type) ? (
        <BikeSharingBody station={station} />
      ) : (
        network && network !== 'bicing' && <TransportBody station={station} network={network} />
      )}
    </section>
  )
}

function BikeSharingBody({ station }: { station: NearbyStation }) {
  const mechanical = Math.max(0, station.mechanical ?? 0)
  const electrical = Math.max(0, station.electrical ?? 0)
  const docks = Math.max(0, station.slots ?? 0)
  // `availability` es el estado de la estación (1 = en servicio); sin él no se dice nada
  const notice = bicingNotice({
    id: station.physical_station_id,
    latitude: station.coordinates[0],
    longitude: station.coordinates[1],
    mechanical_bikes: mechanical,
    electrical_bikes: electrical,
    slots: docks,
    status: station.availability ?? undefined,
  })

  return (
    <div className="map-sheet__body">
      {station.availability != null && (
        <p className="map-sheet__status">{station.availability === 1 ? t.bicing.inService : t.bicing.outOfService}</p>
      )}
      <div className="bicing-stats bicing-stats--compact">
        <div className="stat">
          <span className="stat__value">{nearbyBikes(station)}</span>
          <span className="stat__label">{t.bicing.bikes}</span>
          <span className="stat__detail">
            {t.bicing.mechanical} {mechanical} · {t.bicing.electrical} {electrical}
          </span>
        </div>
        <div className="stat">
          <span className="stat__value">{docks}</span>
          <span className="stat__label">{t.bicing.freeDocks}</span>
        </div>
      </div>
      {notice && (
        <p className={`notice${notice === 'out-of-service' || notice.startsWith('no-') ? ' notice--error' : ''}`} role="status">
          {t.bicing.notices[notice]}
        </p>
      )}
      <Link to={linkTo.bicing(station.physical_station_id)} className="button map-sheet__action">
        {t.map.bicingDetails}
      </Link>
    </div>
  )
}

function TransportBody({ station, network }: { station: NearbyStation; network: LineNetwork }) {
  const query = useStationArrivals(network, station.physical_station_id)
  // Los pasos son horas absolutas: los minutos bajan solos entre refrescos
  const nowMs = useNow(10_000)
  const lines = station.lines ?? []
  const lineIdFor = (lineId?: string | null, lineName?: string) =>
    lineId ?? lines.find((line) => line.name === lineName)?.id ?? lines[0]?.id

  const rows = (query.data ?? [])
    .map((route) => ({ route, trips: visibleTrips(route.next_trips ?? [], nowMs / 1000) }))
    .filter(({ trips }) => trips.length > 0)

  return (
    <div className="map-sheet__body">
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
        <>
          <ul className="map-arrivals">
            {rows.map(({ route, trips }) => {
              const lineId = lineIdFor(route.line_id, route.line_name)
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
                    <Link to={linkTo.station(station.physical_station_id, { lineId })} className="map-arrivals__row">
                      {content}
                    </Link>
                  ) : (
                    <span className="map-arrivals__row">{content}</span>
                  )}
                </li>
              )
            })}
          </ul>
          <p className="map-sheet__hint">{t.map.tapArrivalHint}</p>
        </>
      )}

      {lines.length > 0 && (
        <>
          <h3 className="map-sheet__subtitle">{t.map.linesTitle}</h3>
          <div className="map-sheet__lines">
            {lines.map((line) =>
              line.id ? (
                <Link key={line.id} to={linkTo.station(station.physical_station_id, { lineId: line.id })} aria-label={line.name}>
                  <LineBadge name={line.name ?? ''} color={line.color} />
                </Link>
              ) : null,
            )}
          </div>
        </>
      )}
    </div>
  )
}
