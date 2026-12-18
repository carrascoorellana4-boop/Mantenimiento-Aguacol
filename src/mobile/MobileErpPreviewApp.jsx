import { useState, useEffect, useCallback, useMemo } from 'react'
import Icon from '../components/Icon'
import { getUserDisplayInfo, getUserAllowedViews, getUserRole } from '../lib/authRoles'
import {
  createInitialMobileSandbox,
  loadMobileSandbox,
  saveMobileSandbox,
} from './mobileSandboxData'
import {
  MobileConfirmDialog,
  MobileBreadcrumb,
  MobileBadge,
  MobileToast,
} from './MobileUiPrimitives'
import {
  MobileArbolActivosScreen,
  MobileComponentesScreen,
  MobileSolicitudesScreen,
  MobileOtKanbanScreen,
  MobilePreventivoScreen,
  MobileBitacoraScreen,
} from './screens/MobilePmScreens'
import {
  MobileInventarioScreen,
  MobileBodegaScreen,
  MobileComprasScreen,
  MobileProveedoresScreen,
} from './screens/MobileMmScreens'
import {
  MobileKpiDisponibilidadScreen,
  MobileKpiDashboardMantScreen,
  MobileKpiDashboardInvScreen,
  MobileKpiComprasScreen,
  MobileUsuariosScreen,
  MobileRolesPermisosScreen,
} from './screens/MobileKpiAndAdminScreens'
import './MobileErpPreview.css'

const ROUTE_META = {
  home: { title: 'Sistema de Gestión', sub: 'AGUACOL ERP Móvil', module: 'home', accent: 'blue', parent: null },
  pm: { title: 'Planificación (PM)', sub: 'Activos, OT, Preventivo y Bitácora', module: 'pm', accent: 'blue', parent: 'home' },
  'pm-activos': { title: 'Árbol de activos', sub: 'Planificación (PM)', module: 'pm', accent: 'blue', parent: 'pm' },
  'pm-componentes': { title: 'Gestión de componentes', sub: 'Pendiente de implementación', module: 'pm', accent: 'blue', parent: 'pm' },
  'pm-solicitudes': { title: 'Solicitudes', sub: 'Levantamiento en planta', module: 'pm', accent: 'blue', parent: 'pm' },
  'pm-ot': { title: 'Órdenes de trabajo', sub: 'Tablero Kanban móvil', module: 'pm', accent: 'blue', parent: 'pm' },
  'pm-preventivo': { title: 'Mantenimiento preventivo', sub: 'Pautas y checklists', module: 'pm', accent: 'blue', parent: 'pm' },
  'pm-bitacora': { title: 'Bitácora', sub: 'Historial y aprobaciones', module: 'pm', accent: 'blue', parent: 'pm' },

  mm: { title: 'Materiales (MM)', sub: 'Inventario, Bodega, Compras y Proveedores', module: 'mm', accent: 'green', parent: 'home' },
  'mm-inventario': { title: 'Inventario', sub: 'Valorización a precio real', module: 'mm', accent: 'green', parent: 'mm' },
  'mm-bodega': { title: 'Bodega', sub: 'Entradas, salidas y retiros OT', module: 'mm', accent: 'green', parent: 'mm' },
  'mm-compras': { title: 'Compras', sub: 'Historial real y flujo futuro', module: 'mm', accent: 'green', parent: 'mm' },
  'mm-proveedores': { title: 'Proveedores', sub: 'Hoja de vida comercial', module: 'mm', accent: 'green', parent: 'mm' },

  kpi: { title: 'Indicadores KPI', sub: 'Mantenimiento, Materiales y Compras', module: 'kpi', accent: 'orange', parent: 'home' },
  'kpi-disponibilidad': { title: 'KPI Disponibilidad', sub: 'Plásticos y Producción JJV', module: 'kpi', accent: 'orange', parent: 'kpi' },
  'kpi-mant': { title: 'Dashboard Mantenimiento', sub: 'OTs y bitácora', module: 'kpi', accent: 'orange', parent: 'kpi' },
  'kpi-inv': { title: 'Dashboard Inventario', sub: 'Stock y valorización real', module: 'kpi', accent: 'orange', parent: 'kpi' },
  'kpi-compras': { title: 'KPI Compras', sub: 'Pendiente de implementación', module: 'kpi', accent: 'orange', parent: 'kpi' },

  usuarios: { title: 'Usuarios y roles', sub: 'Administración y permisos', module: 'usuarios', accent: 'purple', parent: 'home' },
  'usr-admin': { title: 'Administración de usuarios', sub: 'Cuentas y perfiles', module: 'usuarios', accent: 'purple', parent: 'usuarios' },
  'usr-roles': { title: 'Roles y permisos', sub: 'Propuesta de 8 perfiles', module: 'usuarios', accent: 'purple', parent: 'usuarios' },
}

