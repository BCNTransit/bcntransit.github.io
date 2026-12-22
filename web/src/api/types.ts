/**
 * Tipos de las respuestas del backend (BCN-Transit-Bot), sacados de sus modelos:
 * `src/domain/models/`, `src/domain/schemas/favorite.py`, `src/presentation/api/api.py`,
 * `planner_service.py` (RouteOptionApp) y `place_search_service.py`.
 *
 * Los proveedores omiten campos sin avisar, así que todo lo que no es imprescindible para pintar
 * algo va como opcional. Los tipos de red llegan como `string`: el backend puede activar redes que
 * la web aún no conoce (ver `transport.ts`).
 */

// ---------------------------------------------------------------------------------------------
// Comunes

/** `Direction` del backend: 0 = ida (destino: última parada), 1 = vuelta (destino: primera). */
export type Direction = 0 | 1

export type ElevatorStatus =
  | 'OK'
  | 'PARTIAL_OK'
  | 'PARTIAL_KO'
  | 'KO'
  | 'NO_INFO'
  | 'NO_ELEVATORS'
  | 'UNKNOWN'

export type OccupancyStatus =
  | 'EMPTY'
  | 'MANY_SEATS_AVAILABLE'
  | 'FEW_SEATS_AVAILABLE'
  | 'STANDING_ROOM_ONLY'
  | 'CRUSHED_STANDING_ROOM_ONLY'
  | 'FULL'
  | 'NOT_ACCEPTING_PASSENGERS'

/** Coordenadas como las serializa el backend en las tuplas: [latitud, longitud]. */
export type LatLon = [number, number]

// ---------------------------------------------------------------------------------------------
// Alertas (`domain/models/common/alert.py`)

export interface AlertPublication {
  headerCa?: string
  headerEn?: string
  headerEs?: string
  textCa?: string
  textEn?: string
  textEs?: string
}

export interface AlertAffectedEntity {
  direction_code?: string
  direction_name?: string
  entrance_code?: string
  entrance_name?: string
  line_code?: string
  line_name?: string
  station_code?: string
  station_name?: string
  /** Id de catálogo ("metro-1", "bus-V15"): se compara por esto, no por nombre. */
  line_id?: string | null
}

export interface Alert {
  id: string
  transport_type: string
  /** ISO 8601 */
  begin_date?: string
  /** ISO 8601 */
  end_date?: string
  status?: string
  cause?: string
  publications?: AlertPublication[]
  affected_entities?: AlertAffectedEntity[]
  category?: string | null
  severity?: string | null
  is_long_standing?: boolean | null
}

// ---------------------------------------------------------------------------------------------
// Líneas y estaciones (`line.py`, `station.py`, `network_station.py`, `stop_notice.py`)

export interface Line {
  id: string
  code: string
  name: string
  transport_type: string
  original_id?: string | null
  description?: string | null
  origin?: string | null
  destination?: string | null
  /** Hex sin almohadilla o con ella, según el proveedor. Usar `lineColor()` para pintarlo. */
  color?: string | null
  category?: string | null
  provider?: string | null
  extra_data?: Record<string, unknown> | null
  /** Polilíneas codificadas (Google) de cada sentido. */
  polyline_origin?: string | null
  polyline_destination?: string | null
  /** Solo bus: grupo de la pantalla de líneas (`BusLineGroup`) y orden. */
  group_id?: string | null
  group_order?: number | null
  sort_index?: number | null
  has_alerts?: boolean
  alerts?: Alert[]
  name_with_emoji?: string
}

export type BusLineGroup =
  | 'ORTHOGONAL_H'
  | 'ORTHOGONAL_V'
  | 'ORTHOGONAL_D'
  | 'CONVENTIONAL'
  | 'NEIGHBOURHOOD'
  | 'NITBUS'
  | 'AEROBUS'
  | 'EXPRESS'
  | 'SPECIAL'
  | 'AMB_METROBUS'
  | 'AMB_INTERURBAN'
  | 'AMB_URBAN'
  | 'OTHER'

