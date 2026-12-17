import Icon from './Icon'
import { ERP_MODULE_MAP } from '../config/erpModules'
import './ErpModules.css'

const STATUS_LABELS = {
  operativo: 'Operativo',
  parcial: 'En evolución',
  pendiente: 'Pendiente de implementación',
}

/**
 * Pantalla interna de cualquiera de los 4 módulos principales del ERP:
 *   - modulo-pm: Planificación de mantenimiento (PM)
 *   - modulo-mm: Gestión de materiales (MM)
 *   - modulo-kpi: Indicadores KPI (3 categorías)
 *   - modulo-usuarios: Usuarios y roles
 */
export default function ErpModuleHubView({
  moduleId,
  isViewAllowed = () => true,
  onNavigate = () => {},
}) {
  const mod = ERP_MODULE_MAP[moduleId]
  if (!mod) return null

  const accentClass = `erp-accent-${mod.colorKey}`

  return (
    <div className={`erp-module-container ${accentClass}`}>
      <header className="erp-module-hero">
        <div className="erp-module-hero-main">
          <span className="erp-pillar-icon" aria-hidden="true">
            <Icon n={mod.icon} size="1.25em" />
          </span>
          <div>
            <span className="erp-pillar-code" style={{ display: 'inline-block', marginBottom: '0.45rem' }}>
              Módulo {mod.code}
            </span>
            <h1>{mod.name}</h1>
            <p>{mod.tagline}</p>
          </div>
        </div>
      </header>

      {mod.noteBanner && (
        <div className="erp-note-banner" role="note">
          <Icon n="info" size="1.15em" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <span>{mod.noteBanner}</span>
        </div>
      )}

      {/* Caso especial: Indicadores KPI agrupado en 3 categorías */}
      {Array.isArray(mod.categories) ? (
        mod.categories.map((cat) => (
          <section key={cat.id} className="erp-kpi-category" aria-labelledby={`heading-${cat.id}`}>
            <div className="erp-kpi-cat-header">
              <span className="erp-sub-icon" aria-hidden="true">
                <Icon n={cat.icon} size="1.1em" />
              </span>
              <div>
                <h2 id={`heading-${cat.id}`}>{cat.title}</h2>
                <p>{cat.description}</p>
              </div>
            </div>

            <div className="erp-submodules-grid">
              {cat.cards.map((card) => {
                const checkView = card.requiredView || card.view
                const allowed = isViewAllowed(checkView)
                return (
                  <article key={card.id} className={`erp-sub-card ${allowed ? '' : 'is-locked'}`}>
                    <div className="erp-sub-card-head">
                      <span className="erp-sub-icon" aria-hidden="true">
                        <Icon n={card.icon} size="1.1em" />
                      </span>
                      <span className={`erp-status-badge erp-status-${card.status}`}>
                        {card.badgeText || STATUS_LABELS[card.status]}
                      </span>
                    </div>

                    <div>
                      <h3 className="erp-sub-title">
                        {allowed ? (
                          <a
                            href={`#${card.view}`}
                            className="erp-card-link"
                            onClick={(e) => {
                              e.preventDefault()
                              onNavigate(card.view)
                            }}
                          >
                            {card.title}
                          </a>
                        ) : (
                          card.title
                        )}
                      </h3>
                      <p className="erp-sub-desc">{card.description}</p>
                    </div>

                    <ul className="erp-sub-bullets">
                      {card.metrics.map((m) => (
                        <li key={m}>
                          <span className="erp-pillar-dot" aria-hidden="true" />
                          <span>{m}</span>
                        </li>
                      ))}
                    </ul>

                    <footer className="erp-sub-footer">
                      {allowed ? (
                        <>
                          <span>{card.status === 'pendiente' ? 'Ver alcance planificado' : 'Abrir dashboard'}</span>
                          <Icon n="right" size="1.05em" />
                        </>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>Sin acceso según rol actual</span>
                      )}
                    </footer>
                  </article>
                )
              })}
            </div>

            {cat.plannedMetrics?.length > 0 && (
              <div className="erp-planned-box">
                <div className="erp-planned-box-title">
                  Indicadores planificados para etapas futuras (sin datos simulados)
                </div>
                <div className="erp-planned-tags">
                  {cat.plannedMetrics.map((pm) => (
                    <span key={pm} className="erp-planned-tag">{pm}</span>
                  ))}
                </div>
              </div>
            )}
          </section>
        ))
      ) : (
        /* Tarjetas estándar de submódulos (PM, MM, Usuarios y roles) */
        <section className="erp-submodules-grid" aria-label={`Submódulos de ${mod.name}`}>
          {(mod.submodules || []).map((sub) => {
            const checkView = sub.requiredView || sub.view
            const allowed = isViewAllowed(checkView)
            return (
              <article key={sub.id} className={`erp-sub-card ${allowed ? '' : 'is-locked'}`}>
                <div className="erp-sub-card-head">
                  <span className="erp-sub-icon" aria-hidden="true">
                    <Icon n={sub.icon} size="1.15em" />
                  </span>
                  <span className={`erp-status-badge erp-status-${sub.status}`}>
                    {sub.badgeText || STATUS_LABELS[sub.status]}
                  </span>
                </div>

                <div>
                  <h2 className="erp-sub-title">
                    {allowed ? (
                      <a
                        href={`#${sub.view}`}
                        className="erp-card-link"
                        onClick={(e) => {
                          e.preventDefault()
                          onNavigate(sub.view)
                        }}
                      >
                        {sub.title}
                      </a>
                    ) : (
                      sub.title
                    )}
                  </h2>
                  <p className="erp-sub-desc">{sub.description}</p>
                </div>

                {sub.features?.length > 0 && (
                  <ul className="erp-sub-bullets">
                    {sub.features.map((f) => (
                      <li key={f}>
                        <span className="erp-pillar-dot" aria-hidden="true" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <footer className="erp-sub-footer">
                  {allowed ? (
                    <>
                      <span>{sub.status === 'pendiente' ? 'Abrir vista preparatoria' : 'Abrir submódulo'}</span>
                      {sub.secondaryAction && isViewAllowed(sub.secondaryAction.view) ? (
                        <button
                          type="button"
                          className="erp-secondary-btn"
                          onClick={() => onNavigate(sub.secondaryAction.view)}
                        >
                          {sub.secondaryAction.label}
                        </button>
                      ) : (
                        <Icon n="right" size="1.05em" />
                      )}
                    </>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>Restringido por permisos actuales</span>
                  )}
                </footer>
              </article>
            )
          })}
        </section>
      )}
    </div>
  )
}
