import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useLineSearch, useNearbyHighlights, useStationSearch, type Coords } from '../api/queries'
import { LINE_NETWORKS, parseTransportType, STATION_NOUN, TRANSPORT_COLORS, TRANSPORT_NAMES, type LineNetwork } from '../api/transport'
import type { Line, NearbyStation, StationSearchResult } from '../api/types'
import { ArrivalTime } from '../components/ArrivalTime'
import { ErrorState } from '../components/ErrorState'
import { CloseIcon, SearchIcon } from '../components/Icons'
import { LineBadge } from '../components/LineBadge'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useGeolocation } from '../hooks/useGeolocation'
import { useNow } from '../hooks/useNow'
import { t } from '../i18n'
import { routeLabel } from '../lib/lines'
import {
  formatDistance,
  MAX_STATION_RESULTS,
  nearbyDepartures,
  otherNearbyLines,
  SEARCH_DEBOUNCE_MS,
  searchableQuery,
  visibleStopCode,
} from '../lib/search'
import { linkTo } from '../routes'

/** Distintivos de línea que caben en una fila de resultado; el resto, "+N". */
const MAX_BADGES = 6

/**
 * Buscar: estaciones, paradas (también por código) y líneas. Con el cuadro vacío, "Cerca de ti" y
 * los accesos a cada red. El texto va en la URL (`#/buscar?q=…`) para no perderlo al volver atrás.
 */
export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlQuery = searchParams.get('q') ?? ''
  const [text, setText] = useState(urlQuery)
  const [seenUrlQuery, setSeenUrlQuery] = useState(urlQuery)
  // Si la URL cambia desde fuera (pestaña Buscar, atrás, un enlace con otro `?q=`), manda la URL
  // (la que acaba de escribir el propio cuadro ya coincide con el texto y no se toca)
  if (urlQuery !== seenUrlQuery) {
    setSeenUrlQuery(urlQuery)
    if (text.trim() !== urlQuery) setText(urlQuery)
  }
  const debounced = useDebouncedValue(text, SEARCH_DEBOUNCE_MS)
  // Un texto que ya está en la URL no necesita esperar al debounce
  const query = searchableQuery(text.trim() === urlQuery ? text : debounced)
  const location = useGeolocation()
  const coords = location.status === 'ready' ? location.coords : null

  // La URL sigue al texto cuando se deja de escribir (sin llenar el historial con cada letra)
  useEffect(() => {
    if (debounced !== text) return
    const next = debounced.trim()
    if (next !== urlQuery) setSearchParams(next ? { q: next } : {}, { replace: true })
  }, [debounced, text, urlQuery, setSearchParams])

  return (
    <section className="page">
      <h1 className="visually-hidden">{t.search.title}</h1>
      <form className="search-field" role="search" onSubmit={(event) => event.preventDefault()}>
        <SearchIcon size={22} />
        <input
          type="search"
          className="search-field__input"
          placeholder={t.search.placeholder}
          aria-label={t.search.placeholder}
          value={text}
          onChange={(event) => setText(event.target.value)}
          autoFocus={!text}
          autoComplete="off"
          enterKeyHint="search"
        />
        {text && (
          <button type="button" className="icon-button" onClick={() => setText('')} aria-label={t.search.clear} title={t.search.clear}>
            <CloseIcon size={20} />
          </button>
        )}
      </form>

      {query ? <SearchResults query={query} coords={coords} /> : <SearchHome location={location} coords={coords} />}
    </section>
  )
}

// --- Resultados --------------------------------------------------------------------------------

