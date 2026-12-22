import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl, type MapMouseEvent } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useMapStations, type Coords } from '../api/queries'
import type { NearbyStation } from '../api/types'
import { MyLocationIcon, RefreshIcon } from '../components/Icons'
import { config } from '../config'
import { useIsDarkMode } from '../hooks/useColorScheme'
import { useGeolocation } from '../hooks/useGeolocation'
import { t } from '../i18n'
import { describeError } from '../lib/errorMessages'
import {
  AUTO_SEARCH_IDLE_MS,
  DEFAULT_RADIUS_KM,
  distanceMeters,
  isTooFarOut,
  isVisible,
  loadHiddenTypes,
  loupeRadiusPx,
  MAP_FILTER_COLORS,
  MAP_FILTER_NAMES,
  MAP_FILTER_TYPES,
  mapFilterTypeOf,
  radiusExpansionsFrom,
  saveHiddenTypes,
  shouldSearch,
  stationKey,
  type MapFilterType,
} from '../lib/map'
import { formatDistance } from '../lib/search'
import { StationSheet } from './map/StationSheet'
import {
  installStationLayers,
  setSearchRadius,
  setSearchRadiusVisible,
  setSelectedStation,
  setStations,
  STATION_LAYERS,
} from './map/stationLayers'

// MapLibre busca su worker junto a su propio módulo, que Vite renombra al empaquetar
setWorkerUrl(workerUrl)

const SEARCH_RADII_KM = [DEFAULT_RADIUS_KM, ...radiusExpansionsFrom(DEFAULT_RADIUS_KM)]
/** Zoom inicial y mínimo al centrar en el usuario: se ve el radio de búsqueda entero. */
const USER_ZOOM = config.mapZoom
/** Margen (px) alrededor del toque: las paradas de bus son puntos pequeños. */
const TAP_TOLERANCE_PX = 6

const DEFAULT_CENTER: Coords = { lat: config.mapCenter.lat, lon: config.mapCenter.lng }

/** ~10 m: la misma clave de caché aunque el centro se mueva unos píxeles. */
const roundCoords = ({ lat, lon }: Coords): Coords => ({ lat: Math.round(lat * 10_000) / 10_000, lon: Math.round(lon * 10_000) / 10_000 })

const sameCoords = (a: Coords, b: Coords) => a.lat === b.lat && a.lon === b.lon

interface SearchArea {
  center: Coords
  /** Avisar si hubo que ampliar el radio: no tras mover el mapa (salta en cada parada y el círculo ya lo enseña). */
  announce: boolean
}

/** Dónde estaba el mapa al salir de la pestaña, para volver al mismo sitio. */
let lastView: { center: Coords; zoom: number; search: SearchArea } | null = null

/**
 * Inicio: estaciones alrededor del centro del mapa (o del usuario) con un radio de búsqueda. Al mover
 * el mapa y pararlo se busca en la nueva zona; al tocar una estación se abre su ficha.
 */
