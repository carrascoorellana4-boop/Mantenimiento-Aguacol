import Icon from './Icon'
import { getBreadcrumbTrail } from '../config/erpModules'
import './ErpModules.css'

/**
 * Barra de navegación jerárquica (Breadcrumb) corporativa.
 * Ejemplo: Inicio / Planificación de mantenimiento / Órdenes de trabajo
 */
export default function ErpBreadcrumb({ activeView, onNavigate, isViewAllowed }) {
  const trail = getBreadcrumbTrail(activeView, isViewAllowed)
  if (!trail || trail.length < 2) return null

  const parentItem = trail[trail.length - 2]

  return (
    <div className="erp-breadcrumb-bar">
      <nav className="erp-breadcrumb" aria-label="Ruta de navegación">
        <ol>
          {trail.map((item, idx) => {
            const isCurrent = idx === trail.length - 1
            return (
              <li key={`${item.view}-${idx}`}>
                <a
                  href={`#${item.view}`}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault()
                    if (!isCurrent && item.view) onNavigate(item.view)
                  }}
                >
                  {item.label}
                </a>
              </li>
            )
          })}
        </ol>
      </nav>

      {parentItem && (
        <button
          type="button"
          className="erp-breadcrumb-back"
          onClick={() => onNavigate(parentItem.view)}
        >
          <Icon n="left" size="0.95em" />
          <span>Volver a {parentItem.label}</span>
        </button>
      )}
    </div>
  )
}
