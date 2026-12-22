/**
 * Capas de MapLibre del mapa principal: estaciones, círculo de búsqueda y selección. Viven lo mismo
 * que el estilo: al cambiar de tema (setStyle) hay que volver a llamar a [installStationLayers].
 *
 * - Bus: puntos pequeños sin texto (son muchos).
 * - Resto: icono con el nombre (o la disponibilidad de Bicing) debajo; las etiquetas que chocan se
 *   ocultan por prioridad ([LABEL_PRIORITY]) y los iconos se ven siempre. Las bicis van en una capa
 *   por debajo: MapLibre coloca antes las etiquetas de las capas de arriba, y así un icono de Bicing
 *   no tapa una boca de metro.
 */
import type { ExpressionSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'
import type { Coords } from '../../api/queries'
import type { NearbyStation } from '../../api/types'
import {
  circleRing,
  isBikeSharing,
  LABEL_PRIORITY,
  MAP_FILTER_COLORS,
  MAP_FILTER_INITIALS,
  MAP_FILTER_TYPES,
  mapFilterTypeOf,
  nearbyBikes,
  stationKey,
  type MapFilterType,
} from '../../lib/map'

/** De abajo arriba: bus, bici compartida y el resto (metro, tren, tram encima de todo). */
export const STATION_LAYERS = ['stations-bus', 'stations-bike', 'stations'] as const

const STATIONS_SOURCE = 'stations'
const RADIUS_SOURCE = 'search-radius'
const RADIUS_FILL_LAYER = 'search-radius-fill'
const RADIUS_LINE_LAYER = 'search-radius-line'

/** Diámetro del icono de cada red en px CSS (proporciones de `getMarkerSize` de la app). */
const ICON_SIZE: Record<MapFilterType, number> = {
  metro: 28,
  tram: 25,
  rodalies: 24,
  fgc: 24,
  bicing: 22,
  ambici: 22,
  bus: 14,
}

const TEXT_SIZE = 11
const SELECTED_SCALE = 1.4
const RADIUS_COLOR = '#C62828'

const imageId = (type: MapFilterType) => `station-${type}`

/** Icono de la red dibujado en un canvas: círculo de su color, borde blanco y la inicial. */
function drawIcon(type: MapFilterType, pixelRatio: number): ImageData {
  const size = Math.round((ICON_SIZE[type] + 4) * pixelRatio)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const center = size / 2
  ctx.beginPath()
  ctx.arc(center, center, center - pixelRatio, 0, Math.PI * 2)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(center, center, center - 2.5 * pixelRatio, 0, Math.PI * 2)
  ctx.fillStyle = MAP_FILTER_COLORS[type]
  ctx.fill()
  // El bus es un punto: con tantas paradas, una letra diminuta solo ensucia
  if (type !== 'bus') {
    const text = MAP_FILTER_INITIALS[type]
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `700 ${Math.round(size * (text.length > 2 ? 0.27 : 0.4))}px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, center, center + pixelRatio * 0.5)
  }
  return ctx.getImageData(0, 0, size, size)
}

/** La fuente de las etiquetas: una del propio estilo (si no, MapLibre no tiene sus glifos). */
function labelFont(map: MapLibreMap): string[] {
  const fonts = (map.getStyle().layers ?? [])
    .map((layer) => (layer.type === 'symbol' ? layer.layout?.['text-font'] : undefined))
    .filter((font): font is string[] => Array.isArray(font))
  return fonts.find((font) => font.some((name) => name.includes('Medium'))) ?? fonts[0] ?? ['Open Sans Regular']
}

/** Distancia (em) del centro del icono al texto, para que la etiqueta quede justo debajo. */
const labelOffset: ExpressionSpecification = [
  'match',
  ['get', 'type'],
  ...MAP_FILTER_TYPES.flatMap((type) => [type, ['literal', [0, (ICON_SIZE[type] / 2 + 3) / TEXT_SIZE]]]),
  ['literal', [0, 1.2]],
] as unknown as ExpressionSpecification

const iconSize = (selectedKey: string | null): ExpressionSpecification => [
  'case',
  ['==', ['get', 'key'], selectedKey ?? ''],
  SELECTED_SCALE,
  1,
]

/** Añade iconos, fuentes y capas al estilo actual. Idempotente. */
export function installStationLayers(map: MapLibreMap, isDark: boolean) {
  const pixelRatio = Math.max(2, Math.ceil(window.devicePixelRatio || 1))
  for (const type of MAP_FILTER_TYPES) {
    if (!map.hasImage(imageId(type))) map.addImage(imageId(type), drawIcon(type, pixelRatio), { pixelRatio })
  }

  if (!map.getSource(RADIUS_SOURCE)) {
    map.addSource(RADIUS_SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    // Encima de calles y edificios, pero debajo de las etiquetas del estilo para que sigan leyéndose.
    // No vale "debajo del primer símbolo": Voyager tiene uno antes de calles y edificios
    const layers = map.getStyle().layers ?? []
    const firstLabelAfterGeometry = layers.findIndex(
      (layer, index) => layer.type === 'symbol' && layers.slice(index).every((next) => next.type === 'symbol'),
    )
    const beforeId = firstLabelAfterGeometry >= 0 ? layers[firstLabelAfterGeometry].id : undefined
    map.addLayer(
      { id: RADIUS_FILL_LAYER, type: 'fill', source: RADIUS_SOURCE, paint: { 'fill-color': RADIUS_COLOR, 'fill-opacity': 0.06 } },
      beforeId,
    )
    map.addLayer(
      {
        id: RADIUS_LINE_LAYER,
        type: 'line',
        source: RADIUS_SOURCE,
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': RADIUS_COLOR, 'line-width': 2, 'line-opacity': 0.7, 'line-dasharray': [2, 2] },
      },
      beforeId,
    )
  }

  if (!map.getSource(STATIONS_SOURCE)) {
    map.addSource(STATIONS_SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    map.addLayer({
      id: 'stations-bus',
      type: 'symbol',
      source: STATIONS_SOURCE,
      filter: ['==', ['get', 'type'], 'bus'],
      layout: {
        'icon-image': imageId('bus'),
        'icon-size': iconSize(null),
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    })
    for (const layer of ['stations-bike', 'stations'] as const) {
      const bikes = layer === 'stations-bike'
      map.addLayer({
        id: layer,
        type: 'symbol',
        source: STATIONS_SOURCE,
        filter: bikes ? ['in', ['get', 'type'], ['literal', ['bicing', 'ambici']]] : ['!', ['in', ['get', 'type'], ['literal', ['bus', 'bicing', 'ambici']]]],
        layout: {
          'icon-image': ['concat', 'station-', ['get', 'type']],
          'icon-size': iconSize(null),
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['get', 'priority'],
          'text-field': ['get', 'label'],
          'text-font': labelFont(map),
          'text-size': TEXT_SIZE,
          'text-anchor': 'top',
          'text-offset': labelOffset,
          'text-max-width': 9,
          'text-optional': true,
        },
        paint: {
          'text-color': isDark ? '#FFFFFF' : '#333333',
          'text-halo-color': isDark ? '#333333' : '#FFFFFF',
          'text-halo-width': 2,
          // Muy alejado, los nombres no caben: se desvanecen
          'text-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1],
        },
      })
    }
  }
}

/** Pinta [stations] (ya filtradas). [bikeLabel] da la etiqueta de las de bici compartida. */
export function setStations(map: MapLibreMap, stations: readonly NearbyStation[], bikeLabel: (bikes: number, docks: number) => string) {
  const source = map.getSource<GeoJSONSource>(STATIONS_SOURCE)
  if (!source) return
  source.setData({
    type: 'FeatureCollection',
    features: stations.flatMap((station) => {
      const type = mapFilterTypeOf(station)
      if (!type || !station.coordinates) return []
      const [lat, lon] = station.coordinates
      return [
        {
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [lon, lat] },
          properties: {
            key: stationKey(station),
            type,
            priority: LABEL_PRIORITY[type],
            // Una línea ("5 bicis · 26 plazas"): el detalle eléctrica/mecánica está en la ficha
            label: isBikeSharing(type) ? bikeLabel(nearbyBikes(station), Math.max(0, station.slots ?? 0)) : station.station_name,
          },
        },
      ]
    }),
  })
}

/** Resalta la estación seleccionada (o ninguna). */
export function setSelectedStation(map: MapLibreMap, key: string | null) {
  for (const layer of STATION_LAYERS) {
    if (map.getLayer(layer)) map.setLayoutProperty(layer, 'icon-size', iconSize(key))
  }
}

/** Dibuja el círculo de búsqueda, o lo quita si [center] es null. */
export function setSearchRadius(map: MapLibreMap, center: Coords | null, radiusKm: number) {
  map.getSource<GeoJSONSource>(RADIUS_SOURCE)?.setData({
    type: 'FeatureCollection',
    features: center
      ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [circleRing(center, radiusKm * 1000)] } }]
      : [],
  })
}

/**
 * Enseña u oculta el círculo sin tocar sus datos: mientras se arrastra el mapa lo sustituye la lupa,
 * y cambiar la visibilidad se aplica en el siguiente fotograma (el GeoJSON tarda más).
 */
export function setSearchRadiusVisible(map: MapLibreMap, visible: boolean) {
  for (const layer of [RADIUS_FILL_LAYER, RADIUS_LINE_LAYER]) {
    if (map.getLayer(layer)) map.setLayoutProperty(layer, 'visibility', visible ? 'visible' : 'none')
  }
}
