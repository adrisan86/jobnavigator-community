import React from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import './feature-workspaces.css'

const WORKSPACES = {
  scraper: {
    title: 'Scraper de ofertas',
    tabs: [
      ['/feed', 'Ofertas'],
      ['/searches', 'Búsquedas'],
      ['/companies', 'Fuentes y empresas'],
      ['/stats#runs', 'Historial'],
    ],
    action: ['/settings#scheduler', 'Ajustes de búsqueda'],
  },
  profile: {
    title: 'Perfil profesional',
    tabs: [
      ['/persona', 'Datos y enlaces'],
      ['/resumes', 'Currículums'],
      ['/cover-letters', 'Cartas'],
    ],
    action: ['/persona#linkedin-profile', 'Editar enlace de LinkedIn'],
  },
}

// Presentation only: keep the original screen and all its API/auth calls,
// URLs, form behavior, and query parameters. This component adds task-specific
// context and faster paths on phones instead of introducing a second app.
export default function FeatureWorkspace({ area, children }) {
  const { pathname } = useLocation()
  const config = WORKSPACES[area]
  if (!config) return children
  const inProfile = pathname === '/persona'
  return (
    <section className="jn-workspace" data-workspace={area} aria-label={config.title}>
      <nav className="jn-workspace__nav" aria-label={config.title}>
        {config.tabs.map(([to, label]) => <NavLink key={to} to={to} end={to === '/persona'}>{label}</NavLink>)}
        {(area === 'scraper' || inProfile) &&
          <Link className="jn-workspace__action" to={config.action[0]}>{config.action[1]}</Link>}
      </nav>
      <div className="jn-workspace__content">{children}</div>
    </section>
  )
}
