import { useEffect, useRef } from 'react'
import { Map as MapLibreMap, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { config } from '../config'
import { useIsDarkMode } from '../hooks/useColorScheme'
import { t } from '../i18n'

// MapLibre busca su worker junto a su propio módulo, que Vite renombra al empaquetar
setWorkerUrl(workerUrl)

/** Inicio: mapa de Barcelona con el estilo de CARTO claro u oscuro según el sistema. */
export default function MapPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const isDark = useIsDarkMode()
  const styleUrl = isDark ? config.mapStyles.dark : config.mapStyles.light
  // El estilo con el que se creó el mapa: los cambios posteriores van por setStyle
  const initialStyleRef = useRef(styleUrl)

  useEffect(() => {
    if (!containerRef.current) return
    const map = new MapLibreMap({
      container: containerRef.current,
      style: initialStyleRef.current,
      center: [config.mapCenter.lng, config.mapCenter.lat],
      zoom: config.mapZoom,
      attributionControl: { compact: true },
    })
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    mapRef.current = map
    return () => {
      mapRef.current = null
      map.remove()
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || initialStyleRef.current === styleUrl) return
    initialStyleRef.current = styleUrl
    map.setStyle(styleUrl)
  }, [styleUrl])

  return (
    <>
      <h1 className="visually-hidden">{t.map.title}</h1>
      {/* El contenedor de MapLibre va dentro: su CSS le fija position: relative */}
      <div className="map" role="region" aria-label={t.map.ariaLabel}>
        <div ref={containerRef} className="map__canvas" />
      </div>
    </>
  )
}
