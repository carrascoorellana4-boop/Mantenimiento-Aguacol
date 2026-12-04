import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import './ComprasProveedoresView.css'

const emptyProveedor = { rut_identificador: '', razon_social: '', contacto: '', telefono: '', email: '', estado: 'Activo' }
const emptyVinculo = { repuesto_id: '', codigo_proveedor: '' }
const emptyCompra = {
  repuesto_id: '', fecha_compra: '', cantidad: '1', precio_unitario: '', moneda: 'CLP',
  documento_tipo: 'Factura', numero_documento: '', observaciones: ''
}
const dateToday = () => {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
const money = (v, moneda = 'CLP') => {
  if (v === null || v === undefined || v === '') return '—'
  const digits = moneda === 'CLP' ? 0 : 2
  return new Intl.NumberFormat('es-CL', {
    style: 'currency', currency: moneda || 'CLP',
    minimumFractionDigits: digits, maximumFractionDigits: digits
  }).format(Number(v))
}
const normId = s => String(s || '').trim().replace(/[.\s]/g, '').toUpperCase()
const num = v => Number(String(v).trim().replace(',', '.'))
const formatDate = s => s ? String(s).slice(8, 10) + '/' + String(s).slice(5, 7) + '/' + String(s).slice(0, 4) : '—'

export default function ComprasProveedoresView({ session, isAdmin = false }) {
  const [proveedores, setProveedores] = useState([])
  const [repuestos, setRepuestos] = useState([])
  const [vinculos, setVinculos] = useState([])
  const [compras, setCompras] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [search, setSearch] = useState('')
  const [section, setSection] = useState('historial')
  const [proveedorForm, setProveedorForm] = useState(emptyProveedor)
  const [editingId, setEditingId] = useState('')
  const [vinculoForm, setVinculoForm] = useState(emptyVinculo)
  const [compraForm, setCompraForm] = useState({ ...emptyCompra, fecha_compra: dateToday() })
  const [filterItem, setFilterItem] = useState('')
  const [showProveedorForm, setShowProveedorForm] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const requests = await Promise.all([
        supabase.from('proveedor').select('id,rut_identificador,razon_social,contacto,telefono,email,estado,created_at').order('razon_social'),
        supabase.from('repuesto').select('id,codigo,nombre,categoria,unidad_medida,estado').order('codigo'),
        supabase.from('repuesto_proveedor').select('id,proveedor_id,repuesto_id,codigo_proveedor,precio,moneda,es_preferente,created_at'),
        supabase.from('compra_repuesto').select('id,proveedor_id,repuesto_id,fecha_compra,cantidad,precio_unitario,moneda,documento_tipo,numero_documento,observaciones,registrado_por_nombre,created_at')
          .order('fecha_compra', { ascending: false }).order('created_at', { ascending: false }).limit(10000)
      ])
      const firstError = requests.find(x => x.error)?.error
      if (firstError) throw firstError
      setProveedores(requests[0].data || [])
      setRepuestos(requests[1].data || [])
      setVinculos(requests[2].data || [])
      setCompras(requests[3].data || [])
      setSelectedId(previous => previous || requests[0].data?.[0]?.id || '')
    } catch (e) {
      setError(e.code === '42P01' || /compra_repuesto|schema cache/i.test(e.message || '')
        ? 'Falta instalar la migración 84 en la base del servidor. El registro de proveedores y el historial necesitan esa preparación.'
        : 'No se pudo cargar Compras y Proveedores: ' + e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { if (session) load(); else setLoading(false) }, [session, load])

  const selected = proveedores.find(p => p.id === selectedId) || null
  const repuestoMap = useMemo(() => new Map(repuestos.map(r => [r.id, r])), [repuestos])
  const filteredProveedores = proveedores.filter(p =>
    [p.razon_social, p.rut_identificador, p.contacto].join(' ').toLowerCase().includes(search.toLowerCase()))
  const linked = vinculos.filter(v => v.proveedor_id === selectedId).sort((a,b) =>
    String(repuestoMap.get(a.repuesto_id)?.codigo || '').localeCompare(String(repuestoMap.get(b.repuesto_id)?.codigo || '')))
  const historial = compras.filter(c => c.proveedor_id === selectedId &&
    (!filterItem || c.repuesto_id === filterItem))
  const totalCLP = historial.filter(c => c.moneda === 'CLP').reduce((s,c)=>s + Number(c.cantidad) * Number(c.precio_unitario),0)
  const ultimasCompras = useMemo(() => {
    const map = new Map()
    compras.filter(c => c.proveedor_id === selectedId)
      .slice().sort((a,b) => (b.fecha_compra || '').localeCompare(a.fecha_compra || '') ||
        (b.created_at || '').localeCompare(a.created_at || ''))
      .forEach(c => { if (!map.has(c.repuesto_id)) map.set(c.repuesto_id, c) })
    return map
  }, [compras, selectedId])
  const linkedIds = new Set(linked.map(v => v.repuesto_id))

  const saveProveedor = async e => {
    e.preventDefault()
    if (!isAdmin || saving) return
    setError(''); setNotice('')
    const rut = normId(proveedorForm.rut_identificador)
    const razon = proveedorForm.razon_social.trim()
    if (!rut || !razon) return setError('RUT/identificador y razón social son obligatorios.')
    if (proveedores.some(p => p.id !== editingId && normId(p.rut_identificador) === rut)) {
      return setError('Ya existe un proveedor registrado con ese RUT o identificador.')
    }
    const payload = {
      rut_identificador: rut, razon_social: razon,
      contacto: proveedorForm.contacto.trim() || null,
      telefono: proveedorForm.telefono.trim() || null,
      email: proveedorForm.email.trim() || null,
      estado: proveedorForm.estado
    }
    setSaving(true)
    try {
      const query = editingId
        ? supabase.from('proveedor').update(payload).eq('id', editingId)
        : supabase.from('proveedor').insert([payload])
      const { data, error: err } = await query.select('id').single()
      if (err) throw err
      setSelectedId(data.id)
      setProveedorForm(emptyProveedor)
      setEditingId('')
      setShowProveedorForm(false)
      setNotice(editingId ? 'Proveedor actualizado correctamente.' : 'Proveedor registrado correctamente.')
      await load()
    } catch(e) { setError('No se pudo guardar el proveedor: ' + e.message) }
    finally { setSaving(false) }
  }

  const beginEdit = () => {
    if (!selected || !isAdmin) return
    setProveedorForm({
      rut_identificador: selected.rut_identificador || '',
      razon_social: selected.razon_social || '',
      contacto: selected.contacto || '', telefono: selected.telefono || '',
      email: selected.email || '', estado: selected.estado || 'Activo'
    })
    setEditingId(selected.id)
    setShowProveedorForm(true)
    setError(''); setNotice('')
  }

  const saveVinculo = async e => {
    e.preventDefault()
    if (!isAdmin || saving || !selected) return
    setError(''); setNotice('')
    if (!vinculoForm.repuesto_id) return setError('Selecciona un repuesto existente.')
    if (linkedIds.has(vinculoForm.repuesto_id)) return setError('Este repuesto ya está vinculado con el proveedor.')
    setSaving(true)
    try {
      const { error: err } = await supabase.from('repuesto_proveedor').insert([{
        proveedor_id: selected.id,
        repuesto_id: vinculoForm.repuesto_id,
        codigo_proveedor: vinculoForm.codigo_proveedor.trim() || null
      }])
      if (err) throw err
      setVinculoForm(emptyVinculo)
      setNotice('Repuesto vinculado al proveedor. Para guardar un precio real, registra la compra correspondiente.')
      await load()
    } catch(e) { setError('No se pudo vincular el repuesto: ' + e.message) }
    finally { setSaving(false) }
  }

  const saveCompra = async e => {
    e.preventDefault()
    if (!isAdmin || saving || !selected) return
    setError(''); setNotice('')
    if (!compraForm.repuesto_id || !compraForm.fecha_compra) return setError('Selecciona un repuesto y la fecha de compra.')
    const cantidad = num(compraForm.cantidad)
    const precio = num(compraForm.precio_unitario)
    if (!Number.isFinite(cantidad) || cantidad <= 0 || !Number.isFinite(precio) || precio < 0)
      return setError('La cantidad debe ser positiva y el precio unitario no puede ser negativo.')
    if (!['CLP', 'USD', 'EUR'].includes(compraForm.moneda))
      return setError('La moneda seleccionada no está permitida.')
    const empleado = session?.user?.email?.split('@')[0] || ''
    setSaving(true)
    try {
      const { error: err } = await supabase.from('compra_repuesto').insert([{
        proveedor_id: selected.id,
        repuesto_id: compraForm.repuesto_id,
        fecha_compra: compraForm.fecha_compra,
        cantidad,
        precio_unitario: precio,
        moneda: compraForm.moneda,
        documento_tipo: compraForm.documento_tipo,
        numero_documento: compraForm.numero_documento.trim() || null,
        observaciones: compraForm.observaciones.trim() || null,
        registrado_por_nombre: empleado
      }])
      if (err) throw err
      setCompraForm({ ...emptyCompra, fecha_compra: dateToday() })
      setSection('historial'); setFilterItem('')
      setNotice('Compra histórica guardada y vinculada automáticamente al proveedor. No se modificó el stock.')
      await load()
    } catch(e) { setError('No se pudo registrar la compra: ' + e.message) }
    finally { setSaving(false) }
  }

  const field = (label, key, type='text', required=false) => (
    <label className="cp-field" key={key}>
      <span>{label}{required ? ' *' : ''}</span>
      <input
        type={type} required={required} value={proveedorForm[key]}
        onChange={e => setProveedorForm(v => ({...v, [key]:e.target.value}))}
        maxLength={key === 'razon_social' ? 200 : 120}
      />
    </label>
  )

  if (!session) return <div className="cp-panel">Inicia sesión para acceder al módulo de Compras.</div>

  return <div className="cp-root">
    <header className="cp-heading">
      <div>
        <h1>Compras y Proveedores</h1>
        <p>Maestro de proveedores, relación con repuestos y hoja de vida de precios reales.</p>
      </div>
      <button className="cp-button cp-secondary" type="button" disabled={loading} onClick={load}>Actualizar datos</button>
    </header>

    {error && <div className="cp-alert cp-alert-error" role="alert">{error}</div>}
    {notice && <div className="cp-alert cp-alert-ok" role="status">{notice}</div>}
    <div className="cp-alert cp-info">
      Las compras históricas NO ingresan stock ni cambian el precio del maestro de repuestos.
      Los valores corresponden al precio real informado por compra, sin promedios.
    </div>

    {loading ? <p>Cargando proveedores y compras…</p> : <div className="cp-layout">
      <aside className="cp-panel cp-sidebar">
        <div className="cp-header-line">
          <h2>Proveedores ({proveedores.length})</h2>
          {isAdmin && <button className="cp-button cp-primary cp-small" type="button"
            onClick={() => {setProveedorForm(emptyProveedor);setEditingId('');setShowProveedorForm(!showProveedorForm);setError('')}}>+ Nuevo</button>}
        </div>
        <input aria-label="Buscar proveedor" className="cp-input" type="search" placeholder="Buscar por nombre, RUT o contacto"
          value={search} onChange={e=>setSearch(e.target.value)} />
        {isAdmin && showProveedorForm && <form className="cp-new-vendor" onSubmit={saveProveedor}>
          <h3>{editingId ? 'Editar proveedor' : 'Registrar proveedor'}</h3>
          {field('RUT o identificador', 'rut_identificador', 'text', true)}
          {field('Razón social', 'razon_social', 'text', true)}
          {field('Persona de contacto', 'contacto')}
          {field('Teléfono', 'telefono', 'tel')}
          {field('Correo', 'email', 'email')}
          <label className="cp-field"><span>Estado</span><select value={proveedorForm.estado}
            onChange={e=>setProveedorForm(v=>({...v, estado:e.target.value}))}>
            <option>Activo</option><option>Inactivo</option>
          </select></label>
          <div className="cp-actions">
            <button className="cp-button cp-primary" disabled={saving} type="submit">{saving ? 'Guardando…' : 'Guardar proveedor'}</button>
            <button className="cp-button cp-secondary" type="button" onClick={()=>{setShowProveedorForm(false);setEditingId('')}}>Cancelar</button>
          </div>
        </form>}
        <div className="cp-vendor-list">
          {filteredProveedores.length === 0 && <p className="cp-muted">Sin proveedores para mostrar.</p>}
          {filteredProveedores.map(p=><button type="button" key={p.id}
            className={`cp-vendor ${p.id===selectedId?'cp-vendor-active':''}`}
            onClick={()=>{setSelectedId(p.id);setSection('historial');setFilterItem('');setError('');setNotice('')}}>
            <strong>{p.razon_social}</strong>
            <small>{p.rut_identificador} · {p.estado}</small>
          </button>)}
        </div>
      </aside>

      <main className="cp-main">
        {!selected ? <div className="cp-panel"><h2>Selecciona un proveedor</h2><p>Registra un proveedor para comenzar a asociar repuestos y compras.</p></div> :
        <>
          <section className="cp-panel">
            <div className="cp-header-line">
              <div>
                <h2>{selected.razon_social}</h2>
                <p className="cp-muted">{selected.rut_identificador} · {selected.estado}</p>
              </div>
              {isAdmin && <button className="cp-button cp-secondary cp-small" type="button" onClick={beginEdit}>Editar proveedor</button>}
            </div>
            <div className="cp-contact">
              <span>Contacto: <strong>{selected.contacto || '—'}</strong></span>
              <span>Teléfono: <strong>{selected.telefono || '—'}</strong></span>
              <span>Correo: <strong>{selected.email || '—'}</strong></span>
            </div>
            <div className="cp-stats">
              <div><strong>{linked.length}</strong><span>Repuestos vinculados</span></div>
              <div><strong>{compras.filter(c=>c.proveedor_id===selectedId).length}</strong><span>Compras registradas</span></div>
              <div><strong>{money(totalCLP)}</strong><span>Total CLP del filtro actual</span></div>
            </div>
          </section>

          <div className="cp-tabs" role="group" aria-label="Secciones de proveedor">
            <button type="button" className={section==='historial'?'on':''} onClick={()=>setSection('historial')}>Hoja de vida · Compras</button>
            <button type="button" className={section==='repuestos'?'on':''} onClick={()=>setSection('repuestos')}>Repuestos asociados</button>
            {isAdmin && <button type="button" className={section==='agregar'?'on':''} onClick={()=>setSection('agregar')}>+ Registrar compra</button>}
          </div>

          {section==='historial' && <section className="cp-panel">
            <div className="cp-header-line">
              <div><h2>Historial de compras</h2><p className="cp-muted">Cada fila conserva el precio original de compra.</p></div>
              <label className="cp-inline-filter">Repuesto
                <select value={filterItem} onChange={e=>setFilterItem(e.target.value)}>
                  <option value="">Todos</option>
                  {linked.map(v=><option key={v.repuesto_id} value={v.repuesto_id}>{repuestoMap.get(v.repuesto_id)?.codigo} — {repuestoMap.get(v.repuesto_id)?.nombre}</option>)}
                </select>
              </label>
            </div>
            {historial.length===0 ? <p className="cp-muted">Aún no hay compras registradas para este proveedor.</p> :
            <div className="cp-table-wrap"><table className="cp-table">
              <thead><tr><th>Fecha</th><th>Repuesto</th><th>Cantidad</th><th>Precio unitario real</th><th>Total</th><th>Documento</th></tr></thead>
              <tbody>{historial.map(c=><tr key={c.id}>
                <td>{formatDate(c.fecha_compra)}</td>
                <td><strong>{repuestoMap.get(c.repuesto_id)?.codigo || '—'}</strong><small>{repuestoMap.get(c.repuesto_id)?.nombre || 'Repuesto'}</small></td>
                <td>{Number(c.cantidad).toLocaleString('es-CL')}</td>
                <td>{money(c.precio_unitario,c.moneda)}</td>
                <td>{money(Number(c.cantidad)*Number(c.precio_unitario),c.moneda)}</td>
                <td>{c.documento_tipo || '—'}{c.numero_documento && <small>N.º {c.numero_documento}</small>}</td>
              </tr>)}</tbody>
            </table></div>}
            <p className="cp-muted">Los totales en distintas monedas se mantienen separados. No se realiza conversión ni promedio.</p>
          </section>}

          {section==='repuestos' && <section className="cp-panel">
            <h2>Catálogo suministrado por este proveedor</h2>
            {linked.length===0 ? <p className="cp-muted">No hay repuestos vinculados todavía.</p> :
            <div className="cp-table-wrap"><table className="cp-table">
              <thead><tr><th>Código</th><th>Repuesto</th><th>Código proveedor</th><th>Última compra real</th><th>Precio último registro</th></tr></thead>
              <tbody>{linked.map(v=>{
                const ult = ultimasCompras.get(v.repuesto_id)
                const rep = repuestoMap.get(v.repuesto_id)
                return <tr key={v.id}>
                  <td>{rep?.codigo || '—'}</td><td>{rep?.nombre || '—'}</td>
                  <td>{v.codigo_proveedor || '—'}</td>
                  <td>{ult ? formatDate(ult.fecha_compra) : 'Sin compra registrada'}</td>
                  <td>{ult ? money(ult.precio_unitario, ult.moneda) : '—'}</td>
                </tr>
              } )}</tbody>
            </table></div>}
            {isAdmin && <form onSubmit={saveVinculo} className="cp-form-inline">
              <h3>Asociar otro repuesto del inventario</h3>
              <label className="cp-field"><span>Repuesto existente *</span>
                <select value={vinculoForm.repuesto_id} required onChange={e=>setVinculoForm(f=>({...f,repuesto_id:e.target.value}))}>
                  <option value="">Seleccionar repuesto</option>
                  {repuestos.filter(r=>!linkedIds.has(r.id)).map(r=><option value={r.id} key={r.id}>{r.codigo} — {r.nombre}</option>)}
                </select></label>
              <label className="cp-field"><span>Código de artículo del proveedor (opcional)</span>
                <input value={vinculoForm.codigo_proveedor} onChange={e=>setVinculoForm(f=>({...f,codigo_proveedor:e.target.value}))} /></label>
              <button type="submit" className="cp-button cp-primary" disabled={saving || !vinculoForm.repuesto_id}>Asociar repuesto</button>
              <p className="cp-muted">Asociar un repuesto no registra una compra ni cambia existencias.</p>
            </form>}
          </section>}

          {section==='agregar' && isAdmin && <section className="cp-panel">
            <h2>Registrar compra histórica</h2>
            <p className="cp-muted">Selecciona el repuesto existente y registra el precio unitario realmente pagado. El repuesto quedará vinculado a este proveedor.</p>
            <form className="cp-purchase-form" onSubmit={saveCompra}>
              <label className="cp-field cp-wide"><span>Repuesto del inventario *</span>
                <select value={compraForm.repuesto_id} required onChange={e=>setCompraForm(f=>({...f,repuesto_id:e.target.value}))}>
                  <option value="">Seleccionar repuesto</option>
                  {repuestos.map(r=><option value={r.id} key={r.id}>{r.codigo} — {r.nombre}</option>)}
                </select></label>
              <label className="cp-field"><span>Fecha de compra *</span>
                <input type="date" required value={compraForm.fecha_compra} onChange={e=>setCompraForm(f=>({...f,fecha_compra:e.target.value}))} /></label>
              <label className="cp-field"><span>Cantidad adquirida *</span>
                <input type="number" min="0.001" step="0.001" required value={compraForm.cantidad} onChange={e=>setCompraForm(f=>({...f,cantidad:e.target.value}))} /></label>
              <label className="cp-field"><span>Precio unitario real *</span>
                <input type="number" min="0" step="0.01" required value={compraForm.precio_unitario} onChange={e=>setCompraForm(f=>({...f,precio_unitario:e.target.value}))} /></label>
              <label className="cp-field"><span>Moneda *</span>
                <select value={compraForm.moneda} onChange={e=>setCompraForm(f=>({...f,moneda:e.target.value}))}>
                  <option value="CLP">CLP</option><option value="USD">USD</option><option value="EUR">EUR</option>
                </select></label>
              <label className="cp-field"><span>Tipo de documento</span>
                <select value={compraForm.documento_tipo} onChange={e=>setCompraForm(f=>({...f,documento_tipo:e.target.value}))}>
                  {['Factura','Boleta','Orden de compra','Sin documento','Otro'].map(v=><option key={v}>{v}</option>)}
                </select></label>
              <label className="cp-field"><span>Número de documento</span>
                <input maxLength={100} value={compraForm.numero_documento} onChange={e=>setCompraForm(f=>({...f,numero_documento:e.target.value}))} /></label>
              <label className="cp-field cp-wide"><span>Observaciones (opcional)</span>
                <textarea maxLength={1500} rows={3} value={compraForm.observaciones} onChange={e=>setCompraForm(f=>({...f,observaciones:e.target.value}))}/></label>
              {compraForm.precio_unitario !== '' && Number.isFinite(num(compraForm.cantidad)) && Number.isFinite(num(compraForm.precio_unitario)) &&
                <div className="cp-preview cp-wide">Total de la línea: <strong>{money(num(compraForm.cantidad)*num(compraForm.precio_unitario),compraForm.moneda)}</strong></div>}
              <div className="cp-wide cp-actions">
                <button type="submit" className="cp-button cp-primary" disabled={saving}>{saving?'Guardando…':'Guardar compra histórica'}</button>
                <button className="cp-button cp-secondary" type="button" onClick={()=>setSection('historial')}>Cancelar</button>
              </div>
            </form>
          </section>}
        </>}
      </main>
    </div>}
  </div>
}