const PILLARS = [
  {
    route: 'pm',
    code: 'PM',
    name: 'Planificación de mantenimiento',
    accent: 'blue',
    icon: 'tools',
    items: ['Árbol de activos', 'Gestión de componentes', 'Solicitudes y OT (Kanban)', 'Preventivo y Bitácora'],
  },
  {
    route: 'mm',
    code: 'MM',
    name: 'Gestión de materiales',
    accent: 'green',
    icon: 'box',
    items: ['Inventario (precio real)', 'Bodega y retiros OT', 'Compras históricas', 'Proveedores'],
  },
  {
    route: 'kpi',
    code: 'KPI',
    name: 'Indicadores KPI',
    accent: 'orange',
    icon: 'chart',
    items: ['Disponibilidad Plásticos y JJV', 'Dashboard Mantenimiento', 'Dashboard Inventario', 'KPI Compras (futuro)'],
  },
  {
    route: 'usuarios',
    code: 'ADM',
    name: 'Usuarios y roles',
    accent: 'purple',
    icon: 'shield',
    items: ['Administración de usuarios', 'Roles y permisos (propuesta)', 'Registro de actividad'],
  },
]

const MODULE_SUBMENUS = {
  pm: [
    { route: 'pm-activos', title: 'Árbol de activos', desc: 'Equipos, jerarquía, ficha técnica e historial.', icon: 'tree', badge: 'Operativo', variant: 'ok' },
    { route: 'pm-componentes', title: 'Gestión de componentes', desc: 'Estructura jerárquica de 6 niveles y disciplinas.', icon: 'cog', badge: 'Pendiente', variant: 'warn' },
    { route: 'pm-solicitudes', title: 'Solicitudes de mantenimiento', desc: 'Formulario vertical táctil con adjuntos.', icon: 'plus', badge: 'Operativo', variant: 'ok' },
    { route: 'pm-ot', title: 'Órdenes de trabajo y Kanban', desc: 'Estados, responsables, repuestos, adjuntos e historial.', icon: 'list', badge: 'Operativo', variant: 'ok' },
    { route: 'pm-preventivo', title: 'Mantenimiento preventivo', desc: 'Checklists interactivos por máquina y área.', icon: 'calendar-check', badge: 'Operativo', variant: 'ok' },
    { route: 'pm-bitacora', title: 'Bitácora de mantenimiento', desc: 'Historial, nuevo registro y aprobaciones.', icon: 'book', badge: 'Operativo', variant: 'ok' },
  ],
  mm: [
    { route: 'mm-inventario', title: 'Inventario', desc: 'Maestro de repuestos, stock mín/máx y precio real.', icon: 'box', badge: 'Operativo', variant: 'ok' },
    { route: 'mm-bodega', title: 'Bodega', desc: 'Entradas, salidas, retiros OT y kardex trazable.', icon: 'folder', badge: 'Operativo', variant: 'ok' },
    { route: 'mm-compras', title: 'Compras', desc: 'Historial real de adquisiciones y flujo futuro de OC.', icon: 'cart', badge: 'Parcial', variant: 'info' },
    { route: 'mm-proveedores', title: 'Proveedores', desc: 'Maestro comercial y hoja de vida con precios reales.', icon: 'link', badge: 'Operativo', variant: 'ok' },
  ],
  kpi: [
    { route: 'kpi-disponibilidad', title: 'KPI de Disponibilidad', desc: 'Mantenimiento de Plásticos y Producción JJV (11 unidades).', icon: 'target', badge: 'Operativo', variant: 'ok' },
    { route: 'kpi-mant', title: 'Dashboard Mantenimiento', desc: 'Estado de OT, cumplimiento y fallas.', icon: 'chart', badge: 'Operativo', variant: 'ok' },
    { route: 'kpi-inv', title: 'Dashboard Inventario', desc: 'Valor real de stock y alertas críticas.', icon: 'box', badge: 'Operativo', variant: 'ok' },
    { route: 'kpi-compras', title: 'KPI Gestión de Compras', desc: 'Solicitudes, OC, plazos y cumplimiento de proveedores.', icon: 'cart', badge: 'Pendiente', variant: 'warn' },
  ],
  usuarios: [
    { route: 'usr-admin', title: 'Administración de usuarios', desc: 'Listado, creación, edición y estado de cuentas (sandbox).', icon: 'user', badge: 'Operativo', variant: 'ok' },
    { route: 'usr-roles', title: 'Roles y permisos', desc: 'Propuesta de 8 perfiles y registro de actividad.', icon: 'shield', badge: 'Pendiente', variant: 'warn' },
  ],
}

