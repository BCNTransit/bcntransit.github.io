/**
 * Capas de MapLibre del mapa de la red: trazados de las líneas, estaciones y sus nombres. Viven lo
 * mismo que el estilo: al cambiar de tema (setStyle) hay que volver a llamar a [installNetworkLayers]
 * y volver a poner datos, resaltado y selección.
 *
 * - Los trazados van debajo de los nombres de calles y barrios del mapa base, para que se sigan
 *   leyendo; las estaciones y sus nombres, encima de todo.
 * - Con una línea resaltada el resto se atenúa y solo se ven los nombres de sus estaciones.
 * - Nombres: las correspondencias desde lejos; las demás al acercarse.
 * - Los trenes estimados de la línea resaltada, encima de todo.
 */
import type { ExpressionSpecification, FilterSpecification, GeoJSONSource, LineLayerSpecification, Map as MapLibreMap } from 'maplibre-gl'
import {
  isInterchange,
  labelPriority,
  lineDrawOrder,
  lineIdNeedle,
  lineIdsKey,
  type MapLine,
  type MapStation,
} from '../../lib/map'
import type { EstimatedTrain } from '../../lib/trains'

const LINES_SOURCE = 'network-lines'
const STATIONS_SOURCE = 'network-stations'
const TRAINS_SOURCE = 'network-trains'

const LINES_CASING_LAYER = 'network-lines-casing'
const LINES_LAYER = 'network-lines'
const LINE_HIGHLIGHT_LAYER = 'network-line-highlight'
const STATIONS_LAYER = 'network-stations'
const STATION_SELECTED_LAYER = 'network-station-selected'
const LABELS_MAJOR_LAYER = 'network-labels-major'
const LABELS_MINOR_LAYER = 'network-labels-minor'
const TRAINS_LAYER = 'network-trains'

/** Capas que responden al toque: primero los trenes, luego las estaciones (son más pequeñas), luego los trazados. */
export const TRAIN_LAYERS = [TRAINS_LAYER] as const
export const STATION_LAYERS = [STATIONS_LAYER] as const
export const LINE_LAYERS = [LINE_HIGHLIGHT_LAYER, LINES_LAYER] as const

/** Opacidad de lo que no es de la línea resaltada. */
const DIMMED_OPACITY = 0.22
const NONE: FilterSpecification = ['==', ['get', 'id'], '']

/** Valor según el zoom: fino viendo toda Cataluña, más grueso en la ciudad. */
const byZoom = (far: number, near: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 8, far, 14, near]

/** La fuente de los nombres: una del propio estilo (si no, MapLibre no tiene sus glifos). */
function labelFont(map: MapLibreMap): string[] {
  const fonts = (map.getStyle().layers ?? [])
    .map((layer) => (layer.type === 'symbol' ? layer.layout?.['text-font'] : undefined))
    .filter((font): font is string[] => Array.isArray(font))
  return fonts.find((font) => font.some((name) => name.includes('Medium'))) ?? fonts[0] ?? ['Open Sans Regular']
}

/**
 * Primera capa de nombres del mapa base que va después de toda la geometría. No vale "el primer
 * símbolo": Voyager tiene uno antes de calles y edificios.
 */
function firstBaseLabelLayer(map: MapLibreMap): string | undefined {
  const layers = map.getStyle().layers ?? []
  const index = layers.findIndex((layer, i) => layer.type === 'symbol' && layers.slice(i).every((next) => next.type === 'symbol'))
  return index >= 0 ? layers[index].id : undefined
}

