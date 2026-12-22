import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { shouldRetry } from './api/errors'
import App from './App'
import './styles/global.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Un fallo de red se reintenta una vez; un 429 o un 4xx, nunca (ver shouldRetry)
      retry: shouldRetry,
      // El tiempo real fija su propio refetchInterval; el resto (líneas, estaciones) cambia poco
      staleTime: 60_000,
      refetchOnWindowFocus: true,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* Router por hash: GitHub Pages no reescribe rutas */}
      <HashRouter>
        <App />
      </HashRouter>
    </QueryClientProvider>
  </StrictMode>,
)
