import { lazy, Suspense } from 'react'
import { Outlet, Route, Routes } from 'react-router'
import { AppBanner } from './components/AppBanner'
import { NavBar } from './components/NavBar'
import { t } from './i18n'
import { paths } from './routes'

// Cada pantalla en su trozo: MapLibre pesa y no hace falta para Líneas o Buscar
const MapPage = lazy(() => import('./pages/MapPage'))
const LinesPage = lazy(() => import('./pages/LinesPage'))
const SearchPage = lazy(() => import('./pages/SearchPage'))
const PlannerPage = lazy(() => import('./pages/PlannerPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

function Layout() {
  return (
    <div className="layout">
      <NavBar />
      <div className="layout__main">
        <AppBanner />
        <main className="layout__content">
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
        <Route path={paths.search} element={<SearchPage />} />
        <Route path={paths.planner} element={<PlannerPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