export default function MobileErpPreviewApp({
  session = null,
  onLogout = null,
  onOpenPortalSelector = null,
  onSwitchToWeb = null,
}) {
  const [route, setRoute] = useState('home')
  const [phoneFrame, setPhoneFrame] = useState(true)
  const [sandbox, setSandbox] = useState(() => loadMobileSandbox())
  const [toast, setToast] = useState('')
  const [confirmState, setConfirmState] = useState({ open: false })

  const userDisplay = useMemo(() => getUserDisplayInfo(session?.user), [session?.user])
  const userRole = useMemo(() => getUserRole(session?.user), [session?.user])
  const allowedViews = useMemo(() => getUserAllowedViews(session?.user), [session?.user])

  const isMobileRouteAllowed = useCallback(
    (targetRoute) => {
      if (!session?.user || allowedViews.includes('*')) return true
      const map = {
        home: true,
        pm: ['ordenes-trabajo', 'arbol-activos', 'solicitud-mantenimiento', 'mantenimiento-preventivo', 'bitacora'].some((v) => allowedViews.includes(v)),
        'pm-activos': allowedViews.includes('arbol-activos'),
        'pm-componentes': allowedViews.includes('arbol-activos'),
        'pm-solicitudes': allowedViews.includes('solicitud-mantenimiento'),
        'pm-ot': allowedViews.includes('ordenes-trabajo'),
        'pm-preventivo': allowedViews.includes('mantenimiento-preventivo'),
        'pm-bitacora': allowedViews.includes('bitacora'),
        mm: ['repuestos', 'dashboard-inventario', 'compras'].some((v) => allowedViews.includes(v)),
        'mm-inventario': allowedViews.includes('repuestos'),
        'mm-bodega': allowedViews.includes('repuestos') || allowedViews.includes('dashboard-inventario'),
        'mm-compras': allowedViews.includes('compras'),
        'mm-proveedores': allowedViews.includes('compras'),
        kpi: ['disponibilidad', 'dashboard', 'dashboard-inventario'].some((v) => allowedViews.includes(v)),
        'kpi-disponibilidad': allowedViews.includes('disponibilidad'),
        'kpi-mant': allowedViews.includes('dashboard'),
        'kpi-inv': allowedViews.includes('dashboard-inventario'),
        'kpi-compras': allowedViews.includes('compras'),
        usuarios: userRole === 'admin',
        'usr-admin': userRole === 'admin',
        'usr-roles': userRole === 'admin',
      }
      return Boolean(map[targetRoute])
    },
    [session?.user, allowedViews, userRole]
  )

  const connectedUserName = userDisplay.name || session?.user?.email || sandbox.meta.usuarioConectado.nombre
  const connectedUserBadge = userDisplay.badge || sandbox.meta.usuarioConectado.rol

  useEffect(() => {
    saveMobileSandbox(sandbox)
  }, [sandbox])

  const showToast = useCallback((msg) => {
    setToast(msg)
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 3200)
    return () => clearTimeout(t)
  }, [toast])

  const updateSandbox = useCallback((updater) => {
    setSandbox((prev) => (typeof updater === 'function' ? updater(prev) : updater))
  }, [])

  const askConfirm = useCallback((cfg) => {
    setConfirmState({ open: true, ...cfg })
  }, [])

  const closeConfirm = () => setConfirmState({ open: false })

  const handleResetSandbox = () => {
    askConfirm({
      title: 'Restablecer datos de prueba',
      message: 'Se restaurarán todos los registros de demostración a su estado inicial. Producción nunca se ve afectada.',
      confirmLabel: 'Restablecer',
      danger: true,
      onConfirm: () => {
        setSandbox(createInitialMobileSandbox())
        setRoute('home')
        showToast('Datos de prueba restablecidos')
      },
    })
  }

  const meta = ROUTE_META[route] || ROUTE_META.home

  // Construir breadcrumb jerárquico
  const breadcrumbTrail = []
  if (route !== 'home') {
    breadcrumbTrail.push({ route: 'home', label: 'Inicio' })
    if (meta.parent && meta.parent !== 'home') {
      breadcrumbTrail.push({ route: meta.parent, label: ROUTE_META[meta.parent].title })
    }
    breadcrumbTrail.push({ route, label: meta.title })
  }

  const screenProps = {
    sandbox,
    updateSandbox,
    askConfirm,
    showToast,
    onNavigate: setRoute,
  }

  return (
    <div className="mob-stage">
      {/* Barra superior experimental (/preview/mobile) */}
      <div className="mob-dev-strip" role="region" aria-label="Controles del entorno experimental móvil">
        <div className="mob-dev-strip-left">
          <span className="mob-dev-pill">Prototipo Experimental</span>
          <span><strong>/preview/mobile</strong> · Datos aislados (sin conexión a BD de producción)</span>
        </div>
        <div className="mob-dev-actions">
          <button
            type="button"
            className="mob-dev-btn mob-desktop-only"
            onClick={() => setPhoneFrame((v) => !v)}
          >
            {phoneFrame ? 'Ver ancho completo' : 'Simular teléfono (412px)'}
          </button>
          <button type="button" className="mob-dev-btn" onClick={handleResetSandbox}>
            <Icon n="refresh" size="0.9em" /> Restablecer prueba
          </button>
          {onOpenPortalSelector && (
            <button type="button" className="mob-dev-btn" onClick={onOpenPortalSelector}>
              <Icon n="home" size="0.9em" /> Cambiar portal
            </button>
          )}
          {onSwitchToWeb ? (
            <button type="button" className="mob-dev-btn" onClick={onSwitchToWeb}>
              <Icon n="left" size="0.9em" /> Portal Web
            </button>
          ) : (
            <a href="/?portal=web" className="mob-dev-btn" style={{ textDecoration: 'none' }}>
              <Icon n="left" size="0.9em" /> Portal Web
            </a>
          )}
          {onLogout && (
            <button type="button" className="mob-dev-btn" onClick={onLogout}>
              Cerrar sesión
            </button>
          )}
        </div>
      </div>

      {/* Carcasa móvil */}
      <div className={`mob-shell mob-accent-${meta.accent} ${phoneFrame ? 'is-phone-frame' : ''}`}>
        {/* Topbar compacta */}
        <header className="mob-topbar">
          <div className="mob-topbar-left">
            {meta.parent ? (
              <button
                type="button"
                className="mob-icon-btn"
                aria-label={`Volver a ${ROUTE_META[meta.parent]?.title || 'Inicio'}`}
                onClick={() => setRoute(meta.parent)}
              >
                <Icon n="left" size="1.15em" />
              </button>
            ) : (
              <div
                aria-hidden="true"
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: 'linear-gradient(135deg, #1d4ed8, #0ea5e9)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                AG
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <h1 className="mob-topbar-title">{meta.title}</h1>
              <p className="mob-topbar-sub">{meta.sub}</p>
            </div>
          </div>

          <MobileBadge variant="info">Demo</MobileBadge>
        </header>

        {/* Breadcrumb jerárquico */}
        <MobileBreadcrumb trail={breadcrumbTrail} onNavigate={setRoute} />

        {/* Contenido principal desplazable */}
        <main className="mob-main">
          {/* HOME: 4 Módulos Principales */}
          {route === 'home' && (
            <>
              <div className="mob-card">
                <div className="mob-row-between">
                  <div>
                    <p className="mob-text-xs">{connectedUserBadge}</p>
                    <strong>{connectedUserName}</strong>
                  </div>
                  <MobileBadge variant="ok">Sesión activa</MobileBadge>
                </div>
                <p className="mob-text-xs">
                  {sandbox.ordenesTrabajo.filter((o) => o.estado === 'Pendiente').length} OT pendientes ·{' '}
                  {sandbox.repuestos.filter((r) => r.stock <= r.stockMinimo).length} alertas de stock ·{' '}
                  {sandbox.bitacora.filter((b) => b.estadoValidacion === 'Pendiente').length} bitácora por aprobar
                </p>
              </div>

              <div className="mob-pillar-grid">
                {PILLARS.filter((p) => isMobileRouteAllowed(p.route)).map((p) => (
                  <button
                    key={p.route}
                    type="button"
                    className={`mob-card mob-card-interactive mob-pillar-card mob-accent-${p.accent}`}
                    onClick={() => setRoute(p.route)}
                  >
                    <div className="mob-row-between">
                      <span
                        aria-hidden="true"
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 12,
                          background: 'var(--mob-soft)',
                          border: '1px solid var(--mob-border)',
                          color: 'var(--mob-accent)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Icon n={p.icon} size="1.25em" />
                      </span>
                      <MobileBadge variant="neutral">{p.code}</MobileBadge>
                    </div>
                    <h2 className="mob-title-md">{p.name}</h2>
                    <ul style={{ margin: 0, paddingLeft: '1.05rem', fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                      {p.items.map((it) => <li key={it}>{it}</li>)}
                    </ul>
                    <div className="mob-row-between" style={{ color: 'var(--mob-accent)', fontWeight: 700, fontSize: '0.82rem', paddingTop: '0.35rem', borderTop: '1px solid var(--border-color)' }}>
                      <span>Abrir módulo</span>
                      <Icon n="right" size="1em" />
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}

          {/* HUBS DE LOS 4 MÓDULOS */}
          {(route === 'pm' || route === 'mm' || route === 'kpi' || route === 'usuarios') && (
            <>
              {(MODULE_SUBMENUS[route] || []).filter((item) => isMobileRouteAllowed(item.route)).map((item) => (
                <button
                  key={item.route}
                  type="button"
                  className="mob-card mob-card-interactive"
                  onClick={() => setRoute(item.route)}
                >
                  <div className="mob-row-between">
                    <span style={{ color: 'var(--mob-accent)', display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800 }}>
                      <Icon n={item.icon} size="1.15em" />
                      <span style={{ color: 'var(--text-primary)' }}>{item.title}</span>
                    </span>
                    <MobileBadge variant={item.variant}>{item.badge}</MobileBadge>
                  </div>
                  <p className="mob-text-sm">{item.desc}</p>
                </button>
              ))}
            </>
          )}

          {/* PANTALLAS PM */}
          {route === 'pm-activos' && <MobileArbolActivosScreen {...screenProps} />}
          {route === 'pm-componentes' && <MobileComponentesScreen {...screenProps} />}
          {route === 'pm-solicitudes' && <MobileSolicitudesScreen {...screenProps} />}
          {route === 'pm-ot' && <MobileOtKanbanScreen {...screenProps} />}
          {route === 'pm-preventivo' && <MobilePreventivoScreen {...screenProps} />}
          {route === 'pm-bitacora' && <MobileBitacoraScreen {...screenProps} />}

          {/* PANTALLAS MM */}
          {route === 'mm-inventario' && <MobileInventarioScreen {...screenProps} />}
          {route === 'mm-bodega' && <MobileBodegaScreen {...screenProps} />}
          {route === 'mm-compras' && <MobileComprasScreen {...screenProps} />}
          {route === 'mm-proveedores' && <MobileProveedoresScreen {...screenProps} />}

          {/* PANTALLAS KPI */}
          {route === 'kpi-disponibilidad' && <MobileKpiDisponibilidadScreen {...screenProps} />}
          {route === 'kpi-mant' && <MobileKpiDashboardMantScreen {...screenProps} />}
          {route === 'kpi-inv' && <MobileKpiDashboardInvScreen {...screenProps} />}
          {route === 'kpi-compras' && <MobileKpiComprasScreen />}

          {/* PANTALLAS USUARIOS Y ROLES */}
          {route === 'usr-admin' && <MobileUsuariosScreen {...screenProps} />}
          {route === 'usr-roles' && <MobileRolesPermisosScreen {...screenProps} />}
        </main>

        {/* Navegación inferior ergonómica (5 destinos al alcance del pulgar) */}
        <nav className="mob-bottomnav" aria-label="Navegación principal móvil">
          {[
            { id: 'home', label: 'Inicio', icon: 'home', accent: 'blue' },
            { id: 'pm', label: 'PM', icon: 'tools', accent: 'blue' },
            { id: 'mm', label: 'MM', icon: 'box', accent: 'green' },
            { id: 'kpi', label: 'KPI', icon: 'chart', accent: 'orange' },
            { id: 'usuarios', label: 'Usuarios', icon: 'shield', accent: 'purple' },
          ].filter((tab) => isMobileRouteAllowed(tab.id)).map((tab) => {
            const isActive = meta.module === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                className={`mob-bottomnav-btn mob-accent-${tab.accent} ${isActive ? 'active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setRoute(tab.id)}
              >
                <Icon n={tab.icon} size="1.35em" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </nav>
      </div>

      {/* Confirmación nativa y toast */}
      <MobileConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        danger={confirmState.danger}
        onCancel={closeConfirm}
        onConfirm={() => {
          const fn = confirmState.onConfirm
          closeConfirm()
          fn?.()
        }}
      />
      <MobileToast message={toast} onDismiss={() => setToast('')} />
    </div>
  )
}