export default function MapPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const loupeRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  // Movimientos de cámara de la propia web (centrar en el usuario): no buscan ni enseñan la lupa
  const centerMapRef = useRef<(center: Coords) => void>(() => {})
  const isDark = useIsDarkMode()
  const styleUrl = isDark ? config.mapStyles.dark : config.mapStyles.light
  // El estilo con el que se creó el mapa: los cambios posteriores van por setStyle
  const initialStyleRef = useRef(styleUrl)
  const isDarkRef = useRef(isDark)
  // Cambia cada vez que se carga un estilo: hay que volver a pintar las capas propias
  const [styleVersion, setStyleVersion] = useState(0)

  const location = useGeolocation()
  const userCoords = location.status === 'ready' ? location.coords : null
  const [locateRequested, setLocateRequested] = useState(false)
  // Mientras sea true, el mapa se centra en el usuario cuando llega su ubicación
  const [followUser, setFollowUser] = useState(lastView === null)

  const [hiddenTypes, setHiddenTypes] = useState(loadHiddenTypes)
  const [search, setSearch] = useState<SearchArea>(() => lastView?.search ?? { center: userCoords ?? DEFAULT_CENTER, announce: true })
  const [tooFarOut, setTooFarOut] = useState(false)
  const [selected, setSelected] = useState<NearbyStation | null>(null)

  // Llega (o cambia) la ubicación: si se sigue al usuario, se busca a su alrededor
  const [seenUserCoords, setSeenUserCoords] = useState(userCoords)
  if (userCoords !== seenUserCoords) {
    setSeenUserCoords(userCoords)
    if (userCoords && followUser && !sameCoords(search.center, userCoords)) setSearch({ center: userCoords, announce: true })
  }

  const hasVisible = (stations: NearbyStation[]) => stations.some((station) => isVisible(station, hiddenTypes))
  const query = useMapStations(search.center, SEARCH_RADII_KM, hasVisible)
  const data = query.data
  const visibleStations = useMemo(() => (data?.stations ?? []).filter((station) => isVisible(station, hiddenTypes)), [data, hiddenTypes])
  const selectedKey = selected ? stationKey(selected) : null

  // Lo que necesitan los manejadores de MapLibre, que se registran una sola vez
  const stationsRef = useRef(new Map<string, NearbyStation>())
  const searchRef = useRef(search)
  useEffect(() => {
    stationsRef.current = new Map(visibleStations.map((station) => [stationKey(station), station]))
  }, [visibleStations])
  useEffect(() => {
    searchRef.current = search
  }, [search])
  useEffect(() => {
    isDarkRef.current = isDark
  }, [isDark])

  // --- Mapa y manejadores ---
  useEffect(() => {
    if (!containerRef.current) return
    const map = new MapLibreMap({
      container: containerRef.current,
      style: initialStyleRef.current,
      center: lastView ? [lastView.center.lon, lastView.center.lat] : [config.mapCenter.lng, config.mapCenter.lat],
      // Cerca: a zoom 13 el radio de 500 m es un punto
      zoom: lastView?.zoom ?? USER_ZOOM,
      attributionControl: { compact: true },
    })
    map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right')
    mapRef.current = map

    map.on('style.load', () => {
      installStationLayers(map, isDarkRef.current)
      setStyleVersion((version) => version + 1)
    })

    // Toque: la estación más cercana bajo el dedo, o cerrar la ficha si no hay ninguna
    map.on('click', (event: MapMouseEvent) => {
      const layers = STATION_LAYERS.filter((layer) => map.getLayer(layer))
      const { x, y } = event.point
      const features = layers.length
        ? map.queryRenderedFeatures(
            [
              [x - TAP_TOLERANCE_PX, y - TAP_TOLERANCE_PX],
              [x + TAP_TOLERANCE_PX, y + TAP_TOLERANCE_PX],
            ],
            { layers },
          )
        : []
      const key = features[0]?.properties?.key as string | undefined
      setSelected((key && stationsRef.current.get(key)) || null)
    })
    for (const layer of STATION_LAYERS) {
      map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'))
      map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''))
    }

    // Búsqueda automática: mientras el usuario mueve el mapa, la lupa sigue el centro; al pararlo, se
    // busca en la nueva zona si se ha movido lo bastante. Los movimientos de la app (centrar) no cuentan.
    // No vale mirar `originalEvent`: el zoom con rueda o con los botones acaba sin él
    let appMoving = false
    let userMoving = false
    centerMapRef.current = ({ lat, lon }) => {
      appMoving = true
      map.easeTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), USER_ZOOM) })
    }
    // Cualquier gesto interrumpe el movimiento de la app y pasa a ser del usuario
    for (const input of ['mousedown', 'touchstart', 'wheel'] as const) {
      map.on(input, () => {
        appMoving = false
      })
    }
    let searchTimer: ReturnType<typeof setTimeout> | undefined
    const updateLoupe = () => {
      const loupe = loupeRef.current
      if (!loupe) return
      const diameter = 2 * loupeRadiusPx(DEFAULT_RADIUS_KM, map.getCenter().lat, map.getZoom())
      loupe.style.width = loupe.style.height = `${diameter}px`
    }
    const showLoupe = (visible: boolean) => {
      loupeRef.current?.classList.toggle('map__loupe--visible', visible)
      setSearchRadiusVisible(map, !visible)
    }
    map.on('movestart', () => {
      if (appMoving) return
      userMoving = true
      clearTimeout(searchTimer)
      updateLoupe()
      showLoupe(true)
    })
    map.on('move', () => {
      if (userMoving) updateLoupe()
    })
    map.on('moveend', () => {
      const { lat, lng } = map.getCenter()
      const zoom = map.getZoom()
      setTooFarOut(isTooFarOut(DEFAULT_RADIUS_KM, lat, zoom))
      if (appMoving) {
        appMoving = false
        return
      }
      if (!userMoving) return
      userMoving = false
      searchTimer = setTimeout(() => {
        const center = roundCoords({ lat, lon: lng })
        const moved = distanceMeters(searchRef.current.center, center)
        if (shouldSearch(moved, DEFAULT_RADIUS_KM, lat, zoom)) {
          setFollowUser(false)
          // El círculo salta ya a la nueva zona; el radio definitivo llega con los datos
          setSearchRadius(map, center, DEFAULT_RADIUS_KM)
          setSearch({ center, announce: false })
        }
        showLoupe(false)
      }, AUTO_SEARCH_IDLE_MS)
    })

    return () => {
      clearTimeout(searchTimer)
      const center = map.getCenter()
      lastView = { center: { lat: center.lat, lon: center.lng }, zoom: map.getZoom(), search: searchRef.current }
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
    setStations(map, visibleStations, t.bicing.compact)
  }, [styleVersion, visibleStations])

  useEffect(() => {
    const map = mapRef.current
    if (!map || styleVersion === 0) return
    setSelectedStation(map, selectedKey)
  }, [styleVersion, selectedKey])

  const sameArea = data && sameCoords(data.center, search.center)
  const radiusKm = sameArea ? data.radiusKm : DEFAULT_RADIUS_KM
  useEffect(() => {
    const map = mapRef.current
    if (!map || styleVersion === 0) return
    setSearchRadius(map, search.center, radiusKm)
  }, [styleVersion, search.center, radiusKm])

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

  useEffect(() => {
    const map = mapRef.current
    if (!map || !userCoords || !followUser) return
    centerMapRef.current(userCoords)
  }, [userCoords, followUser])
  useEffect(
    () => () => {
      userMarkerRef.current?.remove()
    },
    [],
  )

  const centerOnUser = useCallback(() => {
    setFollowUser(true)
    setLocateRequested(true)
    if (!userCoords) {
      location.request()
      return
    }
    centerMapRef.current(userCoords)
    setSearch((current) => (sameCoords(current.center, userCoords) ? current : { center: userCoords, announce: true }))
  }, [location, userCoords])

  const toggleType = (type: MapFilterType) => {
    const next = new Set(hiddenTypes)
    if (next.has(type)) next.delete(type)
    else next.add(type)
    setHiddenTypes(next)
    saveHiddenTypes(next)
    if (selected && mapFilterTypeOf(selected) === type) setSelected(null)
  }

  const closeSheet = useCallback(() => setSelected(null), [])

  // --- Estado de la búsqueda (un aviso cada vez, el más importante) ---
  const settled = data && !query.isPlaceholderData
  let notice: string | null = null
  if (locateRequested && location.status === 'unavailable') notice = t.map.locationUnavailable
  else if (tooFarOut) notice = t.map.zoomInToSearch
  else if (query.isError) notice = describeError(query.error, undefined, t.map.stationsError).message
  else if (settled && visibleStations.length === 0) notice = t.map.noNearbyStations
  else if (settled && search.announce && data.radiusKm > DEFAULT_RADIUS_KM) {
    notice = t.map.radiusExpanded(formatDistance(DEFAULT_RADIUS_KM), formatDistance(data.radiusKm))
  }

  return (
    <>
      <h1 className="visually-hidden">{t.map.title}</h1>
      {/* El contenedor de MapLibre va dentro: su CSS le fija position: relative */}
      <div className="map" role="region" aria-label={t.map.ariaLabel}>
        <div ref={containerRef} className="map__canvas" />
        <div ref={loupeRef} className="map__loupe" aria-hidden="true" />

        <div className="map__top">
          <div className="map-chips" role="group" aria-label={t.map.filtersLabel}>
            {MAP_FILTER_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                className="chip map-chip"
                aria-pressed={!hiddenTypes.has(type)}
                onClick={() => toggleType(type)}
                style={{ '--chip-color': MAP_FILTER_COLORS[type] } as CSSProperties}
              >
                <span className="chip__dot" aria-hidden="true" />
                {MAP_FILTER_NAMES[type]}
              </button>
            ))}
          </div>
          {query.isFetching && data && <div className="map__progress" role="progressbar" aria-label={t.map.loadingStations} />}
          {notice && (
            <p className="map__notice" role="status">
              {notice}
            </p>
          )}
          {query.isPending && !tooFarOut && (
            <p className="map__notice" role="status">
              {t.map.loadingStations}
            </p>
          )}
        </div>

        <div className="map__fabs">
          <button
            type="button"
            className="map-fab"
            onClick={() => query.refetch()}
            aria-label={t.map.refresh}
            title={t.map.refresh}
            disabled={query.isFetching}
          >
            <RefreshIcon size={22} />
          </button>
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

        {selected && <StationSheet key={selectedKey} station={selected} onClose={closeSheet} />}
      </div>
    </>
  )
}
