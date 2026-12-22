/**
 * Capas de MapLibre del mapa de la red: trazados de las líneas, estaciones y sus nombres. Viven lo
 * mismo que el estilo: al cambiar de tema (setStyle) hay que volver a llamar a [installNetworkLayers]
 * y volver a poner datos, resaltado y selección.
 *
 * - Los trazados van debajo de los nombres de calles y barrios del mapa base, para que se sigan
 *   leyendo; las estaciones y sus nombres, encima de todo.
 * - Con una línea resaltada el resto se atenúa y solo se ven los nombres de sus estaciones.
 * - Nombres: las correspondencias desde lejos; las demás al acercarse.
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

const LINES_SOURCE = 'network-lines'
const STATIONS_SOURCE = 'network-stations'

const LINES_CASING_LAYER = 'network-lines-casing'
const LINES_LAYER = 'network-lines'
const LINE_HIGHLIGHT_LAYER = 'network-line-highlight'
const STATIONS_LAYER = 'network-stations'
const STATION_SELECTED_LAYER = 'network-station-selected'
const LABELS_MAJOR_LAYER = 'network-labels-major'
const LABELS_MINOR_LAYER = 'network-labels-minor'

/** Capas que responden al toque: primero las estaciones (son más pequeñas), luego los trazados. */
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
