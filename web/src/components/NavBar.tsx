import { Link, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { t } from '../i18n'
import { paths } from '../routes'
import { DirectionsIcon, LinesIcon, MapIcon, SearchIcon } from './Icons'

interface Tab {
  to: string
  label: string
  icon: ReactNode
  /** Pantallas que cuelgan de la pestaña y la dejan marcada (el detalle de línea, la estación...). */
  isActive: (pathname: string) => boolean
}

const startsWithAny = (pathname: string, prefixes: string[]) =>
  prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))

const TABS: Tab[] = [
  { to: paths.map, label: t.nav.map, icon: <MapIcon />, isActive: (p) => p === paths.map },
  { to: paths.lines, label: t.nav.lines, icon: <LinesIcon />, isActive: (p) => startsWithAny(p, [paths.lines, '/linea', '/estacion']) },
  { to: paths.search, label: t.nav.search, icon: <SearchIcon />, isActive: (p) => startsWithAny(p, [paths.search, '/bicing']) },
  { to: paths.planner, label: t.nav.planner, icon: <DirectionsIcon />, isActive: (p) => startsWithAny(p, [paths.planner]) },
]

/** Barra inferior en móvil y raíl lateral en pantallas anchas (el CSS decide). */
export function NavBar() {
  const { pathname } = useLocation()
  return (
    <nav className="nav" aria-label={t.nav.label}>
      <div className="nav__brand">
        <img src={`${import.meta.env.BASE_URL}bcn_transit.png`} alt={t.appName} width={48} height={48} />
      </div>
      <ul className="nav__list">
        {TABS.map((tab) => (
          <li key={tab.to} className="nav__item">
            <Link to={tab.to} className="nav__link" aria-current={tab.isActive(pathname) ? 'page' : undefined}>
              <span className="nav__icon">{tab.icon}</span>
              <span>{tab.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
