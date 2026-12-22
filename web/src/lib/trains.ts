/**
 * Trenes de una línea situados en el mapa a partir de sus llegadas. El backend no da posiciones a la
 * clave web: se pide la próxima llegada de la línea en cada estación y, como los viajes en tiempo real
 * llevan el mismo id en todas, se sabe a qué estación va cada tren y cuánto le falta. Con eso se
 * coloca entre la estación anterior y esa, en proporción al tiempo. Es una estimación: el tren puede
 * estar parado en un túnel y aquí se verá avanzar.
 *
 * El sentido de la marcha sale de los propios horarios (la estación a la que llega antes y la
 * siguiente), no del campo `direction`: no significa lo mismo en todas las redes.
 */
import type { LineRoute, Station } from '../api/types'
import type { LngLat, MapNetwork } from './map'

/** Un tren que ya ha llegado sigue contando como "en la estación" este rato. */
export const AT_STATION_GRACE_SECONDS = 30

/** Tiempo entre dos estaciones cuando el propio viaje no lo dice. */
const DEFAULT_SEGMENT_SECONDS: Record<MapNetwork, number> = { metro: 90, tram: 100, fgc: 150, rodalies: 240 }
const MIN_SEGMENT_SECONDS = 30
const MAX_SEGMENT_SECONDS = 900

/** Un tren que sale de cabecera se enseña en ella solo si sale pronto (si no, puede estar en cocheras). */
const TERMINUS_DEPARTURE_WINDOW_SECONDS = 120

/** Una estación más lejos que esto del trazado no se proyecta sobre él: se va en línea recta. */
const MAX_STATION_OFFSET_M = 800

export interface TrainStation {
  id: string
  name: string
  lng: number
  lat: number
}

export interface EstimatedTrain {
  /** Id del viaje: estable entre refrescos. */
  id: string
  lng: number
  lat: number
  /** Rumbo en grados desde el norte, en sentido horario. */
  bearing: number
  destination: string
  nextStationId: string
  nextStationName: string
  /** Epoch en segundos de la llegada a la próxima estación. */
  arrival: number
  /** Parado en la estación (o a punto de llegar). */
  atStation: boolean
}

/** Estaciones de una línea en orden de recorrido, sin repetidas ni sin coordenadas. */
export function trainStationsInOrder(stations: readonly Station[]): TrainStation[] {
  const seen = new Set<string>()
  return stations
    .map((station, index) => ({ station, order: station.order ?? index }))
    .sort((a, b) => a.order - b.order)
    .flatMap(({ station }) => {
      if (seen.has(station.id) || !Number.isFinite(station.latitude) || !Number.isFinite(station.longitude)) return []
      seen.add(station.id)
      return [{ id: station.id, name: station.name, lng: station.longitude, lat: station.latitude }]
    })
}

// --- Geometría (aproximación plana en metros: sobra a escala de una línea) -------------------------

const M_PER_DEG_LAT = 111_320

function toMeters(point: LngLat, refLat: number): [number, number] {
  return [point[0] * M_PER_DEG_LAT * Math.cos((refLat * Math.PI) / 180), point[1] * M_PER_DEG_LAT]
}

function bearingBetween(from: LngLat, to: LngLat): number {
  const [x1, y1] = toMeters(from, from[1])
  const [x2, y2] = toMeters(to, from[1])
  const degrees = (Math.atan2(x2 - x1, y2 - y1) * 180) / Math.PI
  return (degrees + 360) % 360
}

function lerp(a: LngLat, b: LngLat, fraction: number): LngLat {
  return [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction]
}

/** Trazado con la distancia acumulada de cada vértice, para moverse por él en metros. */
interface MeasuredPath {
  points: LngLat[]
  cumulative: number[]
  refLat: number
}

function measure(path: readonly LngLat[]): MeasuredPath | null {
  if (path.length < 2) return null
  const refLat = path[0][1]
  const cumulative = [0]
  for (let i = 1; i < path.length; i++) {
    const [x1, y1] = toMeters(path[i - 1], refLat)
    const [x2, y2] = toMeters(path[i], refLat)
    cumulative.push(cumulative[i - 1] + Math.hypot(x2 - x1, y2 - y1))
  }
  return { points: [...path], cumulative, refLat }
}

