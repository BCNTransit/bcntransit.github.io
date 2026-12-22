/**
 * Rutas de la web. Van tras la almohadilla (`/web/#/lineas`) porque GitHub Pages no reescribe
 * rutas: cualquier otra URL bajo /web/ daría 404.
 */
export const paths = {
  map: '/',
  lines: '/lineas',
  search: '/buscar',
  planner: '/planificar',
} as const
