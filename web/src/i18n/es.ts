/**
 * Todos los textos de la web, en español. Para traducir, se copia este objeto a otro idioma con la
 * misma forma (el tipo `Strings` lo exige) y se elige cuál usar en `i18n/index.ts`.
 *
 * Entre corchetes, la clave de `values-es/strings.xml` de la app cuando el texto sale de ahí.
 * Los nombres de red (Metro, Bus, FGC...) son nombres propios: no se traducen.
 */
export const es = {
  appName: 'BCN Transit', // [app_name]

  nav: {
    label: 'Navegación principal',
    map: 'Mapa', // [menu_map]
    lines: 'Líneas', // [menu_lines]
    search: 'Buscar', // [menu_search]
    planner: 'Rutas', // [menu_routes]
  },

  common: {
    loading: 'Cargando…', // [loading]
    retry: 'Reintentar', // [btn_retry]
    close: 'Cerrar',
    back: 'Atrás', // [back]
  },

  errors: {
    offlineTitle: 'Sin conexión', // [error_offline_title]
    offlineMessage: 'Se cargará sola cuando vuelvas a tener conexión.', // [error_offline_message]
    serverTitle: 'Nuestro servidor no responde', // [error_server_title]
    serverMessage: 'No es tu conexión. Inténtalo de nuevo en un momento.', // [error_server_message]
    rateLimitedTitle: 'Vas muy rápido',
    rateLimitedMessage: (seconds: number | null) =>
      seconds
        ? `Hemos recibido muchas peticiones desde tu red. Vuelve a intentarlo en ${formatSeconds(seconds)}.`
        : 'Hemos recibido muchas peticiones desde tu red. Vuelve a intentarlo en un momento.',
    notFound: 'No hemos encontrado lo que buscabas.',
    misconfigured: 'La web no está bien configurada: falta la dirección del servidor.',
  },

  map: {
    title: 'Mapa', // [menu_map]
    ariaLabel: 'Mapa de Barcelona',
    filtersLabel: 'Redes que se ven en el mapa',
    loadingStations: 'Cargando estaciones cercanas…', // [map_loading_stations]
    noNearbyStations: 'No se han encontrado estaciones cercanas', // [map_no_nearby_stations]
    zoomInToSearch: 'Acerca el mapa para buscar estaciones', // [map_zoom_in_to_search]
    radiusExpanded: (from: string, to: string) => `Nada a ${from}: mostrando hasta ${to}`, // [map_radius_expanded]
    stationsError: 'No se han podido cargar las estaciones de esta zona',
    centerLocation: 'Centrar en mi ubicación', // [cd_center_location]
    locationUnavailable: 'No hemos podido saber dónde estás. Revisa el permiso de ubicación del navegador.',
    refresh: 'Actualizar', // [cd_refresh]
    arrivalsTitle: 'Próximas llegadas', // [station_arrivals_title]
    arrivalsError: 'No se han podido cargar las llegadas', // [map_arrivals_error]
    noLiveData: 'Sin datos en tiempo real', // [favorites_no_live_data]
    tapArrivalHint: 'Toca una llegada para abrir la estación', // [hint_tap_line_station]
    linesTitle: 'Líneas',
    openStation: 'Ver estación',
    bicingDetails: 'Ver detalle',
    userLocation: 'Tu ubicación',
  },

  lines: {
    title: 'Líneas', // [lines]
    networksLabel: 'Tipos de transporte disponibles', // [lines_transport_types]
    filterPlaceholder: 'Buscar (ej: V15, Diagonal…)', // [search_hint_bus]
    filterLabel: 'Filtrar líneas',
    noLinesFound: 'No se encontraron líneas', // [no_lines_found]
    errorTitle: 'Error cargando la línea', // [error_loading_line]
    errorMessage: 'No hemos podido cargar la información de esta línea o sus estaciones.', // [error_loading_line_desc]
    unknownNetwork: 'Esta red aún no está disponible en la web.',
    busGroups: {
      ORTHOGONAL_H: 'Horizontales (H)', // [bus_group_orthogonal_h]
      ORTHOGONAL_V: 'Verticales (V)', // [bus_group_orthogonal_v]
      ORTHOGONAL_D: 'Diagonales (D)', // [bus_group_orthogonal_d]
      CONVENTIONAL: 'Convencionales', // [bus_group_conventional]
      NEIGHBOURHOOD: 'Bus de proximidad', // [bus_group_neighbourhood]
      NITBUS: 'Nitbus', // [bus_group_nitbus]
      AEROBUS: 'Aerobús', // [bus_group_aerobus]
      EXPRESS: 'Exprés (X)', // [bus_group_express]
      SPECIAL: 'Lanzaderas y servicios especiales', // [bus_group_special]
      AMB_METROBUS: 'Metrobus (AMB)', // [bus_group_amb_metrobus]
      AMB_INTERURBAN: 'Bus metropolitano (AMB)', // [bus_group_amb_interurban]
      AMB_URBAN: 'Bus urbano municipal (AMB)', // [bus_group_amb_urban]
      OTHER: 'Otras', // [bus_group_other]
    } as Record<string, string>,
  },

  line: {
    towards: 'Hacia', // [line_direction_towards]
    swapDirection: 'Cambiar de sentido', // [cd_swap_direction]
    stopsCount: (n: number) => (n === 1 ? '1 parada' : `${n} paradas`), // [line_stops_count]
    alertsCount: (n: number) => (n === 1 ? '1 aviso en la línea' : `${n} avisos en la línea`), // [line_alerts_notices]
    stationsLabel: 'Paradas de la línea',
    connections: 'Conexiones', // [connections]
    stopCancelled: 'Parada anulada', // [alert_title_stop_cancelled]
    stopMoved: 'Parada trasladada temporalmente', // [alert_title_stop_moved]
    useAlternative: (alternative: string) => `Usa ${alternative}`, // [stop_notice_use_alternative]
  },

  station: {
    title: 'Estación', // [station_title]
    arrivalsTitle: 'Próximas llegadas', // [station_arrivals_title]
    allLines: 'Todas', // [routes_filter_all_lines]
    lineFilterLabel: 'Filtrar por línea',
    noArrivals: 'No hay rutas disponibles.', // [routes_not_available]
    notFound: 'No hemos encontrado esta estación.',
    updatedNow: 'Actualizado ahora mismo', // [station_updated_now]
    updatedAgo: (age: string) => `Actualizado hace ${age}`, // [station_updated_ago]
    staleData: (age: string) => `No se ha podido actualizar · datos de hace ${age}`, // [station_stale_data]
    seconds: (n: number) => `${n} s`, // [duration_seconds_short]
    minutes: (n: number) => `${n} min`, // [duration_minutes_short]
    arriving: 'Llegando', // [route_arriving]
    countdownMinSec: (m: number, s: number) => `${m} min ${s} s`, // [countdown_min_sec]
    countdownMin: (m: number) => `${m} min`, // [countdown_min]
    countdownSec: (s: number) => `${s} s`, // [countdown_sec]
    clock: (time: string) => `${time}h`,
    platform: (platform: string) => `Vía ${platform}`, // [platform]
    scheduled: 'Programado', // [status_scheduled]
    realtime: 'Tiempo real',
    delay: (minutes: number) => `+${minutes} min`,
    alertsTitle: 'Avisos',
    alertsCollapsed: (n: number) => (n === 1 ? '1 aviso' : `${n} avisos`), // [station_alerts_collapsed]
    alertUntil: (date: string) => `Hasta: ${date}`, // [alert_end_date]
    occupancy: {
      EMPTY: 'Vacío', // [occupancy_empty]
      MANY_SEATS_AVAILABLE: 'Asientos libres', // [occupancy_many_seats]
      FEW_SEATS_AVAILABLE: 'Pocos asientos', // [occupancy_few_seats]
      STANDING_ROOM_ONLY: 'De pie', // [occupancy_standing]
      CRUSHED_STANDING_ROOM_ONLY: 'Lleno', // [occupancy_full]
      FULL: 'Lleno', // [occupancy_full]
    } as Record<string, string>,
  },

  search: {
    title: 'Buscar', // [menu_search]
    placeholder: 'Estación, parada, línea o código', // [search_placeholder]
    hint: 'Busca por estación, parada, línea (V15, R2…) o código de parada.', // [search_hint]
    clear: 'Borrar búsqueda',
    error: 'No hemos podido buscar. Revisa la conexión e inténtalo de nuevo.', // [search_error]
    noResults: 'No hemos encontrado estaciones con ese nombre.', // [search_no_results]
    sectionLines: 'Líneas', // [search_section_lines]
    sectionStations: 'Estaciones y paradas', // [search_section_stations]
    stopCode: (code: string) => `Código ${code}`, // [search_stop_code]
    moreLines: (n: number) => `+${n}`, // [search_more_lines]
    browseTitle: 'Explorar por red', // [search_browse_title]
    linesAndStations: (network: string) => `Ver líneas y estaciones de ${network}`, // [lines_and_stations]
    linesAndStops: (network: string) => `Ver líneas y paradas de ${network}`, // [lines_and_stops]
    nearbyTitle: 'Cerca de ti', // [search_nearby_title]
    nearbyEmpty: 'No hay paradas a menos de 500 m', // [search_nearby_empty]
    nearbyError: 'No se han podido cargar las paradas cercanas', // [search_nearby_error]
    nearbyOtherLines: (lines: string) => `También ${lines}`, // [search_nearby_other_lines]
    nearbyAsk: 'Mira qué pasa por las paradas que tienes al lado.',
    nearbyUseLocation: 'Usar mi ubicación',
    nearbyLocating: 'Buscando tu ubicación…',
    nearbyUnavailable: 'No hemos podido saber dónde estás. Revisa el permiso de ubicación del navegador.',
  },

  bicing: {
    title: 'Bicing',
    bikes: 'Bicis', // [bicing_bikes]
    freeDocks: 'Plazas libres', // [bicing_free_docks]
    electrical: 'Eléctricas', // [bicing_electrical]
    mechanical: 'Mecánicas', // [bicing_mechanical]
    inService: 'En servicio', // [bicing_in_service]
    outOfService: 'Fuera de servicio', // [bicing_out_of_service]
    compact: (bikes: number, docks: number) => `${bikes} bicis · ${docks} plazas`, // [bicing_station_info_compact]
    notices: {
      'out-of-service': 'Esta estación está fuera de servicio', // [bicing_notice_out_of_service]
      'no-bikes': 'Ahora no hay bicis para coger', // [bicing_notice_no_bikes]
      'no-docks': 'Sin plazas libres: aquí no podrás dejar la bici', // [bicing_notice_no_docks]
      'few-bikes': 'Quedan pocas bicis', // [bicing_notice_few_bikes]
      'few-docks': 'Quedan pocas plazas libres', // [bicing_notice_few_docks]
    },
    notFound: 'No hemos encontrado esta estación de Bicing.',
  },

  planner: {
    title: '¿A dónde vamos?', // [search_title]
    disclaimer:
      'Actualmente nuestra búsqueda está optimizada para encontrar las mejores rutas que pasen por Barcelona.', // [search_disclaimer]
  },

  appBanner: {
    title: 'Descárgate la app',
    text: 'Favoritos, avisos de incidencias y widget en tu Android.',
    cta: 'Google Play',
    dismiss: 'Ocultar aviso',
  },

  notFound: {
    title: 'Página no encontrada',
    backHome: 'Volver al mapa',
  },
}

export type Strings = typeof es

function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.ceil(seconds / 60)
  return minutes === 1 ? '1 minuto' : `${minutes} minutos`
}
