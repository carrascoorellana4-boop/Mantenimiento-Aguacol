import { useState, useMemo } from 'react'
import Icon from '../../components/Icon'
import { MobileBottomSheet, MobileBadge } from '../MobileUiPrimitives'

const nowStamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ')
const fmtClp = (v) => `$${Math.round(Number(v) || 0).toLocaleString('es-CL')}`
const fmtMoney = (v, m) => (m === 'USD' ? `US$ ${Number(v).toLocaleString('es-CL', { minimumFractionDigits: 2 })}` : fmtClp(v))

/**
 * 1. Inventario móvil (tarjetas de repuestos, filtros, ficha detalle y formulario crear/editar).
 */
export function MobileInventarioScreen({ sandbox, updateSandbox, showToast }) {
  const [search, setSearch] = useState('')
  const [onlyAlert, setOnlyAlert] = useState(false)
  const [selected, setSelected] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState({
    id: null,
    codigo: '',
    nombre: '',
    categoria: 'Mecánica',
    ubicacion: '',
    stock: '0',
    stockMinimo: '2',
    stockMaximo: '10',
    criticidad: 'Media',
    precioCompraReal: '',
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sandbox.repuestos.filter((r) => {
      if (onlyAlert && r.stock > r.stockMinimo) return false
      if (!q) return true
      return r.codigo.toLowerCase().includes(q) || r.nombre.toLowerCase().includes(q) || r.categoria.toLowerCase().includes(q)
    })
  }, [sandbox.repuestos, search, onlyAlert])

  const openEdit = (r) => {
    setSelected(null)
    setForm({
      id: r.id,
      codigo: r.codigo,
      nombre: r.nombre,
      categoria: r.categoria,
      ubicacion: r.ubicacion,
      stock: String(r.stock),
      stockMinimo: String(r.stockMinimo),
      stockMaximo: String(r.stockMaximo),
      criticidad: r.criticidad,
      precioCompraReal: String(r.precioCompraReal),
    })
    setFormOpen(true)
  }

  const handleSave = (e) => {
    e.preventDefault()
    if (!form.codigo.trim() || !form.nombre.trim()) return
    const record = {
      id: form.id || `rep-${Date.now()}`,
      codigo: form.codigo.trim().toUpperCase(),
      nombre: form.nombre.trim(),
      categoria: form.categoria,
      ubicacion: form.ubicacion.trim() || 'Bodega General',
      stock: Math.max(0, Number(form.stock) || 0),
      stockMinimo: Math.max(0, Number(form.stockMinimo) || 0),
      stockMaximo: Math.max(1, Number(form.stockMaximo) || 10),
      criticidad: form.criticidad,
      precioCompraReal: Math.max(0, Number(form.precioCompraReal) || 0),
      moneda: 'CLP',
      unidad: 'UND',
    }
    updateSandbox((prev) => ({
      ...prev,
      repuestos: form.id
        ? prev.repuestos.map((r) => (r.id === form.id ? record : r))
        : [record, ...prev.repuestos],
    }))
    setFormOpen(false)
    showToast(form.id ? 'Repuesto actualizado (sandbox)' : 'Repuesto creado (sandbox)')
  }

  return (
    <>
      <div className="mob-note">
        <Icon n="info" size="1.1em" style={{ flexShrink: 0 }} />
        <span>Valorización basada exclusivamente en <strong>precio real de compra</strong> (sin costos promedio).</span>
      </div>

      <div className="mob-row-between">
        <span className="mob-text-xs">{filtered.length} repuesto(s)</span>
        <button
          type="button"
          className="mob-btn mob-btn-primary"
          onClick={() => {
            setForm({ id: null, codigo: '', nombre: '', categoria: 'Mecánica', ubicacion: '', stock: '0', stockMinimo: '2', stockMaximo: '10', criticidad: 'Media', precioCompraReal: '' })
            setFormOpen(true)
          }}
        >
          <Icon n="plus" size="0.95em" /> Nuevo repuesto
        </button>
      </div>

      <div className="mob-card">
        <input
          className="mob-input"
          type="search"
          aria-label="Buscar repuesto"
          placeholder="Buscar por código, descripción o categoría..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="mob-chips">
          <button type="button" className={`mob-chip ${!onlyAlert ? 'active' : ''}`} onClick={() => setOnlyAlert(false)}>Todos</button>
          <button type="button" className={`mob-chip ${onlyAlert ? 'active' : ''}`} onClick={() => setOnlyAlert(true)}>Stock crítico / bajo mínimo</button>
        </div>
      </div>

      {filtered.map((r) => {
        const estadoStock = r.stock === 0 ? 'danger' : r.stock <= r.stockMinimo ? 'warn' : 'ok'
        return (
          <button key={r.id} type="button" className="mob-card mob-card-interactive" onClick={() => setSelected(r)}>
            <div className="mob-row-between">
              <span className="mob-text-xs" style={{ fontFamily: 'monospace' }}>{r.codigo}</span>
              <MobileBadge variant={estadoStock}>Stock: {r.stock} {r.unidad}</MobileBadge>
            </div>
            <h3 className="mob-title-md">{r.nombre}</h3>
            <p className="mob-text-xs">{r.categoria} · {r.ubicacion} · Criticidad {r.criticidad}</p>
            <div className="mob-row-between">
              <span className="mob-text-xs">Mín {r.stockMinimo} / Máx {r.stockMaximo}</span>
              <strong style={{ fontSize: '0.84rem' }}>Real: {fmtClp(r.precioCompraReal)}</strong>
            </div>
          </button>
        )
      })}

      <MobileBottomSheet
        open={Boolean(selected)}
        title={selected?.nombre || ''}
        subtitle={selected ? `${selected.codigo} · ${selected.categoria}` : ''}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <>
            <div className="mob-kpi-grid">
              <div className="mob-kpi-stat">
                <span className="mob-text-xs">Stock actual</span>
                <span className="mob-kpi-val">{selected.stock} {selected.unidad}</span>
              </div>
              <div className="mob-kpi-stat">
                <span className="mob-text-xs">Precio real compra</span>
                <span className="mob-kpi-val" style={{ fontSize: '1.1rem' }}>{fmtClp(selected.precioCompraReal)}</span>
              </div>
            </div>
            <p className="mob-text-sm">Ubicación: <strong>{selected.ubicacion}</strong> · Mínimo: {selected.stockMinimo} · Máximo: {selected.stockMaximo}</p>
            <p className="mob-text-sm">Valor en stock: <strong>{fmtClp(selected.stock * selected.precioCompraReal)}</strong></p>
            <button type="button" className="mob-btn mob-btn-primary mob-btn-block" onClick={() => openEdit(selected)}>
              <Icon n="edit" size="1em" /> Editar ficha de repuesto
            </button>
          </>
        )}
      </MobileBottomSheet>

      <MobileBottomSheet open={formOpen} title={form.id ? 'Editar repuesto' : 'Nuevo repuesto'} onClose={() => setFormOpen(false)}>
        <form className="mob-form" onSubmit={handleSave}>
          <div className="mob-field">
            <label htmlFor="rep-cod">Código interno *</label>
            <input id="rep-cod" required className="mob-input" value={form.codigo} onChange={(e) => setForm((f) => ({ ...f, codigo: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="rep-nom">Descripción técnica *</label>
            <input id="rep-nom" required className="mob-input" value={form.nombre} onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="rep-cat">Categoría</label>
            <select id="rep-cat" className="mob-select" value={form.categoria} onChange={(e) => setForm((f) => ({ ...f, categoria: e.target.value }))}>
              <option value="Mecánica">Mecánica</option>
              <option value="Eléctrica / Control">Eléctrica / Control</option>
              <option value="Hidráulica / Refrigeración">Hidráulica / Refrigeración</option>
              <option value="Neumática">Neumática</option>
            </select>
          </div>
          <div className="mob-field">
            <label htmlFor="rep-ub">Ubicación física</label>
            <input id="rep-ub" className="mob-input" value={form.ubicacion} onChange={(e) => setForm((f) => ({ ...f, ubicacion: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="rep-st">Stock actual</label>
            <input id="rep-st" type="number" min="0" className="mob-input" value={form.stock} onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="rep-min">Stock mínimo</label>
            <input id="rep-min" type="number" min="0" className="mob-input" value={form.stockMinimo} onChange={(e) => setForm((f) => ({ ...f, stockMinimo: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="rep-pr">Precio real de compra (CLP)</label>
            <input id="rep-pr" type="number" min="0" className="mob-input" value={form.precioCompraReal} onChange={(e) => setForm((f) => ({ ...f, precioCompraReal: e.target.value }))} />
          </div>
          <button type="submit" className="mob-btn mob-btn-primary mob-btn-block">Guardar repuesto</button>
        </form>
      </MobileBottomSheet>
    </>
  )
}

/**
 * 2. Bodega móvil (entradas, salidas / retiros asociados a OT y kardex trazable).
 */
export function MobileBodegaScreen({ sandbox, updateSandbox, askConfirm, showToast }) {
  const [tab, setTab] = useState('movimientos')
  const [repId, setRepId] = useState(sandbox.repuestos[0]?.id || '')
  const [cantidad, setCantidad] = useState('1')
  const [otCodigo, setOtCodigo] = useState('')
  const [obs, setObs] = useState('')

  const handleMovimiento = (tipo) => (e) => {
    e.preventDefault()
    const qty = Number(cantidad)
    const rep = sandbox.repuestos.find((r) => r.id === repId)
    if (!rep || !Number.isFinite(qty) || qty <= 0) {
      showToast('Ingrese una cantidad válida')
      return
    }
    if (tipo === 'Salida' && qty > rep.stock) {
      showToast(`Stock insuficiente (${rep.stock} disponibles)`)
      return
    }
    askConfirm({
      title: `Confirmar ${tipo.toLowerCase()} de bodega`,
      message: `${tipo} de ${qty} ${rep.unidad} de ${rep.nombre}${otCodigo ? ` vinculada a ${otCodigo}` : ''} en sandbox.`,
      confirmLabel: `Registrar ${tipo}`,
      onConfirm: () => {
        updateSandbox((prev) => ({
          ...prev,
          repuestos: prev.repuestos.map((r) =>
            r.id === rep.id ? { ...r, stock: tipo === 'Entrada' ? r.stock + qty : r.stock - qty } : r
          ),
          movimientos: [
            {
              id: `mov-${Date.now()}`,
              fecha: nowStamp(),
              tipo,
              repuestoCodigo: rep.codigo,
              repuestoNombre: rep.nombre,
              cantidad: qty,
              otCodigo: otCodigo || null,
              usuario: prev.meta.usuarioConectado.nombre,
              observaciones: obs.trim() || `${tipo} registrada en móvil`,
            },
            ...prev.movimientos,
          ],
        }))
        setCantidad('1')
        setObs('')
        setTab('movimientos')
        showToast(`${tipo} registrada en kardex (sandbox)`)
      },
    })
  }

  return (
    <>
      <div className="mob-segmented">
        <button type="button" className={`mob-seg-btn ${tab === 'movimientos' ? 'active' : ''}`} onClick={() => setTab('movimientos')}>
          Movimientos
        </button>
        <button type="button" className={`mob-seg-btn ${tab === 'entrada' ? 'active' : ''}`} onClick={() => setTab('entrada')}>
          + Entrada
        </button>
        <button type="button" className={`mob-seg-btn ${tab === 'salida' ? 'active' : ''}`} onClick={() => setTab('salida')}>
          − Salida / OT
        </button>
      </div>

      {tab === 'movimientos' && (
        <>
          {sandbox.movimientos.map((m) => (
            <article key={m.id} className="mob-card">
              <div className="mob-row-between">
                <MobileBadge variant={m.tipo === 'Entrada' ? 'ok' : 'warn'}>{m.tipo} · {m.cantidad}</MobileBadge>
                <span className="mob-text-xs">{m.fecha}</span>
              </div>
              <h3 className="mob-title-md">{m.repuestoNombre}</h3>
              <p className="mob-text-xs">{m.repuestoCodigo} {m.otCodigo ? `· ${m.otCodigo}` : ''} · Responsable: {m.usuario}</p>
              <p className="mob-text-sm">{m.observaciones}</p>
            </article>
          ))}
        </>
      )}

      {(tab === 'entrada' || tab === 'salida') && (
        <form className="mob-card mob-form" onSubmit={handleMovimiento(tab === 'entrada' ? 'Entrada' : 'Salida')}>
          <h3 className="mob-title-md">{tab === 'entrada' ? 'Registrar entrada de material' : 'Registrar salida / retiro OT'}</h3>
          <div className="mob-field">
            <label htmlFor="bod-rep">Repuesto</label>
            <select id="bod-rep" className="mob-select" value={repId} onChange={(e) => setRepId(e.target.value)}>
              {sandbox.repuestos.map((r) => (
                <option key={r.id} value={r.id}>{r.codigo} · {r.nombre} (Stock: {r.stock})</option>
              ))}
            </select>
          </div>
          <div className="mob-field">
            <label htmlFor="bod-qty">Cantidad *</label>
            <input id="bod-qty" type="number" min="1" required className="mob-input" value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
          </div>
          {tab === 'salida' && (
            <div className="mob-field">
              <label htmlFor="bod-ot">Orden de trabajo asociada (opcional)</label>
              <select id="bod-ot" className="mob-select" value={otCodigo} onChange={(e) => setOtCodigo(e.target.value)}>
                <option value="">Sin OT asociada</option>
                {sandbox.ordenesTrabajo.map((o) => (
                  <option key={o.id} value={o.codigo_ot}>{o.codigo_ot} · {o.equipo_nombre}</option>
                ))}
              </select>
            </div>
          )}
          <div className="mob-field">
            <label htmlFor="bod-obs">Observaciones</label>
            <input id="bod-obs" className="mob-input" placeholder="Detalle del movimiento..." value={obs} onChange={(e) => setObs(e.target.value)} />
          </div>
          <button type="submit" className="mob-btn mob-btn-primary mob-btn-block">
            Confirmar {tab === 'entrada' ? 'entrada' : 'retiro'}
          </button>
        </form>
      )}
    </>
  )
}

/**
 * 3. Compras móvil (historial real de adquisiciones + registro histórico sin tocar stock + roadmap OC).
 */
export function MobileComprasScreen({ sandbox, updateSandbox, showToast }) {
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState({
    proveedorId: sandbox.proveedores[0]?.id || '',
    repuestoCodigo: sandbox.repuestos[0]?.codigo || '',
    fecha: new Date().toISOString().slice(0, 10),
    cantidad: '1',
    precioUnitario: '',
    moneda: 'CLP',
    tipoDoc: 'Factura',
    numDoc: '',
  })

  const provMap = useMemo(() => Object.fromEntries(sandbox.proveedores.map((p) => [p.id, p.razonSocial])), [sandbox.proveedores])

  const handleSave = (e) => {
    e.preventDefault()
    const rep = sandbox.repuestos.find((r) => r.codigo === form.repuestoCodigo)
    if (!rep || !Number(form.precioUnitario)) return
    updateSandbox((prev) => ({
      ...prev,
      comprasHistoricas: [
        {
          id: `comp-${Date.now()}`,
          proveedorId: form.proveedorId,
          fecha: form.fecha,
          repuestoCodigo: rep.codigo,
          repuestoNombre: rep.nombre,
          cantidad: Math.max(1, Number(form.cantidad) || 1),
          precioUnitario: Number(form.precioUnitario),
          moneda: form.moneda,
          tipoDoc: form.tipoDoc,
          numDoc: form.numDoc.trim() || 'S/N',
          observaciones: 'Registro histórico móvil (sin impacto en stock)',
        },
        ...prev.comprasHistoricas,
      ],
    }))
    setFormOpen(false)
    showToast('Compra histórica registrada sin alterar stock')
  }

  return (
    <>
      <div className="mob-note">
        <Icon n="info" size="1.1em" style={{ flexShrink: 0 }} />
        <span>Las compras históricas conservan <strong>precio real por moneda</strong> y NO alteran existencias de inventario.</span>
      </div>

      <div className="mob-row-between">
        <span className="mob-text-xs">Historial real ({sandbox.comprasHistoricas.length})</span>
        <button type="button" className="mob-btn mob-btn-primary" onClick={() => setFormOpen(true)}>
          <Icon n="plus" size="0.95em" /> Compra histórica
        </button>
      </div>

      {sandbox.comprasHistoricas.map((c) => (
        <article key={c.id} className="mob-card">
          <div className="mob-row-between">
            <span className="mob-text-xs">{c.fecha} · {c.tipoDoc} {c.numDoc}</span>
            <MobileBadge variant="info">{c.moneda}</MobileBadge>
          </div>
          <h3 className="mob-title-md">{c.repuestoNombre}</h3>
          <p className="mob-text-xs">{c.repuestoCodigo} · {provMap[c.proveedorId] || 'Proveedor'}</p>
          <div className="mob-row-between">
            <span className="mob-text-sm">Cant: {c.cantidad} × {fmtMoney(c.precioUnitario, c.moneda)}</span>
            <strong>{fmtMoney(c.cantidad * c.precioUnitario, c.moneda)}</strong>
          </div>
        </article>
      ))}

      <div className="mob-card">
        <div className="mob-row-between">
          <h3 className="mob-title-md">Ciclo transaccional de compras</h3>
          <MobileBadge variant="warn">Pendiente</MobileBadge>
        </div>
        <p className="mob-text-xs">
          Solicitudes de compra, cotizaciones, comparación de proveedores, aprobaciones, órdenes de compra y recepción física se habilitarán en etapa posterior.
        </p>
      </div>

      <MobileBottomSheet open={formOpen} title="Registrar compra histórica" onClose={() => setFormOpen(false)}>
        <form className="mob-form" onSubmit={handleSave}>
          <div className="mob-field">
            <label htmlFor="cmp-prov">Proveedor</label>
            <select id="cmp-prov" className="mob-select" value={form.proveedorId} onChange={(e) => setForm((f) => ({ ...f, proveedorId: e.target.value }))}>
              {sandbox.proveedores.map((p) => <option key={p.id} value={p.id}>{p.razonSocial}</option>)}
            </select>
          </div>
          <div className="mob-field">
            <label htmlFor="cmp-rep">Repuesto</label>
            <select id="cmp-rep" className="mob-select" value={form.repuestoCodigo} onChange={(e) => setForm((f) => ({ ...f, repuestoCodigo: e.target.value }))}>
              {sandbox.repuestos.map((r) => <option key={r.codigo} value={r.codigo}>{r.codigo} · {r.nombre}</option>)}
            </select>
          </div>
          <div className="mob-field">
            <label htmlFor="cmp-fecha">Fecha real de compra</label>
            <input id="cmp-fecha" type="date" className="mob-input" value={form.fecha} onChange={(e) => setForm((f) => ({ ...f, fecha: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="cmp-cant">Cantidad</label>
            <input id="cmp-cant" type="number" min="1" className="mob-input" value={form.cantidad} onChange={(e) => setForm((f) => ({ ...f, cantidad: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="cmp-pr">Precio unitario real *</label>
            <input id="cmp-pr" type="number" min="1" required className="mob-input" value={form.precioUnitario} onChange={(e) => setForm((f) => ({ ...f, precioUnitario: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="cmp-mon">Moneda</label>
            <select id="cmp-mon" className="mob-select" value={form.moneda} onChange={(e) => setForm((f) => ({ ...f, moneda: e.target.value }))}>
              <option value="CLP">CLP</option>
              <option value="USD">USD</option>
            </select>
          </div>
          <div className="mob-field">
            <label htmlFor="cmp-doc">N° Documento</label>
            <input id="cmp-doc" className="mob-input" placeholder="Ej. FAC-11204" value={form.numDoc} onChange={(e) => setForm((f) => ({ ...f, numDoc: e.target.value }))} />
          </div>
          <button type="submit" className="mob-btn mob-btn-primary mob-btn-block">Guardar registro histórico</button>
        </form>
      </MobileBottomSheet>
    </>
  )
}

/**
 * 4. Proveedores móvil (CRUD + Hoja de vida comercial con precios históricos).
 */
export function MobileProveedoresScreen({ sandbox, updateSandbox, askConfirm, showToast }) {
  const [selectedId, setSelectedId] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState({ id: null, rut: '', razonSocial: '', contacto: '', telefono: '', correo: '' })

  const selected = sandbox.proveedores.find((p) => p.id === selectedId) || null
  const comprasProv = useMemo(() => {
    if (!selected) return []
    return sandbox.comprasHistoricas
      .filter((c) => c.proveedorId === selected.id)
      .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
  }, [sandbox.comprasHistoricas, selected])

  const handleSave = (e) => {
    e.preventDefault()
    if (!form.rut.trim() || !form.razonSocial.trim()) return
    updateSandbox((prev) => ({
      ...prev,
      proveedores: form.id
        ? prev.proveedores.map((p) => (p.id === form.id ? { ...p, ...form } : p))
        : [{ ...form, id: `prov-${Date.now()}`, estado: 'Activo', repuestosAsociados: [] }, ...prev.proveedores],
    }))
    setFormOpen(false)
    showToast(form.id ? 'Proveedor actualizado (sandbox)' : 'Proveedor creado (sandbox)')
  }

  const toggleEstado = (prov) => {
    const next = prov.estado === 'Activo' ? 'Inactivo' : 'Activo'
    askConfirm({
      title: `${next === 'Inactivo' ? 'Desactivar' : 'Reactivar'} proveedor`,
      message: `El proveedor "${prov.razonSocial}" pasará a estado ${next} conservando todo su historial comercial.`,
      confirmLabel: next === 'Inactivo' ? 'Desactivar' : 'Reactivar',
      danger: next === 'Inactivo',
      onConfirm: () => {
        updateSandbox((prev) => ({
          ...prev,
          proveedores: prev.proveedores.map((p) => (p.id === prov.id ? { ...p, estado: next } : p)),
        }))
        showToast(`Proveedor marcado como ${next}`)
      },
    })
  }

  return (
    <>
      <div className="mob-row-between">
        <span className="mob-text-xs">{sandbox.proveedores.length} proveedor(es)</span>
        <button
          type="button"
          className="mob-btn mob-btn-primary"
          onClick={() => {
            setForm({ id: null, rut: '', razonSocial: '', contacto: '', telefono: '', correo: '' })
            setFormOpen(true)
          }}
        >
          <Icon n="plus" size="0.95em" /> Nuevo proveedor
        </button>
      </div>

      {sandbox.proveedores.map((p) => (
        <button key={p.id} type="button" className="mob-card mob-card-interactive" onClick={() => setSelectedId(p.id)}>
          <div className="mob-row-between">
            <span className="mob-text-xs" style={{ fontFamily: 'monospace' }}>{p.rut}</span>
            <MobileBadge variant={p.estado === 'Activo' ? 'ok' : 'neutral'}>{p.estado}</MobileBadge>
          </div>
          <h3 className="mob-title-md">{p.razonSocial}</h3>
          <p className="mob-text-xs">{p.contacto} · {p.telefono}</p>
        </button>
      ))}

      <MobileBottomSheet
        open={Boolean(selected)}
        title="Hoja de vida comercial"
        subtitle={selected?.razonSocial || ''}
        onClose={() => setSelectedId(null)}
      >
        {selected && (
          <>
            <div className="mob-card">
              <div className="mob-row-between">
                <strong>RUT: {selected.rut}</strong>
                <MobileBadge variant={selected.estado === 'Activo' ? 'ok' : 'neutral'}>{selected.estado}</MobileBadge>
              </div>
              <p className="mob-text-sm">Contacto: {selected.contacto || '—'}</p>
              <p className="mob-text-xs">{selected.telefono} · {selected.correo}</p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="mob-btn mob-btn-ghost"
                  onClick={() => {
                    setForm({ id: selected.id, rut: selected.rut, razonSocial: selected.razonSocial, contacto: selected.contacto, telefono: selected.telefono, correo: selected.correo })
                    setSelectedId(null)
                    setFormOpen(true)
                  }}
                >
                  Editar
                </button>
                <button type="button" className="mob-btn mob-btn-ghost" onClick={() => toggleEstado(selected)}>
                  {selected.estado === 'Activo' ? 'Desactivar' : 'Reactivar'}
                </button>
              </div>
            </div>

            <div className="mob-card">
              <h4 className="mob-title-md">Historial de precios reales ({comprasProv.length})</h4>
              {comprasProv.length === 0 ? (
                <p className="mob-text-xs">Sin compras históricas registradas para este proveedor.</p>
              ) : (
                comprasProv.map((c) => (
                  <div key={c.id} style={{ paddingBlock: '0.35rem', borderBottom: '1px solid var(--border-color)' }}>
                    <div className="mob-row-between">
                      <strong style={{ fontSize: '0.84rem' }}>{c.repuestoNombre}</strong>
                      <strong>{fmtMoney(c.precioUnitario, c.moneda)}</strong>
                    </div>
                    <span className="mob-text-xs">{c.fecha} · Cant: {c.cantidad} · {c.tipoDoc} {c.numDoc}</span>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </MobileBottomSheet>

      <MobileBottomSheet open={formOpen} title={form.id ? 'Editar proveedor' : 'Nuevo proveedor'} onClose={() => setFormOpen(false)}>
        <form className="mob-form" onSubmit={handleSave}>
          <div className="mob-field">
            <label htmlFor="prv-rut">RUT / ID tributario *</label>
            <input id="prv-rut" required className="mob-input" value={form.rut} onChange={(e) => setForm((f) => ({ ...f, rut: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="prv-rs">Razón social *</label>
            <input id="prv-rs" required className="mob-input" value={form.razonSocial} onChange={(e) => setForm((f) => ({ ...f, razonSocial: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="prv-con">Contacto</label>
            <input id="prv-con" className="mob-input" value={form.contacto} onChange={(e) => setForm((f) => ({ ...f, contacto: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="prv-tel">Teléfono</label>
            <input id="prv-tel" className="mob-input" value={form.telefono} onChange={(e) => setForm((f) => ({ ...f, telefono: e.target.value }))} />
          </div>
          <div className="mob-field">
            <label htmlFor="prv-mail">Correo electrónico</label>
            <input id="prv-mail" type="email" className="mob-input" value={form.correo} onChange={(e) => setForm((f) => ({ ...f, correo: e.target.value }))} />
          </div>
          <button type="submit" className="mob-btn mob-btn-primary mob-btn-block">Guardar proveedor</button>
        </form>
      </MobileBottomSheet>
    </>
  )
}
