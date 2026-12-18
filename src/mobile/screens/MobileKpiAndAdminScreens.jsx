import { useState, useMemo } from 'react'
import Icon from '../../components/Icon'
import { PERFILES_PROPUESTOS } from '../../config/erpModules'
import { MobileBottomSheet, MobileBadge } from '../MobileUiPrimitives'

const fmtClp = (v) => `$${Math.round(Number(v) || 0).toLocaleString('es-CL')}`
const fmtPct = (v) => (v === null ? 'Sin datos' : `${Number(v).toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)

/**
 * 1. KPI Disponibilidad móvil (selector Plásticos vs Producción JJV + carga prueba planificación JJV).
 */
export function MobileKpiDisponibilidadScreen({ sandbox, updateSandbox, showToast }) {
  const [area, setArea] = useState('plasticos') // 'plasticos' | 'jjv'
  const [subFilter, setSubFilter] = useState('Todas')
  const [planOpen, setPlanOpen] = useState(false)
  const [planForm, setPlanForm] = useState({ codigo: 'JJV-L03', horasProg: '8', horasDet: '0' })

  const plasFiltered = useMemo(() => {
    return sandbox.kpiPlasticos.filter((m) => subFilter === 'Todas' || m.area === subFilter)
  }, [sandbox.kpiPlasticos, subFilter])

  const plasGlobal = useMemo(() => {
    const disp = plasFiltered.reduce((s, x) => s + x.horasDisp, 0)
    const mant = plasFiltered.reduce((s, x) => s + x.horasMant, 0)
    const pct = disp + mant > 0 ? Number(((disp / (disp + mant)) * 100).toFixed(1)) : 0
    return { disp, mant, pct }
  }, [plasFiltered])

  const jjvGlobal = useMemo(() => {
    const valid = sandbox.kpiJjv.filter((u) => u.horasProgramadas > 0)
    const prog = valid.reduce((s, x) => s + x.horasProgramadas, 0)
    const det = valid.reduce((s, x) => s + x.horasDetenidas, 0)
    const oper = Math.max(0, prog - det)
    const pct = prog > 0 ? Number(((oper / prog) * 100).toFixed(1)) : null
    return { prog, det, oper, pct, conDatos: valid.length }
  }, [sandbox.kpiJjv])

  const handleSaveJjvPlan = (e) => {
    e.preventDefault()
    const hP = Math.max(0, Number(planForm.horasProg) || 0)
    const hD = Math.max(0, Number(planForm.horasDet) || 0)
    updateSandbox((prev) => ({
      ...prev,
      kpiJjv: prev.kpiJjv.map((u) =>
        u.codigo === planForm.codigo
          ? {
              ...u,
              horasProgramadas: u.horasProgramadas + hP,
              horasDetenidas: u.horasDetenidas + hD,
              eventos: u.eventos + (hD > 0 ? 1 : 0),
            }
          : u
      ),
    }))
    setPlanOpen(false)
    showToast(`Planificación JJV actualizada en ${planForm.codigo} (sandbox)`)
  }

  return (
    <>
      <div className="mob-segmented" role="tablist" aria-label="Área KPI de Disponibilidad">
        <button type="button" className={`mob-seg-btn ${area === 'plasticos' ? 'active' : ''}`} onClick={() => setArea('plasticos')}>
          Plásticos (11)
        </button>
        <button type="button" className={`mob-seg-btn ${area === 'jjv' ? 'active' : ''}`} onClick={() => setArea('jjv')}>
          Producción JJV (11)
        </button>
      </div>

      {area === 'plasticos' ? (
        <>
          <div className="mob-chips">
            {['Todas', 'Extrusión', 'Soplado', 'Inyección'].map((f) => (
              <button key={f} type="button" className={`mob-chip ${subFilter === f ? 'active' : ''}`} onClick={() => setSubFilter(f)}>
                {f}
              </button>
            ))}
          </div>

          <div className="mob-kpi-grid">
            <div className="mob-kpi-stat">
              <span className="mob-text-xs">Disponibilidad Plásticos</span>
              <span className="mob-kpi-val">{fmtPct(plasGlobal.pct)}</span>
            </div>
            <div className="mob-kpi-stat">
              <span className="mob-text-xs">Horas mantención</span>
              <span className="mob-kpi-val">{plasGlobal.mant.toFixed(1)} h</span>
            </div>
          </div>

          {plasFiltered.map((m) => {
            const pct = m.horasDisp + m.horasMant > 0 ? Number(((m.horasDisp / (m.horasDisp + m.horasMant)) * 100).toFixed(1)) : 0
            return (
              <article key={m.codigo} className="mob-card">
                <div className="mob-row-between">
                  <strong style={{ fontSize: '0.88rem' }}>{m.nombre}</strong>
                  <MobileBadge variant={pct >= 95 ? 'ok' : pct >= 90 ? 'warn' : 'danger'}>{fmtPct(pct)}</MobileBadge>
                </div>
                <div className="mob-bar-track"><div className="mob-bar-fill" style={{ width: `${pct}%` }} /></div>
                <div className="mob-row-between">
                  <span className="mob-text-xs">{m.area} · Disp: {m.horasDisp.toLocaleString('es-CL')} h</span>
                  <span className="mob-text-xs">Mant: {m.horasMant} h</span>
                </div>
              </article>
            )
          })}
        </>
      ) : (
        <>
          <div className="mob-row-between">
            <span className="mob-text-xs">Líneas con datos: {jjvGlobal.conDatos} / 11</span>
            <button type="button" className="mob-btn mob-btn-primary" onClick={() => setPlanOpen(true)}>
              <Icon n="plus" size="0.95em" /> Cargar turno JJV
            </button>
          </div>

          <div className="mob-kpi-grid">
            <div className="mob-kpi-stat">
              <span className="mob-text-xs">Disponibilidad JJV</span>
              <span className="mob-kpi-val">{fmtPct(jjvGlobal.pct)}</span>
            </div>
            <div className="mob-kpi-stat">
              <span className="mob-text-xs">Operacionales / Prog.</span>
              <span className="mob-kpi-val" style={{ fontSize: '1.1rem' }}>{jjvGlobal.oper} / {jjvGlobal.prog} h</span>
            </div>
          </div>

          {sandbox.kpiJjv.map((u) => {
            const tiene = u.horasProgramadas > 0
            const oper = Math.max(0, u.horasProgramadas - u.horasDetenidas)
            const pct = tiene ? Number(((oper / u.horasProgramadas) * 100).toFixed(1)) : null
            return (
              <article key={u.codigo} className="mob-card">
                <div className="mob-row-between">
                  <strong style={{ fontSize: '0.88rem' }}>{u.nombre}</strong>
                  <MobileBadge variant={pct === null ? 'neutral' : pct >= 90 ? 'ok' : pct >= 80 ? 'warn' : 'danger'}>
                    {fmtPct(pct)}
                  </MobileBadge>
                </div>
                {pct !== null && (
                  <div className="mob-bar-track"><div className="mob-bar-fill" style={{ width: `${pct}%` }} /></div>
                )}
                <div className="mob-row-between">
                  <span className="mob-text-xs">Prog: {tiene ? `${u.horasProgramadas} h` : '—'} · Oper: {tiene ? `${oper} h` : '—'}</span>
                  <span className="mob-text-xs">Det: {u.horasDetenidas} h</span>
                </div>
              </article>
            )
          })}

          <MobileBottomSheet open={planOpen} title="Registrar planificación JJV (Demo)" onClose={() => setPlanOpen(false)}>
            <form className="mob-form" onSubmit={handleSaveJjvPlan}>
              <div className="mob-field">
                <label htmlFor="jjv-u">Unidad productiva JJV</label>
                <select id="jjv-u" className="mob-select" value={planForm.codigo} onChange={(e) => setPlanForm((f) => ({ ...f, codigo: e.target.value }))}>
                  {sandbox.kpiJjv.map((u) => <option key={u.codigo} value={u.codigo}>{u.nombre}</option>)}
                </select>
              </div>
              <div className="mob-field">
                <label htmlFor="jjv-hp">Horas programadas a sumar</label>
                <input id="jjv-hp" type="number" min="0" max="24" step="0.5" className="mob-input" value={planForm.horasProg} onChange={(e) => setPlanForm((f) => ({ ...f, horasProg: e.target.value }))} />
              </div>
              <div className="mob-field">
                <label htmlFor="jjv-hd">Detención validada (horas)</label>
                <input id="jjv-hd" type="number" min="0" max="24" step="0.5" className="mob-input" value={planForm.horasDet} onChange={(e) => setPlanForm((f) => ({ ...f, horasDet: e.target.value }))} />
              </div>
              <button type="submit" className="mob-btn mob-btn-primary mob-btn-block">Aplicar en sandbox</button>
            </form>
          </MobileBottomSheet>
        </>
      )}
    </>
  )
}

/**
 * 2. Dashboard de Mantenimiento móvil (calculado en vivo desde el sandbox).
 */
export function MobileKpiDashboardMantScreen({ sandbox }) {
  const pend = sandbox.ordenesTrabajo.filter((o) => o.estado === 'Pendiente').length
  const curso = sandbox.ordenesTrabajo.filter((o) => o.estado === 'En curso').length
  const fin = sandbox.ordenesTrabajo.filter((o) => o.estado === 'Finalizada').length
  const total = sandbox.ordenesTrabajo.length
  const cumplimiento = total > 0 ? Math.round((fin / total) * 100) : 0

  return (
    <>
      <div className="mob-kpi-grid">
        <div className="mob-kpi-stat">
          <span className="mob-text-xs">OTs Pendientes</span>
          <span className="mob-kpi-val">{pend}</span>
        </div>
        <div className="mob-kpi-stat">
          <span className="mob-text-xs">OTs En curso</span>
          <span className="mob-kpi-val">{curso}</span>
        </div>
        <div className="mob-kpi-stat">
          <span className="mob-text-xs">OTs Finalizadas</span>
          <span className="mob-kpi-val">{fin}</span>
        </div>
        <div className="mob-kpi-stat">
          <span className="mob-text-xs">Cumplimiento OT</span>
          <span className="mob-kpi-val">{cumplimiento}%</span>
        </div>
      </div>

      <div className="mob-card">
        <h3 className="mob-title-md">Registros en bitácora (sandbox)</h3>
        <p className="mob-text-sm">
          Total intervenciones: <strong>{sandbox.bitacora.length}</strong> · Fallas reportadas:{' '}
          <strong>{sandbox.bitacora.filter((b) => b.esFalla).length}</strong> · Por aprobar:{' '}
          <strong>{sandbox.bitacora.filter((b) => b.estadoValidacion === 'Pendiente').length}</strong>
        </p>
      </div>

      <div className="mob-note">
        <Icon n="info" size="1.1em" style={{ flexShrink: 0 }} />
        <span>Indicadores de Fallas por componente, Backlog detallado, Horas hombre y Costos totales permanecen marcados como pendientes de implementación.</span>
      </div>
    </>
  )
}

/**
 * 3. Dashboard de Inventario móvil (valorización estricta a precio real de compra).
 */
export function MobileKpiDashboardInvScreen({ sandbox }) {
  const valorTotal = sandbox.repuestos.reduce((s, r) => s + r.stock * r.precioCompraReal, 0)
  const sinStockCriticos = sandbox.repuestos.filter((r) => r.stock === 0 && (r.criticidad === 'Alta' || r.criticidad === 'Crítica'))
  const bajoMin = sandbox.repuestos.filter((r) => r.stock > 0 && r.stock <= r.stockMinimo)

  return (
    <>
      <div className="mob-kpi-grid">
        <div className="mob-kpi-stat" style={{ gridColumn: '1 / -1' }}>
          <span className="mob-text-xs">Valor total inventario (precio real de compra)</span>
          <span className="mob-kpi-val">{fmtClp(valorTotal)}</span>
        </div>
        <div className="mob-kpi-stat">
          <span className="mob-text-xs">Críticos sin stock</span>
          <span className="mob-kpi-val" style={{ color: '#dc2626' }}>{sinStockCriticos.length}</span>
        </div>
        <div className="mob-kpi-stat">
          <span className="mob-text-xs">Bajo stock mínimo</span>
          <span className="mob-kpi-val" style={{ color: '#d97706' }}>{bajoMin.length}</span>
        </div>
      </div>

      {sinStockCriticos.map((r) => (
        <article key={r.id} className="mob-card">
          <div className="mob-row-between">
            <strong style={{ fontSize: '0.86rem' }}>{r.nombre}</strong>
            <MobileBadge variant="danger">Stock 0</MobileBadge>
          </div>
          <p className="mob-text-xs">{r.codigo} · Mínimo requerido: {r.stockMinimo} · Criticidad {r.criticidad}</p>
        </article>
      ))}
    </>
  )
}

/**
 * 4. KPI Compras móvil (pendiente de implementación — sin datos simulados).
 */
export function MobileKpiComprasScreen() {
  return (
    <>
      <div className="mob-note">
        <Icon n="info" size="1.15em" style={{ flexShrink: 0 }} />
        <span>
          <strong>Pendiente de implementación:</strong> no se muestran indicadores ficticios de compras hasta activar el flujo transaccional de solicitudes y órdenes de compra.
        </span>
      </div>
      <div className="mob-card">
        <div className="mob-row-between">
          <h3 className="mob-title-md">Indicadores planificados</h3>
          <MobileBadge variant="warn">Pendiente</MobileBadge>
        </div>
        <ul style={{ paddingLeft: '1.1rem', margin: 0, display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
          <li>Solicitudes de compra pendientes</li>
          <li>Órdenes de compra pendientes</li>
          <li>Tiempo de abastecimiento</li>
          <li>Cumplimiento de proveedores</li>
          <li>Gastos reales por período y moneda</li>
        </ul>
      </div>
    </>
  )
}

/**
 * 5. Administración de usuarios móvil (listado, crear/editar y activar/desactivar en sandbox).
 */
export function MobileUsuariosScreen({ sandbox, updateSandbox, askConfirm, showToast }) {
  const [search, setSearch] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState({ id: null, nombre: '', usuario: '', rol: 'Técnico de mantenimiento', area: 'Mantenimiento' })

  const list = sandbox.usuarios.filter((u) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return u.nombre.toLowerCase().includes(q) || u.usuario.toLowerCase().includes(q) || u.rol.toLowerCase().includes(q)
  })

  const handleSave = (e) => {
    e.preventDefault()
    if (!form.nombre.trim() || !form.usuario.trim()) return
    updateSandbox((prev) => ({
      ...prev,
      usuarios: form.id
        ? prev.usuarios.map((u) => (u.id === form.id ? { ...u, ...form } : u))
        : [{ ...form, id: `usr-${Date.now()}`, activo: true }, ...prev.usuarios],
    }))
    setFormOpen(false)
    showToast(form.id ? 'Usuario actualizado (sandbox)' : 'Usuario creado en sandbox')
  }

  const toggleUser = (u) => {
    askConfirm({
      title: `${u.activo ? 'Desactivar' : 'Activar'} cuenta (Demo)`,
      message: `¿Confirmas cambiar el estado de ${u.nombre} (@${u.usuario}) en los datos de prueba? No afecta cuentas reales.`,
      confirmLabel: u.activo ? 'Desactivar' : 'Activar',
      danger: u.activo,
      onConfirm: () => {
        updateSandbox((prev) => ({
          ...prev,
          usuarios: prev.usuarios.map((x) => (x.id === u.id ? { ...x, activo: !x.activo } : x)),
        }))
        showToast(`Estado de @${u.usuario} actualizado`)
      },
    })
  }

  return (
    <>
      <div className="mob-row-between">
        <span className="mob-text-xs">{list.length} usuario(s) en sandbox</span>
        <button
          type="button"
          className="mob-btn mob-btn-primary"
          onClick={() => {
            setForm({ id: null, nombre: '', usuario: '', rol: 'Técnico de mantenimiento', area: 'Mantenimiento' })
            setFormOpen(true)
          }}
        >
          <Icon n="plus" size="0.95em" /> Nuevo usuario
        </button>
      </div>

      <input
        className="mob-input"
        type="search"
        aria-label="Buscar usuario"
        placeholder="Buscar por nombre, usuario o rol..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {list.map((u) => (
        <article key={u.id} className="mob-card">
          <div className="mob-row-between">
            <strong style={{ fontSize: '0.9rem' }}>{u.nombre}</strong>
            <MobileBadge variant={u.activo ? 'ok' : 'neutral'}>{u.activo ? 'Activo' : 'Inactivo'}</MobileBadge>
          </div>
          <p className="mob-text-xs">@{u.usuario} · {u.rol} · {u.area}</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            <button
              type="button"
              className="mob-btn mob-btn-ghost"
              onClick={() => {
                setForm({ id: u.id, nombre: u.nombre, usuario: u.usuario, rol: u.rol, area: u.area })
                setFormOpen(true)
              }}
            >
              Editar
            </button>
            <button type="button" className="mob-btn mob-btn-ghost" onClick={() => toggleUser(u)}>
              {u.activo ? 'Desactivar' : 'Activar'}
            </button>
          </div>
        </article>
      ))}

      <MobileBottomSheet open={formOpen} title={form.id ? 'Editar usuario (Demo)' : 'Nuevo usuario (Demo)'} onClose={() => setFormOpen(false)}>
        <form className="mob-form" onSubmit={handleSave}>
          <div className="mob-field">
            <label htmlFor="u-nom">Nombre completo *</label>
            <input id="u-nom" required className="mob-input" value={form.nombre} onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="u-usr">Nombre de usuario *</label>
            <input id="u-usr" required className="mob-input" value={form.usuario} onChange={(e) => setForm((f) => ({ ...f, usuario: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="u-rol">Rol</label>
            <select id="u-rol" className="mob-select" value={form.rol} onChange={(e) => setForm((f) => ({ ...f, rol: e.target.value }))}>
              {PERFILES_PROPUESTOS.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
            </select>
          </div>
          <div className="mob-field">
            <label htmlFor="u-area">Área</label>
            <input id="u-area" className="mob-input" value={form.area} onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))} />
          </div>
          <button type="submit" className="mob-btn mob-btn-primary mob-btn-block">Guardar en sandbox</button>
        </form>
      </MobileBottomSheet>
    </>
  )
}

/**
 * 6. Roles, permisos y registro de actividad (Propuesta / Pendiente de implementación).
 */
export function MobileRolesPermisosScreen({ sandbox }) {
  return (
    <>
      <div className="mob-note">
        <Icon n="shield" size="1.15em" style={{ flexShrink: 0 }} />
        <span>
          <strong>Pendiente de implementación:</strong> las políticas RLS y permisos de producción permanecen sin cambios. Aquí se previsualizan los 8 perfiles propuestos y la trazabilidad local del sandbox.
        </span>
      </div>

      <div className="mob-card">
        <div className="mob-row-between">
          <h3 className="mob-title-md">Perfiles corporativos propuestos (8)</h3>
          <MobileBadge variant="warn">Propuesta</MobileBadge>
        </div>
        {PERFILES_PROPUESTOS.map((p) => (
          <div key={p.name} style={{ paddingBlock: '0.4rem', borderBottom: '1px solid var(--border-color)' }}>
            <strong style={{ fontSize: '0.86rem' }}>{p.name}</strong>
            <p className="mob-text-xs">{p.scope}</p>
          </div>
        ))}
      </div>

      <div className="mob-card">
        <h3 className="mob-title-md">Registro de actividad (sandbox)</h3>
        <ol className="mob-timeline">
          {sandbox.actividad.slice(0, 8).map((a) => (
            <li key={a.id}>
              <strong>{a.usuario}</strong> · <span className="mob-text-xs">{a.fecha}</span>
              <p className="mob-text-xs">{a.accion}</p>
            </li>
          ))}
        </ol>
      </div>
    </>
  )
}
