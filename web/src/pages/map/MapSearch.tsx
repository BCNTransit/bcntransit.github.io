import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useLineSearch, useStationSearch, type Coords } from '../../api/queries'
import { parseTransportType, TRANSPORT_NAMES } from '../../api/transport'
import type { Line, StationSearchResult } from '../../api/types'
import { CloseIcon, SearchIcon } from '../../components/Icons'
import { LineBadge } from '../../components/LineBadge'
import { NetworkIcon } from '../../components/NetworkIcon'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { t } from '../../i18n'
import { describeError } from '../../lib/errorMessages'
import { routeLabel } from '../../lib/lines'
import { formatDistance, MAX_LINE_RESULTS, MAX_STATION_RESULTS, SEARCH_DEBOUNCE_MS, searchableQuery, visibleStopCode } from '../../lib/search'
import { stationTypeOf } from '../../lib/stationTypes'

/** Lo que se elige en el buscador: una línea o una estación (o parada, o Bicing). */
export type SearchPick = { kind: 'line'; line: Line } | { kind: 'station'; result: StationSearchResult }

/** Distintivos de línea que caben en una fila de resultado; el resto, "+N". */
const MAX_BADGES = 5

/** El texto del buscador sobrevive a ir a una ficha y volver al mapa. */
let lastText = ''

const pickName = (pick: SearchPick) => (pick.kind === 'line' ? pick.line.name : pick.result.station_name)
const pickKey = (pick: SearchPick) =>
  pick.kind === 'line' ? `line-${pick.line.id}` : `station-${pick.result.type}-${pick.result.physical_station_id}-${pick.result.line_id}`

/**
 * Buscador de la barra superior del mapa: estaciones, paradas (también por código) y líneas. Es un
 * combobox: flechas para moverse, Enter para elegir, Escape para cerrar; "/" lo enfoca desde
 * cualquier parte del mapa.
 */
export function MapSearch({ coords, onPick }: { coords: Coords | null; onPick: (pick: SearchPick) => void }) {
  const [text, setText] = useState(lastText)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  const debounced = useDebouncedValue(text, SEARCH_DEBOUNCE_MS)
  const query = open ? searchableQuery(debounced) : null
  const stationsQuery = useStationSearch(query, coords)
  // Las líneas son un extra: si fallan quedan las estaciones
  const linesQuery = useLineSearch(query)

  useEffect(() => {
    lastText = text
  }, [text])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      if ((event.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]')) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const lines = (linesQuery.data ?? []).slice(0, MAX_LINE_RESULTS)
  const stations = (stationsQuery.data ?? []).filter((result) => parseTransportType(result.type)).slice(0, MAX_STATION_RESULTS)
  const options: SearchPick[] = [
    ...lines.map((line): SearchPick => ({ kind: 'line', line })),
    ...stations.map((result): SearchPick => ({ kind: 'station', result })),
  ]
  const activeIndex = active < options.length ? active : -1
  const optionId = (index: number) => `${listId}-${index}`
  const showList = open && query !== null

  // La opción activa con el teclado, siempre a la vista
  useEffect(() => {
    if (activeIndex >= 0) document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: 'nearest' })
  })

  const pick = (option: SearchPick) => {
    setText(pickName(option))
    setOpen(false)
    setActive(-1)
    inputRef.current?.blur()
    onPick(option)
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setOpen(true)
        setActive(Math.min(activeIndex + 1, options.length - 1))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActive(Math.max(activeIndex - 1, -1))
        break
      case 'Enter':
        event.preventDefault()
        if (showList && options.length > 0) pick(options[Math.max(activeIndex, 0)])
        break
      case 'Escape':
        // Que no cierre también el panel del mapa
        event.preventDefault()
        if (showList) setOpen(false)
        else inputRef.current?.blur()
        break
    }
  }

  const stale = stationsQuery.isPlaceholderData
  let status: string | null = null
  if (stationsQuery.isPending) status = t.common.loading
  else if (stationsQuery.isError) status = describeError(stationsQuery.error, undefined, t.search.error).message
  else if (options.length === 0) status = stale ? t.common.loading : t.search.noResults
  // Las cabeceras solo hacen falta cuando hay de las dos cosas
  const showHeaders = lines.length > 0 && stations.length > 0

  return (
    <div className="map-search">
      <form className="search-field map-search__field" role="search" onSubmit={(event) => event.preventDefault()}>
        <SearchIcon size={22} />
        <input
          ref={inputRef}
          type="search"
          className="search-field__input"
          placeholder={t.search.placeholder}
          aria-label={t.search.label}
          title={t.search.shortcutHint}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setOpen(true)
            setActive(-1)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          autoComplete="off"
          enterKeyHint="search"
        />
        {text && (
          <button
            type="button"
            className="icon-button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setText('')
              setActive(-1)
              inputRef.current?.focus()
            }}
            aria-label={t.search.clear}
            title={t.search.clear}
          >
            <CloseIcon size={20} />
          </button>
        )}
      </form>

      {showList && (
        <div className={stale ? 'map-search__panel map-search__panel--stale' : 'map-search__panel'}>
          {status && options.length === 0 ? (
            <p className="map-search__status" role="status">
              {status}
            </p>
          ) : (
            // Pulsar una opción no debe quitar el foco al cuadro (cerraría la lista antes del clic)
            <ul id={listId} className="map-search__list" role="listbox" aria-label={t.search.resultsLabel} onMouseDown={(event) => event.preventDefault()}>
              {options.map((option, index) => (
                <li
                  key={pickKey(option)}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === activeIndex}
                  className="map-search__option"
                  onClick={() => pick(option)}
                  onMouseMove={() => index !== activeIndex && setActive(index)}
                >
                  {showHeaders && (index === 0 || index === lines.length) && (
                    <span className="map-search__section" aria-hidden="true">
                      {option.kind === 'line' ? t.search.sectionLines : t.search.sectionStations}
                    </span>
                  )}
                  {option.kind === 'line' ? <LineRow line={option.line} /> : <StationRow result={option.result} />}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function LineRow({ line }: { line: Line }) {
  const network = parseTransportType(line.transport_type)
  return (
    <span className="list-item map-search__row">
      <LineBadge name={line.name} color={line.color} />
      <span className="list-item__text">
        <span className="list-item__title">{routeLabel(line)}</span>
        {network && <span className="list-item__subtitle">{TRANSPORT_NAMES[network]}</span>}
      </span>
    </span>
  )
}

function StationRow({ result }: { result: StationSearchResult }) {
  const network = parseTransportType(result.type)
  if (!network) return null
  const grouped = result.lines ?? []
  const badges = grouped.slice(0, MAX_BADGES)
  const hidden = grouped.length - badges.length
  const stopCode = visibleStopCode(result)
  const ownNetwork = network === 'bus' || network === 'bicing'

  return (
    <span className="list-item map-search__row">
      {/* Bus y Bicing, el icono de la red; una estación agrupada también (sus líneas van debajo); el resto, la línea */}
      {ownNetwork || grouped.length > 0 ? (
        <NetworkIcon type={stationTypeOf(result) ?? network} size={32} />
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
          <span className="tag">{ownNetwork ? (result.provider ?? TRANSPORT_NAMES[network]).toUpperCase() : TRANSPORT_NAMES[network]}</span>
          {network === 'bus' && grouped.length === 0 && <LineBadge name={result.line_name} color={result.line_color} size="small" />}
          {stopCode && <span>{t.search.stopCode(stopCode)}</span>}
          {result.distance_km != null && <span className="result-meta__distance">{formatDistance(result.distance_km)}</span>}
        </span>
      </span>
    </span>
  )
}