/** Añade fuentes y capas al estilo actual. Idempotente. */
export function installNetworkLayers(map: MapLibreMap, isDark: boolean) {
  if (map.getSource(LINES_SOURCE)) return
  const casing = isDark ? '#1A1A1A' : '#FFFFFF'
  const stationFill = isDark ? '#1E1E1E' : '#FFFFFF'
  const interchangeStroke = isDark ? '#FFFFFF' : '#212121'
  const textColor = isDark ? '#FFFFFF' : '#1A1A1A'
  const empty = { type: 'FeatureCollection' as const, features: [] }

  map.addSource(LINES_SOURCE, { type: 'geojson', data: empty })
  map.addSource(STATIONS_SOURCE, { type: 'geojson', data: empty })
  map.addSource(TRAINS_SOURCE, { type: 'geojson', data: empty })

  const beforeLabels = firstBaseLabelLayer(map)
  const lineLayout: LineLayerSpecification['layout'] = { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', 'order'] }
  map.addLayer(
    {
      id: LINES_CASING_LAYER,
      type: 'line',
      source: LINES_SOURCE,
      layout: lineLayout,
      paint: { 'line-color': casing, 'line-width': byZoom(3, 8) },
    },
    beforeLabels,
  )
  map.addLayer(
    {
      id: LINES_LAYER,
      type: 'line',
      source: LINES_SOURCE,
      layout: lineLayout,
      paint: { 'line-color': ['get', 'color'], 'line-width': byZoom(1.6, 5) },
    },
    beforeLabels,
  )
  // La resaltada, más gruesa y encima de las que comparten vía con ella
  map.addLayer(
    {
      id: LINE_HIGHLIGHT_LAYER,
      type: 'line',
      source: LINES_SOURCE,
      filter: NONE,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': byZoom(3, 8) },
    },
    beforeLabels,
  )

  const interchange: ExpressionSpecification = ['==', ['get', 'interchange'], true]
  map.addLayer({
    id: STATIONS_LAYER,
    type: 'circle',
    source: STATIONS_SOURCE,
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, ['case', interchange, 2.5, 1.6], 14, ['case', interchange, 7, 5]],
      'circle-color': stationFill,
      'circle-stroke-color': ['case', interchange, interchangeStroke, ['get', 'color']],
      'circle-stroke-width': byZoom(1, 2.5),
    },
  })
  map.addLayer({
    id: STATION_SELECTED_LAYER,
    type: 'circle',
    source: STATIONS_SOURCE,
    filter: NONE,
    paint: {
      'circle-radius': byZoom(7, 11),
      'circle-color': stationFill,
      'circle-stroke-color': ['get', 'color'],
      'circle-stroke-width': 4,
    },
  })

  const font = labelFont(map)
  for (const [id, minzoom] of [
    [LABELS_MAJOR_LAYER, 10.5],
    [LABELS_MINOR_LAYER, 13],
  ] as const) {
    map.addLayer({
      id,
      type: 'symbol',
      source: STATIONS_SOURCE,
      minzoom,
      filter: labelFilter(id, null),
      layout: {
        'symbol-sort-key': ['get', 'priority'],
        'text-field': ['get', 'name'],
        'text-font': font,
        'text-size': byZoom(10, 12.5),
        'text-anchor': 'top',
        'text-offset': [0, 0.7],
        'text-max-width': 8,
        'text-optional': true,
      },
      paint: {
        'text-color': textColor,
        'text-halo-color': casing,
        'text-halo-width': 1.6,
        // Recién pasado el zoom mínimo, aparecen poco a poco
        'text-opacity': ['interpolate', ['linear'], ['zoom'], minzoom, 0, minzoom + 0.6, 1],
      },
    })
  }

  // Trenes: un círculo del color de la línea con una flecha hacia donde va. Siempre visibles, sin
  // quitar sitio a los nombres
  map.addLayer({
    id: TRAINS_LAYER,
    type: 'symbol',
    source: TRAINS_SOURCE,
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.55, 13, 0.85, 16, 1],
      'icon-rotate': ['get', 'bearing'],
      'icon-rotation-alignment': 'map',
      // A la derecha de su marcha, como en vía doble: los de sentidos contrarios no se tapan
      'icon-offset': [7, 0],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  })
}

/** Sin línea resaltada: correspondencias (de lejos) y el resto (de cerca). Con ella, solo las suyas. */
function labelFilter(layer: typeof LABELS_MAJOR_LAYER | typeof LABELS_MINOR_LAYER, highlightedLineId: string | null): FilterSpecification {
  if (highlightedLineId) {
    return layer === LABELS_MAJOR_LAYER ? ['in', lineIdNeedle(highlightedLineId), ['get', 'lineKey']] : NONE
  }
  return ['==', ['get', 'interchange'], layer === LABELS_MAJOR_LAYER]
}

/** Pinta los trazados y las estaciones (ya filtrados por red). */
export function setNetworkData(map: MapLibreMap, lines: readonly MapLine[], stations: readonly MapStation[]) {
  map.getSource<GeoJSONSource>(LINES_SOURCE)?.setData({
    type: 'FeatureCollection',
    features: lines
      .filter((line) => line.path.length > 1)
      .map((line) => ({
        type: 'Feature' as const,
        geometry: { type: 'LineString' as const, coordinates: line.path },
        properties: { id: line.id, name: line.name, color: line.color, order: lineDrawOrder(line.network) },
      })),
  })
  map.getSource<GeoJSONSource>(STATIONS_SOURCE)?.setData({
    type: 'FeatureCollection',
    features: stations.map((station) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [station.lng, station.lat] },
      properties: {
        id: station.id,
        name: station.name,
        color: station.color,
        interchange: isInterchange(station),
        lineKey: lineIdsKey(station.lineIds),
        priority: labelPriority(station),
      },
    })),
  })
}

