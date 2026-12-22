import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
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
  },
})
