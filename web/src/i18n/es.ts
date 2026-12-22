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
  },

  lines: {
    title: 'Líneas', // [lines]
    comingSoon: 'Aquí verás todas las líneas de Metro, Bus, Tram, Rodalies y FGC.',
  },

  search: {
    title: 'Buscar', // [menu_search]
    placeholder: 'Estación, parada, línea o código', // [search_placeholder]
    hint: 'Busca por estación, parada, línea (V15, R2…) o código de parada.', // [search_hint]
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