export interface StopNotice {
  /** CANCELLED | MOVED */
  status: string
  alternative?: string | null
  alert_id?: string | null
}

export interface Station {
  id: string
  code: string
  name: string
  latitude: number
  longitude: number
  transport_type: string
  order?: number
  original_id?: string | null
  description?: string | null
  line_id?: string | null
  line_code?: string | null
  line_name?: string | null
  line_color?: string | null
  station_group_code?: number | null
  direction?: Direction | null
  outbound_code?: string | null
  return_code?: string | null
  moute_id?: string | null
  has_alerts?: boolean
  alerts?: Alert[]
  /** Solo en la lista de paradas de una línea: parada anulada o trasladada. */
  stop_notice?: StopNotice | null
  /** El backend serializa `Connections` como la lista de líneas. */
  connections?: Line[] | null
}

/** Estación física para el mapa de una red (`/network/stations`). */
export interface NetworkStation {
  physical_station_id: string
  name: string
  latitude: number
  longitude: number
  /** Ids de línea en el mismo orden que `/lines`. */
  line_ids: string[]
}

// ---------------------------------------------------------------------------------------------
// Tiempo real (`line_route.py`, `next_trip.py`)

export interface NextTrip {
  id: string
  /** Epoch en segundos. */
  arrival_time: number
  delay_in_minutes?: number
  is_real_time?: boolean
  delay_seconds?: number
  platform?: string
  has_location?: boolean
  occupancy?: OccupancyStatus | string | null
  occupancy_percent?: number | null
}

export interface LineRoute {
  route_id: string
  line_type: string
  line_name: string
  color?: string | null
  destination: string
  next_trips: NextTrip[]
  direction?: Direction
  name_with_emoji?: string | null
  line_id?: string | null
  line_code?: string | null
  /** False si la línea no está en el catálogo: se muestran sus tiempos, sin detalle de línea. */
  has_line_detail?: boolean
}

/** Resumen de llegadas de una estación (`/results/arrivals`). */
export interface ArrivalTrip {
  /** Epoch en segundos. */
  arrival_time: number
  is_real_time?: boolean
}

export interface ArrivalRoute {
  line_name: string
  line_code?: string | null
  line_id?: string | null
  color?: string | null
  destination: string
  next_trips: ArrivalTrip[]
}

// ---------------------------------------------------------------------------------------------
// Accesos y ascensores de metro (`access.py`, `metro_elevator.py`)

export interface Access {
  id: number
  code: number
  name: string
  latitude: number
  longitude: number
  station_group_code?: number
  station_id?: number
  station_name?: string
  accesibility_type_id?: number
  accesibility_type?: string
  number_of_elevators?: number
  elevator_status?: ElevatorStatus | null
}

export interface Elevator {
  code: string
  number: number
  status: ElevatorStatus
  origin?: string
  is_third_party?: boolean
}

export interface ElevatorSegment {
  type?: string
  name: string
  status: ElevatorStatus
  elevators?: Elevator[]
}

export interface ElevatorItinerary {
  id: number
  code?: string
  name: string
  status: ElevatorStatus
  segments?: ElevatorSegment[]
}

export interface PlatformElevators {
  platform_code: number
  destination: string
  direction?: Direction | null
  status: ElevatorStatus
  itineraries?: ElevatorItinerary[]
}

export interface StationElevators {
  station_code: string
  station_name: string
  line_code: string
  line_name: string
  status: ElevatorStatus
  /** ISO 8601 */
  updated_at?: string | null
  platforms?: PlatformElevators[]
}

// ---------------------------------------------------------------------------------------------
// Bicing (`bicing_station.py`)

export interface BicingStation {
  id: string
  latitude: number
  longitude: number
  type?: string
  streetName?: string
  streetNumber?: string
  slots?: number
  bikes?: number
  electrical_bikes?: number
  mechanical_bikes?: number
  /** 1 = en servicio, 0 = fuera de servicio (o sin datos). */
  status?: number
  provider?: string
}