/** Resalta una línea (o ninguna): el resto de trazados y estaciones se atenúa. */
export function setHighlightedLine(map: MapLibreMap, lineId: string | null) {
  if (!map.getLayer(LINES_LAYER)) return
  const lineOpacity: ExpressionSpecification | number = lineId ? ['case', ['==', ['get', 'id'], lineId], 1, DIMMED_OPACITY] : 1
  const stationOpacity: ExpressionSpecification | number = lineId
    ? ['case', ['in', lineIdNeedle(lineId), ['get', 'lineKey']], 1, DIMMED_OPACITY]
    : 1
  map.setPaintProperty(LINES_LAYER, 'line-opacity', lineOpacity)
  map.setPaintProperty(LINES_CASING_LAYER, 'line-opacity', lineOpacity)
  map.setFilter(LINE_HIGHLIGHT_LAYER, lineId ? ['==', ['get', 'id'], lineId] : NONE)
  map.setPaintProperty(STATIONS_LAYER, 'circle-opacity', stationOpacity)
  map.setPaintProperty(STATIONS_LAYER, 'circle-stroke-opacity', stationOpacity)
  map.setFilter(LABELS_MAJOR_LAYER, labelFilter(LABELS_MAJOR_LAYER, lineId))
  map.setFilter(LABELS_MINOR_LAYER, labelFilter(LABELS_MINOR_LAYER, lineId))
}

/** Marca la estación abierta en el panel (o ninguna). */
export function setSelectedStation(map: MapLibreMap, stationId: string | null) {
  if (map.getLayer(STATION_SELECTED_LAYER)) map.setFilter(STATION_SELECTED_LAYER, stationId ? ['==', ['get', 'id'], stationId] : NONE)
}

/** Lado del icono de tren, en píxeles CSS (se dibuja al doble para pantallas densas). */
const TRAIN_ICON_PX = 26
const TRAIN_ICON_RATIO = 2

/** Icono de tren de un color: círculo con borde blanco y una flecha hacia arriba (el rumbo lo gira). */
function trainIcon(color: string): ImageData | null {
  const size = TRAIN_ICON_PX * TRAIN_ICON_RATIO
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) return null
  context.scale(TRAIN_ICON_RATIO, TRAIN_ICON_RATIO)
  const center = TRAIN_ICON_PX / 2
  // Contorno oscuro fino: con colores claros (S2, tram) sobre el mapa claro también se ve
  context.beginPath()
  context.arc(center, center, center - 0.75, 0, Math.PI * 2)
  context.fillStyle = 'rgb(0 0 0 / 0.35)'
  context.fill()
  context.beginPath()
  context.arc(center, center, center - 2, 0, Math.PI * 2)
  context.fillStyle = color
  context.fill()
  context.lineWidth = 2.5
  context.strokeStyle = '#FFFFFF'
  context.stroke()
  // Flecha
  context.beginPath()
  context.moveTo(center, 6)
  context.lineTo(center + 6, center + 5)
  context.lineTo(center, center + 1.5)
  context.lineTo(center - 6, center + 5)
  context.closePath()
  context.fillStyle = '#FFFFFF'
  context.fill()
  return context.getImageData(0, 0, size, size)
}

function ensureTrainIcon(map: MapLibreMap, color: string): string | null {
  const id = `train-${color}`
  if (map.hasImage(id)) return id
  const image = trainIcon(color)
  if (!image) return null
  map.addImage(id, image, { pixelRatio: TRAIN_ICON_RATIO })
  return id
}

/** Pinta los trenes de la línea resaltada (lista vacía: ninguno). */
export function setTrainData(map: MapLibreMap, trains: readonly EstimatedTrain[], color: string) {
  const source = map.getSource<GeoJSONSource>(TRAINS_SOURCE)
  if (!source) return
  const icon = trains.length > 0 ? ensureTrainIcon(map, color) : null
  source.setData({
    type: 'FeatureCollection',
    features: icon
      ? trains.map((train) => ({
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [train.lng, train.lat] },
          properties: { id: train.id, icon, bearing: train.bearing },
        }))
      : [],
  })
}
