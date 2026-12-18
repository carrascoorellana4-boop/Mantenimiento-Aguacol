import Icon from './Icon'
import './PortalSelector.css'

/**
 * Pantalla inicial de selección de portal AGUACOL:
 * permite al usuario decidir entre ingresar al Portal Web o al Portal Móvil.
 */
export default function PortalSelectorView({ onSelectPortal }) {
  return (
    <main className="portal-page">
      <div className="portal-inner">
        <header className="portal-header">
          <div className="portal-logo" aria-hidden="true">AG</div>
          <span className="portal-kicker">AGUACOL · ERP de Mantenimiento Industrial</span>
          <h1 className="portal-title">Sistema de Gestión de Mantenimiento</h1>
          <p className="portal-subtitle">
            Seleccione el portal con el que desea acceder al sistema. Podrá cambiar entre Portal Web y Portal Móvil en cualquier momento.
          </p>
        </header>

        <section className="portal-grid" aria-label="Selección de portal">
          {/* Opción 1: Portal Web */}
          <button
            type="button"
            className="portal-card portal-card-web"
            onClick={() => onSelectPortal('web')}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="portal-card-top">
                <span className="portal-card-icon" aria-hidden="true">
                  <Icon n="factory" size="1.3em" />
                </span>
                <span className="portal-card-badge">Producción · Datos reales</span>
              </div>

              <div>
                <h2 className="portal-card-title">Portal Web</h2>
                <p className="portal-card-desc">
                  Interfaz completa de escritorio para administración integral de mantenimiento, materiales, compras, indicadores KPI y usuarios.
                </p>
              </div>

              <ul className="portal-card-list">
                <li>
                  <span className="portal-dot" aria-hidden="true" />
                  <span>Cuatro módulos ERP (PM, MM, KPI, Usuarios y roles)</span>
                </li>
                <li>
                  <span className="portal-dot" aria-hidden="true" />
                  <span>Tablero Kanban de escritorio, planillas Excel y reportes</span>
                </li>
                <li>
                  <span className="portal-dot" aria-hidden="true" />
                  <span>Conectado a la base de datos de producción</span>
                </li>
              </ul>
            </div>

            <div className="portal-card-cta">
              <span>Ingresar al Portal Web</span>
              <Icon n="right" size="1.15em" />
            </div>
          </button>

          {/* Opción 2: Portal Móvil */}
          <button
            type="button"
            className="portal-card portal-card-mobile"
            onClick={() => onSelectPortal('mobile')}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="portal-card-top">
                <span className="portal-card-icon" aria-hidden="true">
                  <Icon n="tools" size="1.3em" />
                </span>
                <span className="portal-card-badge">Versión oficial · Móvil</span>
              </div>

              <div>
                <h2 className="portal-card-title">Portal Móvil</h2>
                <p className="portal-card-desc">
                  Interfaz móvil diseñada para teléfono con navegación táctil, dashboards completos, datos reales y permisos de producción.
                </p>
              </div>

              <ul className="portal-card-list">
                <li>
                  <span className="portal-dot" aria-hidden="true" />
                  <span>Misma información, KPIs y dashboards completos según tu perfil</span>
                </li>
                <li>
                  <span className="portal-dot" aria-hidden="true" />
                  <span>Navegación inferior ergonómica, tarjetas táctiles y paneles deslizables</span>
                </li>
                <li>
                  <span className="portal-dot" aria-hidden="true" />
                  <span>Conectado a la base de datos de producción en tiempo real</span>
                </li>
              </ul>
            </div>

            <div className="portal-card-cta">
              <span>Ingresar al Portal Móvil</span>
              <Icon n="right" size="1.15em" />
            </div>
          </button>
        </section>

        <p className="portal-footer-note">
          Accesos directos como solicitudes QR (<code>/solicitud-mantenimiento</code>) y avisos de OT continúan abriendo directamente su vista correspondiente.
        </p>
      </div>
    </main>
  )
}