function SearchResults({ query, coords }: { query: string; coords: Coords | null }) {
  const stationsQuery = useStationSearch(query, coords)
  const linesQuery = useLineSearch(query)

  if (stationsQuery.isPending) return <p className="hint" role="status">{t.common.loading}</p>
  if (stationsQuery.isError) {
    return <ErrorState error={stationsQuery.error} fallbackTitle={t.search.title} fallbackMessage={t.search.error} onRetry={() => stationsQuery.refetch()} />
  }

  const stations = stationsQuery.data.slice(0, MAX_STATION_RESULTS)
  // Las líneas son un extra: si fallan quedan las estaciones
  const lines = linesQuery.data ?? []
  const stale = stationsQuery.isPlaceholderData

  if (stations.length === 0 && lines.length === 0) {
    return <p className="hint" role="status">{stale ? t.common.loading : t.search.noResults}</p>
  }

  // Las cabeceras solo hacen falta cuando hay de las dos cosas
  const showHeaders = lines.length > 0 && stations.length > 0
  return (
    <div className={stale ? 'results results--stale' : 'results'} aria-busy={stale}>
      {lines.length > 0 && (
        <>
          {showHeaders && <h2 className="section-title">{t.search.sectionLines}</h2>}
          <ul className="list">
            {lines.map((line) => (
              <LineResult key={line.id} line={line} />
            ))}
          </ul>
        </>
      )}
      {stations.length > 0 && (
        <>
          {showHeaders && <h2 className="section-title">{t.search.sectionStations}</h2>}
          <ul className="list">
            {stations.map((result) => (
              <StationResult key={`${result.type}-${result.physical_station_id}-${result.line_id}`} result={result} />
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

function LineResult({ line }: { line: Line }) {
  const network = parseTransportType(line.transport_type)
  return (
    <li>
      <Link to={linkTo.line(line.id)} className="list-item">
        <LineBadge name={line.name} color={line.color} />
        <span className="list-item__text">
          <span className="list-item__title">{routeLabel(line)}</span>
          {network && <span className="list-item__subtitle">{TRANSPORT_NAMES[network]}</span>}
        </span>
      </Link>
    </li>
  )
}

function stationResultLink(result: StationSearchResult): string | null {
  const network = parseTransportType(result.type)
  if (!network) return null
  if (network === 'bicing') return linkTo.bicing(result.physical_station_id)
  return linkTo.station(result.physical_station_id, { lineId: result.line_id, code: result.station_external_code })
}

function StationResult({ result }: { result: StationSearchResult }) {
  const network = parseTransportType(result.type)
  const to = stationResultLink(result)
  if (!network || !to) return null

  const grouped = result.lines ?? []
  const badges = grouped.slice(0, MAX_BADGES)
  const hidden = grouped.length - badges.length
  const stopCode = visibleStopCode(result)

  return (
    <li>
      <Link to={to} className="list-item">
        {/* Bus y Bicing, el icono de la red; una estación agrupada también (sus líneas van debajo); el resto, la línea */}
        {network === 'bus' || network === 'bicing' || grouped.length > 0 ? (
          <NetworkIcon network={network} />
        ) : (
          <LineBadge name={result.line_name} color={result.line_color} />
        )}
        <span className="list-item__text">
          <span className="list-item__title">{result.station_name}</span>
          <span className="result-meta">
            {badges.map((line) => (
              <LineBadge key={line.line_id} name={line.line_name} color={line.line_color} size="small" />
            ))}
            {hidden > 0 && <span className="result-meta__more">{t.search.moreLines(hidden)}</span>}
            <span className="tag">{network === 'bus' || network === 'bicing' ? (result.provider ?? TRANSPORT_NAMES[network]).toUpperCase() : TRANSPORT_NAMES[network]}</span>
            {network === 'bus' && grouped.length === 0 && <LineBadge name={result.line_name} color={result.line_color} size="small" />}
            {stopCode && <span>{t.search.stopCode(stopCode)}</span>}
            {result.distance_km != null && <span className="result-meta__distance">{formatDistance(result.distance_km)}</span>}
          </span>
        </span>
      </Link>
    </li>
  )
}

/** Círculo con la inicial de la red y su color (la app usa los logotipos oficiales). */
function NetworkIcon({ network }: { network: keyof typeof TRANSPORT_NAMES }) {
  const label = network === 'bicing' ? 'Bi' : network === 'rodalies' ? 'R' : network === 'fgc' ? 'FGC' : TRANSPORT_NAMES[network].charAt(0)
  return (
    <span className="network-icon" style={{ background: TRANSPORT_COLORS[network] }} aria-hidden="true">
      {label}
    </span>
  )
}

// --- Sin texto: cerca de ti y explorar por red -------------------------------------------------

function SearchHome({ location, coords }: { location: ReturnType<typeof useGeolocation>; coords: Coords | null }) {
  return (
    <>
      <p className="hint">{t.search.hint}</p>

      <h2 className="section-title">{t.search.nearbyTitle}</h2>
      {coords ? (
        <Nearby coords={coords} />
      ) : (
        <div className="nearby-ask">
          <p className="nearby-ask__text">
            {location.status === 'unavailable' ? t.search.nearbyUnavailable : t.search.nearbyAsk}
          </p>
          <button type="button" className="button" onClick={location.request} disabled={location.status === 'locating'}>
            {location.status === 'locating' ? t.search.nearbyLocating : t.search.nearbyUseLocation}
          </button>
        </div>
      )}

      <h2 className="section-title">{t.search.browseTitle}</h2>
      <ul className="list">
        {LINE_NETWORKS.map((network) => (
          <li key={network}>
            <Link to={linkTo.networkLines(network)} className="list-item">
              <NetworkIcon network={network} />
              <span className="list-item__text">
                <span className="list-item__title">{TRANSPORT_NAMES[network]}</span>
                <span className="list-item__subtitle">{browseDescription(network)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}

function browseDescription(network: LineNetwork): string {
  // Como la app: "estaciones" en las redes de tren y "paradas" en bus y tram
  const name = TRANSPORT_NAMES[network]
  return STATION_NOUN[network] === 'stops' ? t.search.linesAndStops(name) : t.search.linesAndStations(name)
}

function Nearby({ coords }: { coords: Coords }) {
  const query = useNearbyHighlights(coords)
  const nowMs = useNow(15_000)

  if (query.isPending) return <p className="hint" role="status">{t.common.loading}</p>
  if (query.isError) {
    return (
      <div className="nearby-ask">
        <p className="nearby-ask__text">{t.search.nearbyError}</p>
        <button type="button" className="button" onClick={() => query.refetch()}>
          {t.common.retry}
        </button>
      </div>
    )
  }
  const stations = query.data.filter((s) => parseTransportType(s.type) !== 'bicing')
  if (stations.length === 0) return <p className="hint">{t.search.nearbyEmpty}</p>

  return (
    <ul className="list">
      {stations.map((station) => (
        <NearbyRow key={station.physical_station_id} station={station} nowMs={nowMs} />
      ))}
    </ul>
  )
}

function NearbyRow({ station, nowMs }: { station: NearbyStation; nowMs: number }) {
  const network = parseTransportType(station.type)
  const lineId = station.lines?.[0]?.id
  if (!network || network === 'bicing' || !lineId) return null

  const departures = nearbyDepartures(station, nowMs / 1000)
  const others = otherNearbyLines(station, departures)

  return (
    <li>
      <Link to={linkTo.station(station.physical_station_id, { lineId })} className="list-item list-item--top">
        <NetworkIcon network={network} />
        <span className="list-item__text">
          <span className="nearby-title">
            <span className="list-item__title">{station.station_name}</span>
            <span className="result-meta__distance">{formatDistance(station.distance_km)}</span>
          </span>
          {departures.length > 0 ? (
            <span className="departures">
              {departures.map(({ route, trip }) => (
                <span key={`${route.line_id ?? route.line_name}-${route.destination}`} className="departure">
                  <LineBadge name={route.line_name} color={route.color} size="small" />
                  <span className="departure__destination">{route.destination}</span>
                  <span className="departure__time">
                    {trip.is_real_time && <span className="realtime-dot" aria-label={t.station.realtime} />}
                    {/* Bastan los minutos: la lista se refresca cada 15 s, no cada segundo */}
                    <ArrivalTime arrivalSeconds={trip.arrival_time} nowMs={nowMs} showSeconds={false} />
                  </span>
                </span>
              ))}
              {others.length > 0 && (
                <span className="list-item__subtitle">{t.search.nearbyOtherLines(others.map((l) => l.name).join(' · '))}</span>
              )}
            </span>
          ) : (
            <span className="result-meta">
              {(station.lines ?? []).slice(0, MAX_BADGES).map((line) => (
                <LineBadge key={line.id ?? line.name} name={line.name ?? ''} color={line.color} size="small" />
              ))}
            </span>
          )}
        </span>
      </Link>
    </li>
  )
}