/** Distancia a lo largo del trazado del punto más cercano a [point], y a cuántos metros queda. */
function project(path: MeasuredPath, point: LngLat): { along: number; offset: number } {
  const [px, py] = toMeters(point, path.refLat)
  let best = { along: 0, offset: Infinity }
  for (let i = 1; i < path.points.length; i++) {
    const [ax, ay] = toMeters(path.points[i - 1], path.refLat)
    const [bx, by] = toMeters(path.points[i], path.refLat)
    const dx = bx - ax
    const dy = by - ay
    const lengthSq = dx * dx + dy * dy
    const fraction = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lengthSq))
    const offset = Math.hypot(ax + dx * fraction - px, ay + dy * fraction - py)
    if (offset < best.offset) best = { along: path.cumulative[i - 1] + Math.sqrt(lengthSq) * fraction, offset }
  }
  return best
}

/** Punto del trazado a [along] metros del inicio. */
function pointAt(path: MeasuredPath, along: number): LngLat {
  const { points, cumulative } = path
  if (along <= 0) return points[0]
  const last = cumulative.length - 1
  if (along >= cumulative[last]) return points[last]
  let i = 1
  while (cumulative[i] < along) i++
  const length = cumulative[i] - cumulative[i - 1]
  return lerp(points[i - 1], points[i], length === 0 ? 0 : (along - cumulative[i - 1]) / length)
}

function straightDistance(a: LngLat, b: LngLat): number {
  const [x1, y1] = toMeters(a, a[1])
  const [x2, y2] = toMeters(b, a[1])
  return Math.hypot(x2 - x1, y2 - y1)
}

// --- Estimación ----------------------------------------------------------------------------------

interface Sighting {
  index: number
  time: number
  /** Ruta (sentido y destino) en la que aparece: el mismo viaje sale en las dos al dar la vuelta. */
  routeKey: string
  destination: string
}

function tripId(id: unknown): string | null {
  if (typeof id === 'number' && Number.isFinite(id)) return String(id)
  if (typeof id === 'string' && id.trim()) return id.trim()
  return null
}

export interface EstimateInput {
  network: MapNetwork
  /** Estaciones en orden de recorrido ([trainStationsInOrder]). */
  stations: readonly TrainStation[]
  /** Rutas de la línea en cada estación, por id de estación. Las que faltan (fallaron) no cuentan. */
  routesByStation: Readonly<Record<string, readonly LineRoute[]>>
  /** Trazado de la línea, para que el tren siga la vía. Sin él, recto entre estaciones. */
  path: readonly LngLat[]
  nowSeconds: number
}

