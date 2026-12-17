import Icon from './Icon'
import {
  COMPONENTES_HIERARCHY_LEVELS,
  COMPONENTES_DISCIPLINAS,
  PERFILES_PROPUESTOS,
} from '../config/erpModules'
import './ErpModules.css'

/**
 * Interfaces preparatorias para submódulos en etapa de diseño/estructura:
 *   - gestion-componentes (PM)
 *   - bodega (MM — integra accesos operativos actuales + alcance futuro)
 *   - kpi-compras (KPI)
 *   - usuarios-roles-estructura (Usuarios y roles)
 *
 * No crea registros ficticios ni modifica tablas ni políticas RLS.
 */
export default function ErpSubmodulePlaceholderView({
  view,
  isAdmin = false,
  isViewAllowed = () => true,
  onNavigate = () => {},
  onOpenNuevoRepuesto,
  onOpenRetiro,
}) {
  if (view === 'gestion-componentes') {
    return (
      <div className="erp-module-container erp-accent-blue">
        <header className="erp-module-hero">
          <div className="erp-module-hero-main">
            <span className="erp-pillar-icon" aria-hidden="true">
              <Icon n="cog" size="1.25em" />
            </span>
            <div>
              <span className="erp-status-badge erp-status-pendiente" style={{ display: 'inline-block', marginBottom: '0.45rem' }}>
                Pendiente de implementación · Etapa futura
              </span>
              <h1>Gestión de componentes</h1>
              <p>
                Submódulo destinado al registro individual de todos los componentes físicos que conforman cada equipo de planta, con jerarquía de profundidad variable.
              </p>
            </div>
          </div>
          {isViewAllowed('arbol-activos') && (
            <button
              type="button"
              className="erp-primary-btn"
              onClick={() => onNavigate('arbol-activos')}
            >
              <Icon n="tree" size="1em" /> Ir al Árbol de activos actual
            </button>
          )}
        </header>

        <div className="erp-note-banner" role="note">
          <Icon n="info" size="1.15em" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <span>
            En esta primera etapa se habilita exclusivamente la estructura de navegación e interfaz inicial. No se han creado tablas ni registros ficticios en la base de datos.
          </span>
        </div>

        <section className="erp-kpi-category">
          <div className="erp-kpi-cat-header">
            <span className="erp-sub-icon" aria-hidden="true"><Icon n="tree" size="1.1em" /></span>
            <div>
              <h2>Estructura jerárquica de profundidad variable</h2>
              <p>Equipo → Sistema → Subsistema → Conjunto → Componente → Subcomponente</p>
            </div>
          </div>

          <div className="erp-hierarchy-flow">
            {COMPONENTES_HIERARCHY_LEVELS.map((lvl) => (
              <div key={lvl.level} className="erp-hierarchy-step">
                <span className="erp-hierarchy-num">Nivel {lvl.level}</span>
                <span className="erp-hierarchy-name">{lvl.name}</span>
                <span className="erp-hierarchy-ex">{lvl.example}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="erp-kpi-category">
          <div className="erp-kpi-cat-header">
            <span className="erp-sub-icon" aria-hidden="true"><Icon n="tools" size="1.1em" /></span>
            <div>
              <h2>Disciplinas y tipos de componentes contemplados</h2>
              <p>Cobertura integral para equipos eléctricos, mecánicos, hidráulicos, neumáticos, electrónicos y de refrigeración.</p>
            </div>
          </div>

          <div className="erp-disciplines-grid">
            {COMPONENTES_DISCIPLINAS.map((disc) => (
              <div key={disc.name} className="erp-discipline-card">
                <h3>{disc.name}</h3>
                <div className="erp-planned-tags">
                  {disc.items.map((it) => (
                    <span key={it} className="erp-planned-tag">{it}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    )
  }

  if (view === 'bodega') {
    return (
      <div className="erp-module-container erp-accent-green">
        <header className="erp-module-hero">
          <div className="erp-module-hero-main">
            <span className="erp-pillar-icon" aria-hidden="true">
              <Icon n="folder" size="1.25em" />
            </span>
            <div>
              <span className="erp-status-badge erp-status-parcial" style={{ display: 'inline-block', marginBottom: '0.45rem' }}>
                Operativo parcial · Accesos reutilizados
              </span>
              <h1>Bodega y movimientos de materiales</h1>
              <p>
                Centraliza entradas, salidas, retiros vinculados a órdenes de trabajo y trazabilidad de usuarios responsables.
              </p>
            </div>
          </div>
        </header>

        <div className="erp-note-banner" role="note">
          <Icon n="info" size="1.15em" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <span>
            Valorización obligatoria a precio real de compra (sin costos promedio). Los movimientos operativos utilizan las vistas y registros actuales sin alterar existencias.
          </span>
        </div>

        <section className="erp-submodules-grid" aria-label="Operaciones de bodega">
          {isAdmin && (
            <article className="erp-sub-card">
              <div className="erp-sub-card-head">
                <span className="erp-sub-icon"><Icon n="plus" size="1.1em" /></span>
                <span className="erp-status-badge erp-status-operativo">Operativo</span>
              </div>
              <div>
                <h2 className="erp-sub-title">
                  <a
                    href="#nuevo-repuesto"
                    className="erp-card-link"
                    onClick={(e) => {
                      e.preventDefault()
                      if (onOpenNuevoRepuesto) onOpenNuevoRepuesto()
                      else onNavigate('nuevo-repuesto')
                    }}
                  >
                    Entradas / Alta de materiales
                  </a>
                </h2>
                <p className="erp-sub-desc">Registro de nuevos repuestos y carga inicial de existencias en bodega.</p>
              </div>
              <footer className="erp-sub-footer">
                <span>Abrir formulario</span>
                <Icon n="right" size="1.05em" />
              </footer>
            </article>
          )}

          {isAdmin && (
            <article className="erp-sub-card">
              <div className="erp-sub-card-head">
                <span className="erp-sub-icon"><Icon n="out" size="1.1em" /></span>
                <span className="erp-status-badge erp-status-operativo">Operativo</span>
              </div>
              <div>
                <h2 className="erp-sub-title">
                  <a
                    href="#retiro"
                    className="erp-card-link"
                    onClick={(e) => {
                      e.preventDefault()
                      if (onOpenRetiro) onOpenRetiro()
                      else onNavigate('retiro')
                    }}
                  >
                    Salidas y retiros de repuestos
                  </a>
                </h2>
                <p className="erp-sub-desc">Despacho de materiales con control de stock y trazabilidad de responsable.</p>
              </div>
              <footer className="erp-sub-footer">
                <span>Registrar salida</span>
                <Icon n="right" size="1.05em" />
              </footer>
            </article>
          )}

          {isViewAllowed('dashboard-inventario') && (
            <article className="erp-sub-card">
              <div className="erp-sub-card-head">
                <span className="erp-sub-icon"><Icon n="box" size="1.1em" /></span>
                <span className="erp-status-badge erp-status-operativo">Operativo</span>
              </div>
              <div>
                <h2 className="erp-sub-title">
                  <a
                    href="#dashboard-inventario"
                    className="erp-card-link"
                    onClick={(e) => {
                      e.preventDefault()
                      onNavigate('dashboard-inventario')
                    }}
                  >
                    Movimientos e inventario general
                  </a>
                </h2>
                <p className="erp-sub-desc">Consulta de kardex, historial de retiros, existencias y alertas de stock.</p>
              </div>
              <footer className="erp-sub-footer">
                <span>Ver movimientos</span>
                <Icon n="right" size="1.05em" />
              </footer>
            </article>
          )}

          {isViewAllowed('ordenes-trabajo') && (
            <article className="erp-sub-card">
              <div className="erp-sub-card-head">
                <span className="erp-sub-icon"><Icon n="list" size="1.1em" /></span>
                <span className="erp-status-badge erp-status-operativo">Operativo</span>
              </div>
              <div>
                <h2 className="erp-sub-title">
                  <a
                    href="#ordenes-trabajo"
                    className="erp-card-link"
                    onClick={(e) => {
                      e.preventDefault()
                      onNavigate('ordenes-trabajo')
                    }}
                  >
                    Retiros asociados a órdenes de trabajo
                  </a>
                </h2>
                <p className="erp-sub-desc">Imputación de repuestos directamente desde cada ficha individual de OT.</p>
              </div>
              <footer className="erp-sub-footer">
                <span>Ir a Órdenes de trabajo</span>
                <Icon n="right" size="1.05em" />
              </footer>
            </article>
          )}
        </section>

        <section className="erp-planned-box">
          <div className="erp-planned-box-title">Capacidades de Bodega pendientes de implementación</div>
          <div className="erp-planned-tags">
            <span className="erp-planned-tag">Catálogo estructurado de ubicaciones físicas (estantes / pasillos)</span>
            <span className="erp-planned-tag">Recepción física vinculada a órdenes de compra</span>
            <span className="erp-planned-tag">Transferencias y ajustes auditados de bodega</span>
          </div>
        </section>
      </div>
    )
  }

  if (view === 'kpi-compras') {
    return (
      <div className="erp-module-container erp-accent-orange">
        <header className="erp-module-hero">
          <div className="erp-module-hero-main">
            <span className="erp-pillar-icon" aria-hidden="true">
              <Icon n="cart" size="1.25em" />
            </span>
            <div>
              <span className="erp-status-badge erp-status-pendiente" style={{ display: 'inline-block', marginBottom: '0.45rem' }}>
                Pendiente de implementación
              </span>
              <h1>KPI de Gestión de Compras</h1>
              <p>
                Indicadores reales del ciclo de abastecimiento. Se activarán una vez implementado el flujo transaccional de solicitudes y órdenes de compra.
              </p>
            </div>
          </div>
          {isViewAllowed('compras') && (
            <button type="button" className="erp-primary-btn" onClick={() => onNavigate('compras')}>
              <Icon n="cart" size="1em" /> Ir a Compras y Proveedores
            </button>
          )}
        </header>

        <div className="erp-note-banner" role="note">
          <Icon n="info" size="1.15em" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <span>
            Siguiendo la política de integridad de AGUACOL, no se muestran métricas simuladas ni estimadas como información real.
          </span>
        </div>

        <section className="erp-kpi-category">
          <div className="erp-kpi-cat-header">
            <span className="erp-sub-icon"><Icon n="chart" size="1.1em" /></span>
            <div>
              <h2>Indicadores definidos para esta categoría</h2>
              <p>Todos los cálculos monetarios respetarán el precio real de compra y monedas diferenciadas.</p>
            </div>
          </div>
          <div className="erp-disciplines-grid">
            {[
              { title: 'Solicitudes de compra pendientes', desc: 'Conteo y antigüedad de requerimientos abiertos por área.' },
              { title: 'Órdenes de compra pendientes', desc: 'OC emitidas con recepción física parcial o pendiente.' },
              { title: 'Tiempo de abastecimiento', desc: 'Lead time real entre solicitud aprobada y recepción en bodega.' },
              { title: 'Cumplimiento de proveedores', desc: 'Entregas a tiempo y conformidad técnica por proveedor.' },
              { title: 'Gastos por período', desc: 'Desembolso real por mes/moneda sin promedios ni conversiones arbitrarias.' },
            ].map((ind) => (
              <div key={ind.title} className="erp-discipline-card">
                <h3>{ind.title}</h3>
                <p className="erp-hierarchy-ex" style={{ margin: 0 }}>{ind.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    )
  }

  // Vista: usuarios-roles-estructura
  return (
    <div className="erp-module-container erp-accent-purple">
      <header className="erp-module-hero">
        <div className="erp-module-hero-main">
          <span className="erp-pillar-icon" aria-hidden="true">
            <Icon n="shield" size="1.25em" />
          </span>
          <div>
            <span className="erp-status-badge erp-status-pendiente" style={{ display: 'inline-block', marginBottom: '0.45rem' }}>
              Propuesta estructural · Pendiente de implementación
            </span>
            <h1>Roles, permisos y registro de actividad</h1>
            <p>
              Estructura planificada para evolucionar el gobierno de accesos por módulo y funcionalidad manteniendo intacta la seguridad vigente.
            </p>
          </div>
        </div>
        {isAdmin && (
          <button type="button" className="erp-primary-btn" onClick={() => onNavigate('usuarios')}>
            <Icon n="user" size="1em" /> Ir a Administración de usuarios
          </button>
        )}
      </header>

      <div className="erp-note-banner" role="note">
        <Icon n="shield" size="1.15em" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
        <span>
          En esta etapa no se han modificado la autenticación actual, las políticas RLS ni los privilegios vigentes de ningún usuario.
        </span>
      </div>

      <section className="erp-kpi-category">
        <div className="erp-kpi-cat-header">
          <span className="erp-sub-icon"><Icon n="user" size="1.1em" /></span>
          <div>
            <h2>Perfiles corporativos propuestos (8)</h2>
            <p>Base de diseño para la futura matriz granular de permisos por módulo y funcionalidad.</p>
          </div>
        </div>

        <div className="erp-disciplines-grid">
          {PERFILES_PROPUESTOS.map((p) => (
            <div key={p.name} className="erp-discipline-card">
              <h3>{p.name}</h3>
              <p className="erp-hierarchy-ex" style={{ margin: 0 }}>{p.scope}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="erp-planned-box">
        <div className="erp-planned-box-title">Capacidades planificadas en esta sección</div>
        <div className="erp-planned-tags">
          <span className="erp-planned-tag">Administración de roles personalizados</span>
          <span className="erp-planned-tag">Permisos por módulo (PM, MM, KPI, ADM)</span>
          <span className="erp-planned-tag">Permisos granulares por funcionalidad (lectura / escritura / aprobación)</span>
          <span className="erp-planned-tag">Registro centralizado de actividad y auditoría</span>
        </div>
      </section>
    </div>
  )
}
