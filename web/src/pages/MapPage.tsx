import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useSearchParams } from 'react-router'
import { Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl, type MapMouseEvent } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useNetworkMap } from '../api/queries'
import { TRANSPORT_COLORS, TRANSPORT_NAMES } from '../api/transport'
import { MyLocationIcon } from '../components/Icons'
import { config } from '../config'
import { useIsDarkMode } from '../hooks/useColorScheme'
import { useGeolocation } from '../hooks/useGeolocation'
import { t } from '../i18n'
import { describeError } from '../lib/errorMessages'
import { boundsOf, loadHiddenNetworks, MAP_NETWORKS, saveHiddenNetworks, type MapNetwork } from '../lib/map'
import { LinePanel, StationPanel } from './map/MapPanel'
import {
  installNetworkLayers,
  LINE_LAYERS,
  setHighlightedLine,
  setNetworkData,
  setSelectedStation,
  STATION_LAYERS,
} from './map/networkLayers'

// MapLibre busca su worker junto a su propio módulo, que Vite renombra al empaquetar
setWorkerUrl(workerUrl)

/** Zoom mínimo: con 7 cabe toda la red de Rodalies; más lejos no aporta nada. */
const MIN_ZOOM = 7
/** Zoom al centrar en el usuario o en una estación que no se ve. */
const CLOSE_ZOOM = 14
/** Margen (px) alrededor del toque: las estaciones son puntos pequeños y los trazados, finos. */
const STATION_TAP_PX = 8
const LINE_TAP_PX = 5
/** Desde aquí el panel va a la izquierda (mismo corte que el CSS); por debajo, abajo. */
const WIDE_QUERY = '(min-width: 840px)'

/** Parámetros de la URL: la estación abierta y la línea resaltada, para compartir y volver atrás. */
const STATION_PARAM = 'estacion'
const LINE_PARAM = 'linea'

/** Dónde estaba el mapa al salir de la pestaña, para volver al mismo sitio. */
let lastView: { center: [number, number]; zoom: number } | null = null

/**
 * Márgenes de la parte del mapa que no tapan los chips ni el panel: a la izquierda en pantallas
 * anchas y abajo (hasta un 55 % de alto) en móvil.
 */
function uncoveredPadding(map: MapLibreMap) {
  const height = map.getContainer().clientHeight
  return window.matchMedia(WIDE_QUERY).matches
    ? { top: 72, right: 72, bottom: 48, left: 430 }
    : { top: 72, right: 24, bottom: Math.round(height * 0.55), left: 24 }
}

type ParamChange = Partial<Record<typeof STATION_PARAM | typeof LINE_PARAM, string | null>>

/**
 * Inicio: la red de metro, FGC, Rodalies y tram entera, con sus líneas y estaciones. Tocar una
 * estación abre su panel con las próximas llegadas; tocar una línea la resalta.
 */
