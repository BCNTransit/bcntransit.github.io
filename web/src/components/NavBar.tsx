import { NavLink } from 'react-router'
import type { ReactNode } from 'react'
import { t } from '../i18n'
import { paths } from '../routes'
import { DirectionsIcon, LinesIcon, MapIcon, SearchIcon } from './Icons'

interface Tab {
  to: string
  label: string
  icon: ReactNode
  /** Solo la ruta exacta (el mapa es "/" y si no casaría con todo). */
  end?: boolean
}

const TABS: Tab[] = [
  { to: paths.map, label: t.nav.map, icon: <MapIcon />, end: true },
  { to: paths.lines, label: t.nav.lines, icon: <LinesIcon /> },
  { to: paths.search, label: t.nav.search, icon: <SearchIcon /> },
  { to: paths.planner, label: t.nav.planner, icon: <DirectionsIcon /> },
]

/** Barra inferior en móvil y raíl lateral en pantallas anchas (el CSS decide). */
export function NavBar() {
  return (
    <nav className="nav" aria-label={t.nav.label}>
      <div className="nav__brand">
        <img src={`${import.meta.env.BASE_URL}bcn_transit.png`} alt={t.appName} width={48} height={48} />
      </div>
      <ul className="nav__list">
        {TABS.map((tab) => (
          <li key={tab.to} className="nav__item">
            <NavLink to={tab.to} end={tab.end} className="nav__link">
              <span className="nav__icon">{tab.icon}</span>
              <span>{tab.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
