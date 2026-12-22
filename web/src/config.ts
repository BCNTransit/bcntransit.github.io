/** Configuración del build (variables de Vite; en Actions llegan como secretos del repo). */
export const config = {
  /** URL del backend sin barra final ni /api. Vacía si el build no la recibió. */
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '').replace(/\/api$/, ''),
  /** Clave web del backend. Es pública por naturaleza: va dentro del JS. */
  apiKey: (import.meta.env.VITE_API_KEY ?? '').trim(),
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.bcntransit.app',
  /** Estilos de CARTO, los mismos que la app (`Theme.kt`). */
  mapStyles: {
    light: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
    dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  },
  /** Centro y zoom iniciales del mapa: Plaça de Catalunya, con Barcelona y su área a la vista. */
  mapCenter: { lng: 2.17, lat: 41.387 },
  mapZoom: 12,
  /**
   * Trenes estimados de la línea resaltada en el mapa. Se apaga aquí si hiciera falta (coste en
   * peticiones al backend o decisión de producto: en la app el mapa en vivo es Premium).
   */
  liveTrains: true,
} as const
