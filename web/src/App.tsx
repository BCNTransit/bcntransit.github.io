import { lazy, Suspense, useEffect, useRef } from 'react'
import { Outlet, Route, Routes, useLocation } from 'react-router'
import { AppBanner } from './components/AppBanner'
import { NavBar } from './components/NavBar'
import { t } from './i18n'
import { paths, patterns } from './routes'

// Cada pantalla en su trozo: MapLibre pesa y no hace falta para Líneas o Buscar
const MapPage = lazy(() => import('./pages/MapPage'))
const LinesPage = lazy(() => import('./pages/LinesPage'))
const LineDetailPage = lazy(() => import('./pages/LineDetailPage'))
const StationPage = lazy(() => import('./pages/StationPage'))
const SearchPage = lazy(() => import('./pages/SearchPage'))
const BicingStationPage = lazy(() => import('./pages/BicingStationPage'))
const PlannerPage = lazy(() => import('./pages/PlannerPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

function Layout() {
  const { pathname } = useLocation()
  const contentRef = useRef<HTMLElement>(null)
  // El contenido tiene su propio scroll: al cambiar de pantalla, arriba del todo
  useEffect(() => {
    contentRef.current?.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="layout">
      <NavBar />
      <div className="layout__main">
        <AppBanner />
        <main ref={contentRef} className="layout__content">
          <Suspense fallback={<p className="center-message">{t.common.loading}</p>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path={paths.map} element={<MapPage />} />
        <Route path={paths.lines} element={<LinesPage />} />
        <Route path={patterns.networkLines} element={<LinesPage />} />
        <Route path={patterns.line} element={<LineDetailPage />} />
        <Route path={patterns.station} element={<StationPage />} />
        <Route path={paths.search} element={<SearchPage />} />
        <Route path={patterns.bicing} element={<BicingStationPage />} />
        <Route path={paths.planner} element={<PlannerPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