export default function MapPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const isDark = useIsDarkMode()
  const styleUrl = isDark ? config.mapStyles.dark : config.mapStyles.light
  // El estilo con el que se creó el mapa: los cambios posteriores van por setStyle
  const initialStyleRef = useRef(styleUrl)
  const isDarkRef = useRef(isDark)
  // Cambia cada vez que se carga un estilo: hay que volver a pintar las capas propias
  const [styleVersion, setStyleVersion] = useState(0)

  const [hidden, setHidden] = useState(loadHiddenNetworks)
  const visibleNetworks = useMemo(() => MAP_NETWORKS.filter((network) => !hidden.has(network)), [hidden])
  const network = useNetworkMap(visibleNetworks)
  const linesById = useMemo(() => new Map(network.lines.map((line) => [line.id, line])), [network.lines])
  const stationsById = useMemo(() => new Map(network.stations.map((station) => [station.id, station])), [network.stations])

  const [params, setParams] = useSearchParams()
  const selectedStation = stationsById.get(params.get(STATION_PARAM) ?? '') ?? null
  const highlightedLine = linesById.get(params.get(LINE_PARAM) ?? '') ?? null
  const highlightedLineId = highlightedLine?.id ?? null

  const updateParams = useCallback(
    (change: ParamChange) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          for (const [key, value] of Object.entries(change)) {
            if (value) next.set(key, value)
            else next.delete(key)
          }
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )

  const location = useGeolocation()
  const userCoords = location.status === 'ready' ? location.coords : null
  const [locateRequested, setLocateRequested] = useState(false)
  // Cada toque en "Centrar" suma uno; se centra cuando haya ubicación
  const [centerRequest, setCenterRequest] = useState(0)

  // Lo que necesitan los manejadores de MapLibre, que se registran una sola vez
  const handlersRef = useRef<{ station: (id: string) => void; line: (id: string) => void; background: () => void }>({
    station: () => {},
    line: () => {},
    background: () => {},
  })
  useEffect(() => {
    handlersRef.current = {
      station: (id) => updateParams({ [STATION_PARAM]: id }),
      // Tocar la línea ya resaltada la quita; tocar otra la cambia (y cierra la estación)
      line: (id) => updateParams({ [LINE_PARAM]: id === highlightedLineId ? null : id, [STATION_PARAM]: null }),
      // Fuera de todo: primero se cierra la estación; si no hay, se quita el resaltado
      background: () => updateParams(selectedStation ? { [STATION_PARAM]: null } : { [LINE_PARAM]: null }),
    }
  })
  useEffect(() => {
    isDarkRef.current = isDark
  }, [isDark])

  // --- Mapa y manejadores ---
  useEffect(() => {
    if (!containerRef.current) return
    const map = new MapLibreMap({
      container: containerRef.current,
      style: initialStyleRef.current,
      center: lastView?.center ?? [config.mapCenter.lng, config.mapCenter.lat],
      zoom: lastView?.zoom ?? config.mapZoom,
      minZoom: MIN_ZOOM,
      // Un plano: girar e inclinar solo despista
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: { compact: true },
    })
    map.touchZoomRotate.disableRotation()
    map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right')
    mapRef.current = map

    map.on('style.load', () => {
      installNetworkLayers(map, isDarkRef.current)
      setStyleVersion((version) => version + 1)
    })

    const near = (event: MapMouseEvent, px: number, layers: readonly string[]) => {
      const present = layers.filter((layer) => map.getLayer(layer))
      if (present.length === 0) return []
      const { x, y } = event.point
      return map.queryRenderedFeatures(
        [
          [x - px, y - px],
          [x + px, y + px],
        ],
        { layers: present },
      )
    }

    // De las estaciones bajo el dedo, la más cercana: alejado, las vecinas caben en el mismo margen
    const nearestStation = (event: MapMouseEvent): string | undefined => {
      let best: { id: string; distance: number } | undefined
      for (const feature of near(event, STATION_TAP_PX, STATION_LAYERS)) {
        if (feature.geometry.type !== 'Point') continue
        const [lng, lat] = feature.geometry.coordinates
        const distance = map.project([lng, lat]).dist(event.point)
        if (!best || distance < best.distance) best = { id: feature.properties?.id as string, distance }
      }
      return best?.id
    }

    map.on('click', (event) => {
      const stationId = nearestStation(event)
      if (stationId) return handlersRef.current.station(stationId)
      const lineId = near(event, LINE_TAP_PX, LINE_LAYERS)[0]?.properties?.id as string | undefined
      if (lineId) return handlersRef.current.line(lineId)
      handlersRef.current.background()
    })

    // Ratón: mano sobre lo que se puede tocar y, en los trazados, qué líneas pasan por ahí
    map.on('mousemove', (event) => {
      const canvas = map.getCanvas()
      if (near(event, STATION_TAP_PX, STATION_LAYERS).length > 0) {
        canvas.style.cursor = 'pointer'
        canvas.title = ''
        return
      }
      const names = [...new Set(near(event, LINE_TAP_PX, LINE_LAYERS).map((feature) => feature.properties?.name as string))]
      canvas.style.cursor = names.length > 0 ? 'pointer' : ''
      canvas.title = names.join(' · ')
    })

    return () => {
      const center = map.getCenter()
      lastView = { center: [center.lng, center.lat], zoom: map.getZoom() }
      mapRef.current = null
      map.remove()
    }
  }, [])

  // --- Tema claro/oscuro ---
  useEffect(() => {
    const map = mapRef.current
    if (!map || initialStyleRef.current === styleUrl) return
    initialStyleRef.current = styleUrl
    // Sin diff: el estilo nuevo llega limpio y 'style.load' vuelve a poner las capas propias
    map.setStyle(styleUrl, { diff: false })
  }, [styleUrl])

  // --- Datos → capas ---
  useEffect(() => {
    const map = mapRef.current
    if (!map || styleVersion === 0) return
    setNetworkData(map, network.lines, network.stations)
  }, [styleVersion, network.lines, network.stations])

  useEffect(() => {
    const map = mapRef.current
    if (!map || styleVersion === 0) return
    setHighlightedLine(map, highlightedLineId)
  }, [styleVersion, highlightedLineId])

  const selectedStationId = selectedStation?.id ?? null
  useEffect(() => {
    const map = mapRef.current
    if (!map || styleVersion === 0) return
    setSelectedStation(map, selectedStationId)
  }, [styleVersion, selectedStationId])

  // --- Cámara ---
  // Al resaltar una línea se encuadra entera, dejando sitio al panel. Una vez por línea: no al
  // ocultar otra red ni al cambiar de tema
  const framedLineRef = useRef<string | null>(null)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !highlightedLine) {
      framedLineRef.current = null
      return
    }
    if (framedLineRef.current === highlightedLine.id) return
    framedLineRef.current = highlightedLine.id
    const bounds = boundsOf(highlightedLine.path)
    if (!bounds) return
    map.fitBounds(bounds, { padding: uncoveredPadding(map), maxZoom: CLOSE_ZOOM })
  }, [highlightedLine])

  // La estación abierta tiene que verse: si queda bajo el panel o fuera de la vista (se ha abierto
  // desde un enlace), se lleva a la parte libre del mapa
  const shownStationRef = useRef<string | null>(null)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedStation || shownStationRef.current === selectedStation.id) return
    shownStationRef.current = selectedStation.id
    const lngLat: [number, number] = [selectedStation.lng, selectedStation.lat]
    const padding = uncoveredPadding(map)
    const { clientWidth: width, clientHeight: height } = map.getContainer()
    const point = map.project(lngLat)
    const visible =
      point.x >= padding.left && point.x <= width - padding.right && point.y >= padding.top && point.y <= height - padding.bottom
    if (visible) return
    map.easeTo({
      center: lngLat,
      // El centro de la parte libre, no el del mapa
      offset: [(padding.left - padding.right) / 2, (padding.top - padding.bottom) / 2],
      zoom: map.getBounds().contains(lngLat) ? map.getZoom() : Math.max(map.getZoom(), CLOSE_ZOOM),
    })
  }, [selectedStation])

  // --- Ubicación del usuario ---
  const userMarkerRef = useRef<Marker | null>(null)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !userCoords) return
    if (!userMarkerRef.current) {
      const dot = document.createElement('div')
      dot.className = 'user-dot'
      dot.setAttribute('role', 'img')
      dot.setAttribute('aria-label', t.map.userLocation)
      userMarkerRef.current = new Marker({ element: dot })
    }
    userMarkerRef.current.setLngLat([userCoords.lon, userCoords.lat]).addTo(map)
  }, [userCoords])
  useEffect(
    () => () => {
      userMarkerRef.current?.remove()
    },
    [],
  )

  const centeredRequestRef = useRef(0)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !userCoords || centerRequest === 0 || centeredRequestRef.current === centerRequest) return
    centeredRequestRef.current = centerRequest
    map.easeTo({ center: [userCoords.lon, userCoords.lat], zoom: Math.max(map.getZoom(), CLOSE_ZOOM) })
  }, [centerRequest, userCoords])

  const centerOnUser = () => {
    setLocateRequested(true)
    setCenterRequest((request) => request + 1)
    if (!userCoords) location.request()
  }

  const toggleNetwork = (toggled: MapNetwork) => {
    const next = new Set(hidden)
    if (next.has(toggled)) next.delete(toggled)
    else next.add(toggled)
    setHidden(next)
    saveHiddenNetworks(next)
    // Lo abierto de una red que se oculta se cierra
    updateParams({
      [STATION_PARAM]: selectedStation?.network === toggled ? null : selectedStation?.id,
      [LINE_PARAM]: highlightedLine?.network === toggled ? null : highlightedLine?.id,
    })
  }

  const selectStation = useCallback((stationId: string) => updateParams({ [STATION_PARAM]: stationId }), [updateParams])
  const closeStation = useCallback(() => updateParams({ [STATION_PARAM]: null }), [updateParams])
  const closeLine = useCallback(() => updateParams({ [LINE_PARAM]: null }), [updateParams])
  const toggleHighlight = useCallback(
    (lineId: string) => updateParams({ [LINE_PARAM]: lineId === highlightedLineId ? null : lineId }),
    [updateParams, highlightedLineId],
  )

  let notice: string | null = null
  if (locateRequested && location.status === 'unavailable') notice = t.map.locationUnavailable
  else if (network.failed.length > 0) {
    const names = network.failed.map((failed) => TRANSPORT_NAMES[failed]).join(', ')
    notice = `${t.map.networkError(names)} ${describeError(network.error, undefined, '').message}`.trim()
  }

  return (
    <>
      <h1 className="visually-hidden">{t.map.title}</h1>
      {/* El contenedor de MapLibre va dentro: su CSS le fija position: relative */}
      <div className="map" role="region" aria-label={t.map.ariaLabel}>
        <div ref={containerRef} className="map__canvas" />

        <div className="map__top">
          <div className="map-chips" role="group" aria-label={t.map.filtersLabel}>
            {MAP_NETWORKS.map((type) => (
              <button
                key={type}
                type="button"
                className="chip map-chip"
                aria-pressed={!hidden.has(type)}
                onClick={() => toggleNetwork(type)}
                style={{ '--chip-color': TRANSPORT_COLORS[type] } as CSSProperties}
              >
                <span className="chip__dot" aria-hidden="true" />
                {TRANSPORT_NAMES[type]}
              </button>
            ))}
          </div>
          {network.isPending && (
            <p className="map__notice" role="status">
              {t.map.loadingNetwork}
            </p>
          )}
          {notice && (
            <p className="map__notice" role="status">
              {notice}
              {network.failed.length > 0 && !(locateRequested && location.status === 'unavailable') && (
                <button type="button" className="map__notice-action" onClick={network.retry}>
                  {t.common.retry}
                </button>
              )}
            </p>
          )}
        </div>

        <div className="map__fabs">
          <button
            type="button"
            className="map-fab"
            onClick={centerOnUser}
            aria-label={t.map.centerLocation}
            title={t.map.centerLocation}
            disabled={location.status === 'locating'}
          >
            <MyLocationIcon size={22} />
          </button>
        </div>

        {selectedStation ? (
          <StationPanel
            key={selectedStation.id}
            station={selectedStation}
            stations={network.stations}
            linesById={linesById}
            highlightedLineId={highlightedLineId}
            onHighlightLine={toggleHighlight}
            onSelectStation={selectStation}
            onClose={closeStation}
          />
        ) : (
          highlightedLine && <LinePanel key={highlightedLine.id} line={highlightedLine} onClose={closeLine} />
        )}
      </div>
    </>
  )
}