// ---------------------------------------------------------------------------------------------
// Búsqueda y cercanía (`search_result.py`, `nearby_station.py`)

export interface SearchResultLine {
  line_id: string
  line_name: string
  line_color?: string
  physical_station_id: string
}

export interface StationSearchResult {
  physical_station_id: string
  station_external_code: string
  line_id: string
  station_name: string
  line_name: string
  line_color?: string
  type: string
  provider?: string
  match_score?: number
  final_score?: number | null
  coordinates?: LatLon | null
  has_alerts?: boolean
  distance_km?: number | null
  /** Solo con `group_stations=true`: todas las líneas de la estación. */
  lines?: SearchResultLine[] | null
}

/** El backend lo tipa como `Dict[str, str]`; en la práctica trae estos tres campos. */
export interface NearbyStationLine {
  id?: string
  name?: string
  color?: string
}

export interface NearbyStation {
  type: string
  station_name: string
  physical_station_id: string
  coordinates: LatLon
  distance_km: number
  lines?: NearbyStationLine[]
  // Solo Bicing
  slots?: number | null
  mechanical?: number | null
  electrical?: number | null
  availability?: number | null
  provider?: string | null
  /** Solo en `/near/highlights?include_departures=true`. */
  next_departures?: ArrivalRoute[] | null
}

// ---------------------------------------------------------------------------------------------
// Planificador (`planner_service.py`, `route_station_access.py`)

export interface StationAccessInfo {
  name: string
  lat: number
  lon: number
  accessible?: boolean | null
  elevators?: number | null
}

export interface StopDetail {
  name: string
  lat: number
  lon: number
  /** Epoch en milisegundos, como OTP. */
  arrival_time?: number | null
  departure_time?: number | null
  stop_code?: string | null
  physical_station_id?: string | null
  elevators?: StationElevators[] | null
  access?: StationAccessInfo | null
}

export interface TransitDetails {
  line_id?: string | null
  line_name: string
  line_description?: string
  color?: string
  text_color?: string
  agency_name?: string | null
  departure_stop: StopDetail
  arrival_stop: StopDetail
  num_stops?: number
  headsign?: string | null
  intermediate_stops?: StopDetail[]
}

export interface WalkInstruction {
  instruction: string
  distance_meters: number
  lat: number
  lon: number
}

export interface BicingDetails {
  departure_station: BicingStation
  arrival_station: BicingStation
}

export interface RouteStep {
  /** WALK, METRO, BUS, TRAM, RODALIES, FGC, BICING... */
  mode: string
  /** Epoch en milisegundos, como OTP. */
  start_time: number
  end_time: number
  duration_minutes: number
  distance_meters?: number | null
  instruction?: string
  color?: string
  /** Polilínea codificada (Google). */
  polyline?: string
  has_alerts?: boolean
  transit_details?: TransitDetails | null
  walk_instructions?: WalkInstruction[] | null
  bicing_details?: BicingDetails | null
  slack_minutes?: number | null
  next_departure_gap_minutes?: number | null
}

export interface RouteOption {
  /** Epoch en milisegundos, como OTP. */
  start_time: number
  end_time: number
  total_duration_minutes: number
  walk_time_minutes?: number
  transit_time_minutes?: number
  waiting_time_minutes?: number
  walk_distance_meters?: number
  transfers: number
  generalized_cost?: number
  fare_details?: string | null
  steps: RouteStep[]
}

export interface PlaceSuggestionLine {
  name: string
  color?: string | null
}

export type PlaceKind = 'address' | 'poi' | 'street' | 'area' | 'station'

export interface PlaceSuggestion {
  name: string
  lat: number
  lon: number
  address?: string
  /** Solo en estaciones propias. */
  transport_type?: string | null
  lines?: PlaceSuggestionLine[]
  kind?: PlaceKind | string | null
  street_address?: string | null
}

export interface ReverseGeocode {
  /** null: se muestra un texto genérico. */
  label?: string | null
}
