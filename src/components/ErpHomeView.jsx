import Icon from './Icon'
import { ERP_MODULES } from '../config/erpModules'
import './ErpModules.css'

/**
 * Pantalla Principal del ERP de Mantenimiento Industrial AGUACOL.
 * Presenta exclusivamente los cuatro módulos principales en cuadrícula 2 x 2:
 *   1. Planificación de mantenimiento (PM) — Azul
 *   2. Gestión de materiales (MM) — Verde
 *   3. Indicadores KPI — Naranja
 *   4. Usuarios y roles — Morado
 */
export default function ErpHomeView({
  session = null,
  userDisplay = {},
  isViewAllowed = () => true,
  onNavigate = () => {},
  onOpenPortalSelector = null,
}) {
  const userName = userDisplay?.name || session?.user?.email || 'Usuario conectado'
  const userRoleBadge = userDisplay?.badge || 'Sesión activa'

  return (
    <>
      <header className="erp-home-header">
        <div className="erp-home-brand">
          <div className="erp-home-logo-mark" aria-hidden="true">AG</div>
          <div>
            <div className="erp-home-kicker">AGUACOL · Plataforma ERP Industrial</div>
            <h1 className="erp-home-title">Sistema de Gestión de Mantenimiento</h1>
            <p className="erp-home-subtitle">
              Seleccione un módulo principal para gestionar mantenimiento, materiales, indicadores o usuarios.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {onOpenPortalSelector && (
            <button
              type="button"
              className="erp-breadcrumb-back"
              onClick={onOpenPortalSelector}
              title="Elegir entre Portal Web y Portal Móvil"
            >
              <Icon n="refresh" size="0.95em" />
              <span>Cambiar portal</span>
            </button>
          )}

          {session && (
            <div className="erp-home-user-card" aria-label="Usuario conectado">
              <span className="erp-home-user-avatar">
                <Icon n="user" size="1.1em" />
              </span>
              <div className="erp-home-user-meta">
                <span className="erp-home-user-name">{userName}</span>
                <span className="erp-home-user-role">
                  {userRoleBadge}
                  {session.user?.email ? ` · ${session.user.email}` : ''}
                </span>
              </div>
            </div>
          )}
        </div>
      </header>

      <section className="erp-home-body" aria-label="Módulos principales del ERP">
        <div className="erp-pillars-grid">
          {ERP_MODULES.map((mod) => {
            const allowed = isViewAllowed(mod.id)
            return (
              <article
                key={mod.id}
                className={`erp-pillar-card erp-accent-${mod.colorKey} ${allowed ? '' : 'is-locked'}`}
              >
                <div className="erp-pillar-top">
                  <span className="erp-pillar-icon" aria-hidden="true">
                    <Icon n={mod.icon} size="1.25em" />
                  </span>
                  <span className="erp-pillar-code">{mod.code}</span>
                </div>

                <div>
                  <h2 className="erp-pillar-title">
                    {allowed ? (
                      <a
                        href={`#${mod.id}`}
                        className="erp-card-link"
                        onClick={(e) => {
                          e.preventDefault()
                          onNavigate(mod.id)
                        }}
                      >
                        {mod.name}
                      </a>
                    ) : (
                      mod.name
                    )}
                  </h2>
                  <p className="erp-pillar-tagline">{mod.tagline}</p>
                </div>

                <ul className="erp-pillar-list">
                  {mod.summaryItems.map((item) => (
                    <li key={item}>
                      <span className="erp-pillar-dot" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <footer className="erp-pillar-footer">
                  {allowed ? (
                    <>
                      <span>Ingresar a {mod.shortName}</span>
                      <span className="erp-pillar-arrow" aria-hidden="true">
                        <Icon n="right" size="1.15em" />
                      </span>
                    </>
                  ) : (
                    <span style={{ color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Icon n="shield" size="1em" /> Acceso restringido según perfil actual
                    </span>
                  )}
                </footer>
              </article>
            )
          })}
        </div>
      </section>
    </>
  )
}
