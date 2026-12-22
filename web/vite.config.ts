import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Sin prefijo VITE_: solo lo lee este fichero, no llega al bundle
  const proxyTarget = loadEnv(mode, process.cwd(), '').API_PROXY_TARGET

  return {
    // Se publica en https://bcntransit.github.io/web/ (la raíz es la portada)
    base: '/web/',
    plugins: [react()],
    build: {
      // MapLibre ocupa ~1 MB por sí solo (va en el trozo del mapa, cargado aparte)
      chunkSizeWarningLimit: 1100,
    },
    server: {
      // El backend solo acepta CORS desde http://localhost:5173 en desarrollo
      port: 5173,
      strictPort: true,
      // Desarrollo contra un backend remoto (producción) sin CORS: el navegador pide a
      // http://localhost:5173/api/... y Vite lo reenvía. Ver .env.example
      proxy: proxyTarget ? { '/api': { target: proxyTarget, changeOrigin: true } } : undefined,
    },
  }
})