/** Dónde está cada tren de la línea con id de viaje (los que solo van por horario, sin id, no). */
export function estimateTrains({ network, stations, routesByStation, path, nowSeconds }: EstimateInput): EstimatedTrain[] {
  if (stations.length < 2) return []
  const indexById = new Map(stations.map((station, index) => [station.id, index]))

  const sightingsByTrip = new Map<string, Sighting[]>()
  for (const [stationId, routes] of Object.entries(routesByStation)) {
    const index = indexById.get(stationId)
    if (index === undefined) continue
    for (const route of routes) {
      const routeKey = `${route.direction ?? ''}|${route.destination}`
      for (const trip of route.next_trips ?? []) {
        const id = tripId(trip.id)
        if (!id || !Number.isFinite(trip.arrival_time)) continue
        const list = sightingsByTrip.get(id) ?? []
        list.push({ index, time: trip.arrival_time, routeKey, destination: route.destination })
        sightingsByTrip.set(id, list)
      }
    }
  }

  // Lo que queda por recorrer de cada viaje: su próxima estación y la de después en la misma ruta
  const upcoming = new Map<string, { next: Sighting; after: Sighting | undefined }>()
  // Sentido de cada ruta según los viajes que se ven en dos estaciones: para los que solo se ven en una
  const routeVotes = new Map<string, number>()
  for (const [id, sightings] of sightingsByTrip) {
    const pending = sightings.filter((s) => s.time >= nowSeconds - AT_STATION_GRACE_SECONDS).sort((a, b) => a.time - b.time)
    const next = pending[0]
    if (!next) continue
    const after = pending.find((s) => s.routeKey === next.routeKey && s.index !== next.index && s.time > next.time)
    upcoming.set(id, { next, after })
    if (after) routeVotes.set(next.routeKey, (routeVotes.get(next.routeKey) ?? 0) + Math.sign(after.index - next.index))
  }

  const measured = measure(path)
  const along = stations.map((station) => {
    if (!measured) return null
    const projection = project(measured, [station.lng, station.lat])
    return projection.offset <= MAX_STATION_OFFSET_M ? projection.along : null
  })
  const last = stations.length - 1

  const trains: EstimatedTrain[] = []
  for (const [id, { next, after }] of upcoming) {
    // Sentido de la marcha: +1 hacia el final de la lista, -1 hacia el principio
    let direction = after ? Math.sign(after.index - next.index) : Math.sign(routeVotes.get(next.routeKey) ?? 0)
    if (direction === 0) {
      // Llegando a una cabecera solo se puede venir de un lado
      if (next.index === 0) direction = -1
      else if (next.index === last) direction = 1
    }
    const remaining = next.time - nowSeconds
    const nextStation = stations[next.index]
    const nextPoint: LngLat = [nextStation.lng, nextStation.lat]
    const previousIndex = next.index - direction
    const hasPrevious = direction !== 0 && previousIndex >= 0 && previousIndex <= last

    if (!hasPrevious) {
      // Sale de cabecera o no se sabe de dónde viene: en la estación, si es inminente
      const limit = direction === 0 ? AT_STATION_GRACE_SECONDS : TERMINUS_DEPARTURE_WINDOW_SECONDS
      if (remaining > limit) continue
      const toward = stations[Math.min(last, Math.max(0, next.index + (direction || 1)))]
      trains.push({
        id,
        lng: nextStation.lng,
        lat: nextStation.lat,
        bearing: bearingBetween(nextPoint, [toward.lng, toward.lat]),
        destination: next.destination,
        nextStationId: nextStation.id,
        nextStationName: nextStation.name,
        arrival: next.time,
        atStation: true,
      })
      continue
    }

    const segment = Math.min(
      MAX_SEGMENT_SECONDS,
      Math.max(MIN_SEGMENT_SECONDS, after ? (after.time - next.time) / Math.abs(after.index - next.index) : DEFAULT_SEGMENT_SECONDS[network]),
    )
    // Si le falta mucho más que un tramo, no está entre esas dos estaciones (aún no ha salido, o la
    // anterior no lo lista porque solo da los primeros): no se sabe dónde está
    if (remaining > 2 * segment + AT_STATION_GRACE_SECONDS) continue
    const fraction = Math.min(1, Math.max(0, 1 - remaining / segment))
    const previousStation = stations[previousIndex]
    const previousPoint: LngLat = [previousStation.lng, previousStation.lat]

    let position = lerp(previousPoint, nextPoint, fraction)
    let bearing = bearingBetween(previousPoint, nextPoint)
    const from = along[previousIndex]
    const to = along[next.index]
    // Por la vía si las dos estaciones están en el trazado y el tramo no da una vuelta absurda (ramales)
    if (measured && from !== null && to !== null && Math.abs(to - from) <= 3 * straightDistance(previousPoint, nextPoint) + 1000) {
      const at = from + (to - from) * fraction
      position = pointAt(measured, at)
      const step = Math.sign(to - from) * 30
      if (step !== 0) {
        const ahead = pointAt(measured, at + step)
        const behind = pointAt(measured, at - step)
        if (ahead[0] !== behind[0] || ahead[1] !== behind[1]) bearing = bearingBetween(behind, ahead)
      }
    }

    trains.push({
      id,
      lng: position[0],
      lat: position[1],
      bearing,
      destination: next.destination,
      nextStationId: nextStation.id,
      nextStationName: nextStation.name,
      arrival: next.time,
      atStation: remaining <= AT_STATION_GRACE_SECONDS,
    })
  }
  return trains
}
