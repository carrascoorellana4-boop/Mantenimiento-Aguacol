import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { canApproveCompras, canManageComprasOperativo, getUserDisplayInfo } from '../lib/authRoles'
import {
  CATEGORIAS_PROVEEDOR,
  MONEDAS,
  formatMoney,
  formatDateCL,
  sumByCurrency,
  todayISO,
  readAttachmentFile,
  downloadBase64File,
  badgeToneForStatus,
} from '../lib/comprasUtils'
import './ComprasProveedoresView.css'

const DOC_TYPES_COMPRA = ['Factura', 'Boleta', 'Orden de compra', 'Sin documento', 'Otro']

const EMPTY_PROVEEDOR = {
  codigo_interno: '',
  rut_identificador: '',
  razon_social: '',
  nombre_comercial: '',
  giro: '',
  direccion: '',
  ciudad: '',
  sitio_web: '',
  contacto: '',
  telefono: '',
  email: '',
  categorias: [],
  condiciones_pago: '',
  plazo_entrega_habitual: '',
  estado: 'Activo',
  observaciones: '',
  documentos_adjuntos: [],
}

const EMPTY_VINCULO = {
  repuesto_id: '',
  codigo_proveedor: '',
  marca: '',
  modelo: '',
  lead_time_dias: '',
  es_preferente: false,
  observaciones: '',
}

const EMPTY_COMPRA = {
  repuesto_id: '',
  fecha_compra: todayISO(),
  cantidad: '',
  precio_unitario: '',
  moneda: 'CLP',
  documento_tipo: 'Factura',
  numero_documento: '',
  observaciones: '',
}

export default function ComprasProveedoresView({ session, isAdmin: isAdminProp, onNavigate }) {
  const user = session?.user
  const isAdmin = isAdminProp ?? canApproveCompras(user)
  const canOperate = isAdmin || canManageComprasOperativo(user)
  const userDisplay = getUserDisplayInfo(user)

  const [proveedores, setProveedores] = useState([])
  const [repuestos, setRepuestos] = useState([])
  const [vinculos, setVinculos] = useState([])
  const [compras, setCompras] = useState([])
  const [facturas, setFacturas] = useState([])
  const [facturaItems, setFacturaItems] = useState([])
  const [cotizaciones, setCotizaciones] = useState([])
  const [ordenesCompra, setOrdenesCompra] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [activeTab, setActiveTab] = useState('repuestos') // repuestos | precios | facturas | cotizaciones | oc | comercial | comparar

  const [showProvForm, setShowProvForm] = useState(false)
  const [editingProvId, setEditingProvId] = useState(null)
  const [provForm, setProvForm] = useState(EMPTY_PROVEEDOR)
  const [savingProv, setSavingProv] = useState(false)

  const [vinculoForm, setVinculoForm] = useState(EMPTY_VINCULO)
  const [savingVinculo, setSavingVinculo] = useState(false)

  const [compraForm, setCompraForm] = useState(EMPTY_COMPRA)
  const [savingCompra, setSavingCompra] = useState(false)

  const [filterRepuestoId, setFilterRepuestoId] = useState('')
  const [compareRepuestoId, setCompareRepuestoId] = useState('')

  const cargarTodo = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [pRes, rRes, vRes, cRes, fRes, fiRes, cotRes, ocRes] = await Promise.all([
        supabase.from('proveedor').select('*').order('razon_social', { ascending: true }),
        supabase.from('repuesto').select('id, codigo, nombre, categoria, unidad_medida, fabricante, modelo, estado').order('codigo', { ascending: true }),
        supabase.from('repuesto_proveedor').select('*').order('created_at', { ascending: false }),
        supabase.from('compra_repuesto').select('*').order('fecha_compra', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('factura_mantenimiento').select('id, numero_documento, tipo_documento, fecha_emision, proveedor_id, moneda, valor_neto, valor_total, estado_clasificacion').order('fecha_emision', { ascending: false }),
        supabase.from('factura_mantenimiento_item').select('id, factura_id, repuesto_id, codigo_repuesto, descripcion_original, descripcion_normalizada, cantidad, unidad_medida, precio_unitario, subtotal'),
        supabase.from('cotizacion_compra').select('id, solicitud_compra_id, proveedor_id, numero_cotizacion, fecha_cotizacion, vigencia_hasta, moneda, valor_total, plazo_entrega_texto, condiciones_pago, es_seleccionada').order('fecha_cotizacion', { ascending: false }),
        supabase.from('orden_compra').select('id, codigo, fecha_emision, proveedor_id, moneda, valor_total, estado, fecha_entrega_requerida').order('fecha_emision', { ascending: false }),
      ])
      if (pRes.error) throw pRes.error
      if (rRes.error) throw rRes.error
      const pList = pRes.data || []
      setProveedores(pList)
      setRepuestos(rRes.data || [])
      setVinculos(vRes.data || [])
      setCompras(cRes.data || [])
      setFacturas(fRes.data || [])
      setFacturaItems(fiRes.data || [])
      setCotizaciones(cotRes.data || [])
      setOrdenesCompra(ocRes.data || [])
      setSelectedId((prev) => (prev && pList.some((x) => x.id === prev) ? prev : pList[0]?.id || null))
    } catch (err) {
      setError(err.message || 'No se pudo cargar el maestro de proveedores.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    cargarTodo()
  }, [cargarTodo])

  const repuestosById = useMemo(() => Object.fromEntries(repuestos.map((r) => [r.id, r])), [repuestos])
  const proveedoresById = useMemo(() => Object.fromEntries(proveedores.map((p) => [p.id, p])), [proveedores])
  const facturasById = useMemo(() => Object.fromEntries(facturas.map((f) => [f.id, f])), [facturas])

  const filteredProveedores = useMemo(() => {
    const q = search.trim().toLowerCase()
    return proveedores.filter((p) => {
      if (catFilter && !(p.categorias || []).includes(catFilter)) return false
      if (!q) return true
      return [p.codigo_interno, p.razon_social, p.nombre_comercial, p.rut_identificador, p.contacto, p.ciudad, ...(p.categorias || [])]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    })
  }, [proveedores, search, catFilter])

  const selectedProv = useMemo(() => proveedores.find((p) => p.id === selectedId) || null, [proveedores, selectedId])

  const provVinculos = useMemo(
    () => (selectedProv ? vinculos.filter((v) => v.proveedor_id === selectedProv.id) : []),
    [vinculos, selectedProv]
  )

  const provCompras = useMemo(() => {
    if (!selectedProv) return []
    return compras
      .filter((c) => c.proveedor_id === selectedProv.id)
      .filter((c) => (!filterRepuestoId ? true : c.repuesto_id === filterRepuestoId))
  }, [compras, selectedProv, filterRepuestoId])

  const provFacturas = useMemo(
    () => (selectedProv ? facturas.filter((f) => f.proveedor_id === selectedProv.id) : []),
    [facturas, selectedProv]
  )

  const provCotizaciones = useMemo(
    () => (selectedProv ? cotizaciones.filter((c) => c.proveedor_id === selectedProv.id) : []),
    [cotizaciones, selectedProv]
  )

  const provOcs = useMemo(
    () => (selectedProv ? ordenesCompra.filter((o) => o.proveedor_id === selectedProv.id) : []),
    [ordenesCompra, selectedProv]
  )

  // Historial unificado de precios reales por repuesto (compra_repuesto + ítems de facturas vinculadas)
  const latestByRepuestoForProv = useMemo(() => {
    if (!selectedProv) return {}
    const map = {}
    const considerar = (repId, fecha, precio, moneda) => {
      if (!repId || precio === null || precio === undefined) return
      const cur = map[repId]
      if (!cur || String(fecha || '') > String(cur.fecha || '')) {
        map[repId] = { fecha, precio: Number(precio), moneda: moneda || 'CLP' }
      }
    }
    for (const c of compras.filter((x) => x.proveedor_id === selectedProv.id)) {
      considerar(c.repuesto_id, c.fecha_compra, c.precio_unitario, c.moneda)
    }
    for (const it of facturaItems) {
      const f = facturasById[it.factura_id]
      if (f && f.proveedor_id === selectedProv.id && it.repuesto_id) {
        considerar(it.repuesto_id, f.fecha_emision, it.precio_unitario, f.moneda)
      }
    }
    return map
  }, [compras, facturaItems, facturasById, selectedProv])

  // Comparador multi-proveedor de un mismo repuesto (precios reales registrados)
  const compareRows = useMemo(() => {
    if (!compareRepuestoId) return []
    const rows = []
    for (const c of compras) {
      if (c.repuesto_id === compareRepuestoId) {
        rows.push({
          key: `c-${c.id}`,
          fecha: c.fecha_compra,
          proveedor: proveedoresById[c.proveedor_id]?.razon_social || '—',
          cantidad: c.cantidad,
          precio_unitario: Number(c.precio_unitario),
          total: Number(c.cantidad) * Number(c.precio_unitario),
          moneda: c.moneda || 'CLP',
          documento: `${c.documento_tipo}${c.numero_documento ? ' ' + c.numero_documento : ''}`,
          origen: 'Compra histórica',
        })
      }
    }
    for (const it of facturaItems) {
      if (it.repuesto_id === compareRepuestoId) {
        const f = facturasById[it.factura_id]
        if (!f) continue
        rows.push({
          key: `f-${it.id}`,
          fecha: f.fecha_emision,
          proveedor: proveedoresById[f.proveedor_id]?.razon_social || '—',
          cantidad: it.cantidad,
          precio_unitario: Number(it.precio_unitario),
          total: Number(it.subtotal),
          moneda: f.moneda || 'CLP',
          documento: `${f.tipo_documento} ${f.numero_documento}`,
          origen: 'Factura mantención',
        })
      }
    }
    return rows.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')))
  }, [compareRepuestoId, compras, facturaItems, facturasById, proveedoresById])

  const totalesFacturasMoneda = useMemo(
    () => sumByCurrency(provFacturas, (f) => f.valor_total, (f) => f.moneda),
    [provFacturas]
  )

  const toggleCategoria = (cat) => {
    setProvForm((prev) => {
      const exists = prev.categorias.includes(cat)
      return {
        ...prev,
        categorias: exists ? prev.categorias.filter((c) => c !== cat) : [...prev.categorias, cat],
      }
    })
  }

  const handleAttachProvDoc = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const att = await readAttachmentFile(file, 5)
      if (att) {
        setProvForm((prev) => ({
          ...prev,
          documentos_adjuntos: [...(prev.documentos_adjuntos || []), att],
        }))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      e.target.value = ''
    }
  }

  const openNewProv = () => {
    setEditingProvId(null)
    setProvForm(EMPTY_PROVEEDOR)
    setShowProvForm(true)
    setError('')
    setAviso('')
  }

  const openEditProv = (p) => {
    setEditingProvId(p.id)
    setProvForm({
      codigo_interno: p.codigo_interno || '',
      rut_identificador: p.rut_identificador || '',
      razon_social: p.razon_social || '',
      nombre_comercial: p.nombre_comercial || '',
      giro: p.giro || '',
      direccion: p.direccion || '',
      ciudad: p.ciudad || '',
      sitio_web: p.sitio_web || '',
      contacto: p.contacto || '',
      telefono: p.telefono || '',
      email: p.email || '',
      categorias: Array.isArray(p.categorias) ? p.categorias : [],
      condiciones_pago: p.condiciones_pago || '',
      plazo_entrega_habitual: p.plazo_entrega_habitual || '',
      estado: p.estado || 'Activo',
      observaciones: p.observaciones || '',
      documentos_adjuntos: Array.isArray(p.documentos_adjuntos) ? p.documentos_adjuntos : [],
    })
    setShowProvForm(true)
    setError('')
    setAviso('')
  }

  const handleSaveProv = async (e) => {
    e.preventDefault()
    if (!canOperate) return
    setError('')
    setAviso('')
    const rut = provForm.rut_identificador.trim().toUpperCase()
    const razon = provForm.razon_social.trim()
    if (!rut || !razon) {
      setError('El RUT / identificador tributario y la Razón social son obligatorios.')
      return
    }
    // Validación de duplicados por RUT y razón social
    const dupRut = proveedores.find(
      (p) => p.id !== editingProvId && String(p.rut_identificador || '').trim().toUpperCase() === rut
    )
    if (dupRut) {
      setError(`Ya existe un proveedor registrado con el RUT ${rut} (${dupRut.razon_social}).`)
      return
    }
    const dupRazon = proveedores.find(
      (p) => p.id !== editingProvId && String(p.razon_social || '').trim().toLowerCase() === razon.toLowerCase()
    )
    if (dupRazon) {
      setError(`Ya existe un proveedor con la razón social "${dupRazon.razon_social}". Verifica antes de duplicar.`)
      return
    }

    setSavingProv(true)
    try {
      const payload = {
        codigo_interno: provForm.codigo_interno.trim() || null,
        rut_identificador: rut,
        razon_social: razon,
        nombre_comercial: provForm.nombre_comercial.trim() || null,
        giro: provForm.giro.trim() || null,
        direccion: provForm.direccion.trim() || null,
        ciudad: provForm.ciudad.trim() || null,
        sitio_web: provForm.sitio_web.trim() || null,
        contacto: provForm.contacto.trim() || null,
        telefono: provForm.telefono.trim() || null,
        email: provForm.email.trim() || null,
        categorias: provForm.categorias,
        condiciones_pago: provForm.condiciones_pago.trim() || null,
        plazo_entrega_habitual: provForm.plazo_entrega_habitual.trim() || null,
        estado: provForm.estado,
        observaciones: provForm.observaciones.trim() || null,
        documentos_adjuntos: provForm.documentos_adjuntos || [],
      }

      if (editingProvId) {
        const { error: uErr } = await supabase.from('proveedor').update(payload).eq('id', editingProvId)
        if (uErr) throw uErr
        setAviso(`Proveedor "${razon}" actualizado correctamente.`)
      } else {
        const { data: ins, error: iErr } = await supabase.from('proveedor').insert(payload).select('id').single()
        if (iErr) throw iErr
        setAviso(`Proveedor "${razon}" registrado correctamente.`)
        if (ins?.id) setSelectedId(ins.id)
      }
      setShowProvForm(false)
      setEditingProvId(null)
      await cargarTodo()
    } catch (err) {
      setError(err.message || 'No se pudo guardar el proveedor.')
    } finally {
      setSavingProv(false)
    }
  }

  const handleSaveVinculo = async (e) => {
    e.preventDefault()
    if (!canOperate || !selectedProv) return
    setError('')
    setAviso('')
    if (!vinculoForm.repuesto_id) {
      setError('Selecciona un repuesto existente del maestro.')
      return
    }
    setSavingVinculo(true)
    try {
      const payload = {
        proveedor_id: selectedProv.id,
        repuesto_id: vinculoForm.repuesto_id,
        codigo_proveedor: vinculoForm.codigo_proveedor.trim() || null,
        marca: vinculoForm.marca.trim() || null,
        modelo: vinculoForm.modelo.trim() || null,
        lead_time_dias: vinculoForm.lead_time_dias ? Number(vinculoForm.lead_time_dias) : null,
        es_preferente: Boolean(vinculoForm.es_preferente),
        observaciones: vinculoForm.observaciones.trim() || null,
        updated_at: new Date().toISOString(),
      }
      const existing = provVinculos.find((v) => v.repuesto_id === vinculoForm.repuesto_id)
      if (existing) {
        const { error: uErr } = await supabase.from('repuesto_proveedor').update(payload).eq('id', existing.id)
        if (uErr) throw uErr
        setAviso('Relación proveedor–repuesto actualizada correctamente.')
      } else {
        const { error: iErr } = await supabase.from('repuesto_proveedor').insert(payload)
        if (iErr) throw iErr
        setAviso('Repuesto asociado al proveedor correctamente (sin crear código duplicado).')
      }
      setVinculoForm(EMPTY_VINCULO)
      await cargarTodo()
    } catch (err) {
      setError(err.message || 'No se pudo asociar el repuesto.')
    } finally {
      setSavingVinculo(false)
    }
  }

  const handleSaveCompraHistorica = async (e) => {
    e.preventDefault()
    if (!isAdmin || !selectedProv) return
    setError('')
    setAviso('')
    if (!compraForm.repuesto_id || !compraForm.fecha_compra || !compraForm.cantidad || compraForm.precio_unitario === '') {
      setError('Completa repuesto, fecha de compra, cantidad y precio unitario real.')
      return
    }
    setSavingCompra(true)
    try {
      const { error: iErr } = await supabase.from('compra_repuesto').insert({
        proveedor_id: selectedProv.id,
        repuesto_id: compraForm.repuesto_id,
        fecha_compra: compraForm.fecha_compra,
        cantidad: Number(compraForm.cantidad),
        precio_unitario: Number(compraForm.precio_unitario),
        moneda: compraForm.moneda,
        documento_tipo: compraForm.documento_tipo,
        numero_documento: compraForm.numero_documento.trim() || null,
        observaciones: compraForm.observaciones.trim() || null,
        registrado_por_nombre: userDisplay.name || user?.email || 'Administrador',
      })
      if (iErr) throw iErr
      setAviso('Compra histórica registrada con precio real (sin alterar stock ni costo promedio).')
      setCompraForm({ ...EMPTY_COMPRA, fecha_compra: todayISO() })
      await cargarTodo()
    } catch (err) {
      setError(err.message || 'No se pudo registrar la compra histórica.')
    } finally {
      setSavingCompra(false)
    }
  }

  return (
    <div className="cp-root">
      <div className="cp-heading">
        <div>
          <h1>Maestro de proveedores y hoja de vida comercial</h1>
          <p>
            Gestión de proveedores, categorías de suministro, relación N:M con repuestos e historial cronológico de precios reales (sin costo promedio).
          </p>
        </div>
        <div className="cp-actions">
          {onNavigate && (
            <>
              <button type="button" className="cp-button cp-secondary" onClick={() => onNavigate('facturas-mantenimiento')}>
                Facturas
              </button>
              <button type="button" className="cp-button cp-secondary" onClick={() => onNavigate('compras')}>
                Ciclo de Compras
              </button>
            </>
          )}
          {canOperate && (
            <button type="button" className="cp-button cp-primary" onClick={openNewProv}>
              + Nuevo proveedor
            </button>
          )}
        </div>
      </div>

      {aviso && <div className="cp-alert cp-alert-ok">{aviso}</div>}
      {error && <div className="cp-alert cp-alert-error">{error}</div>}

      {/* Formulario Crear / Editar Proveedor */}
      {showProvForm && canOperate && (
        <form className="cp-panel cp-new-vendor" onSubmit={handleSaveProv}>
          <div className="cp-header-line">
            <h2>{editingProvId ? 'Editar ficha comercial de proveedor' : 'Registrar nuevo proveedor'}</h2>
            <button type="button" className="cp-button cp-secondary cp-small" onClick={() => setShowProvForm(false)}>
              Cerrar
            </button>
          </div>

          <div className="cp-grid-3">
            <label className="cp-field">
              <span>Código interno (auto si se deja vacío)</span>
              <input
                value={provForm.codigo_interno}
                onChange={(e) => setProvForm({ ...provForm, codigo_interno: e.target.value })}
                placeholder="Ej: PROV-0001"
              />
            </label>
            <label className="cp-field">
              <span>RUT / Identificador tributario *</span>
              <input
                value={provForm.rut_identificador}
                onChange={(e) => setProvForm({ ...provForm, rut_identificador: e.target.value })}
                placeholder="Ej: 76.123.456-7"
                required
              />
            </label>
            <label className="cp-field">
              <span>Estado</span>
              <select value={provForm.estado} onChange={(e) => setProvForm({ ...provForm, estado: e.target.value })}>
                <option value="Activo">Activo</option>
                <option value="Inactivo">Inactivo (conserva historial)</option>
              </select>
            </label>
          </div>

          <div className="cp-grid-3">
            <label className="cp-field">
              <span>Razón social *</span>
              <input
                value={provForm.razon_social}
                onChange={(e) => setProvForm({ ...provForm, razon_social: e.target.value })}
                placeholder="Razón social legal"
                required
              />
            </label>
            <label className="cp-field">
              <span>Nombre comercial / fantasía</span>
              <input
                value={provForm.nombre_comercial}
                onChange={(e) => setProvForm({ ...provForm, nombre_comercial: e.target.value })}
                placeholder="Nombre habitual"
              />
            </label>
            <label className="cp-field">
              <span>Giro comercial</span>
              <input
                value={provForm.giro}
                onChange={(e) => setProvForm({ ...provForm, giro: e.target.value })}
                placeholder="Ej: Venta de repuestos industriales"
              />
            </label>
          </div>

          <div className="cp-grid-3">
            <label className="cp-field">
              <span>Contacto comercial</span>
              <input
                value={provForm.contacto}
                onChange={(e) => setProvForm({ ...provForm, contacto: e.target.value })}
                placeholder="Nombre ejecutivo de ventas"
              />
            </label>
            <label className="cp-field">
              <span>Teléfono</span>
              <input
                value={provForm.telefono}
                onChange={(e) => setProvForm({ ...provForm, telefono: e.target.value })}
                placeholder="+56 9 ..."
              />
            </label>
            <label className="cp-field">
              <span>Correo electrónico</span>
              <input
                type="email"
                value={provForm.email}
                onChange={(e) => setProvForm({ ...provForm, email: e.target.value })}
                placeholder="ventas@proveedor.cl"
              />
            </label>
          </div>

          <div className="cp-grid-3">
            <label className="cp-field">
              <span>Dirección</span>
              <input
                value={provForm.direccion}
                onChange={(e) => setProvForm({ ...provForm, direccion: e.target.value })}
                placeholder="Calle, número, comuna"
              />
            </label>
            <label className="cp-field">
              <span>Ciudad</span>
              <input
                value={provForm.ciudad}
                onChange={(e) => setProvForm({ ...provForm, ciudad: e.target.value })}
                placeholder="Ej: Santiago / Talca / Curicó"
              />
            </label>
            <label className="cp-field">
              <span>Página web</span>
              <input
                value={provForm.sitio_web}
                onChange={(e) => setProvForm({ ...provForm, sitio_web: e.target.value })}
                placeholder="https://..."
              />
            </label>
          </div>

          <div className="cp-grid-2">
            <label className="cp-field">
              <span>Condiciones de pago</span>
              <input
                value={provForm.condiciones_pago}
                onChange={(e) => setProvForm({ ...provForm, condiciones_pago: e.target.value })}
                placeholder="Ej: Crédito 30 días, Contado, Transferencia"
              />
            </label>
            <label className="cp-field">
              <span>Plazos habituales de entrega</span>
              <input
                value={provForm.plazo_entrega_habitual}
                onChange={(e) => setProvForm({ ...provForm, plazo_entrega_habitual: e.target.value })}
                placeholder="Ej: 24–48 horas / 5 días hábiles"
              />
            </label>
          </div>

          <div className="cp-field">
            <span>Categorías de suministro (selección múltiple)</span>
            <div className="cp-chip-group">
              {CATEGORIAS_PROVEEDOR.map((cat) => {
                const active = provForm.categorias.includes(cat)
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`cp-chip ${active ? 'is-on' : ''}`}
                    onClick={() => toggleCategoria(cat)}
                  >
                    {active ? '✓ ' : '+ '}
                    {cat}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="cp-grid-2">
            <label className="cp-field">
              <span>Observaciones comerciales</span>
              <textarea
                rows={2}
                value={provForm.observaciones}
                onChange={(e) => setProvForm({ ...provForm, observaciones: e.target.value })}
                placeholder="Notas sobre despacho, mínimo de compra, calidad de atención..."
              />
            </label>
            <label className="cp-field">
              <span>Documentación adjunta (catálogo, ficha tributaria, PDF ≤ 5 MB)</span>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xlsx" onChange={handleAttachProvDoc} />
              {(provForm.documentos_adjuntos || []).length > 0 && (
                <div className="cp-chip-group" style={{ marginTop: '0.35rem' }}>
                  {provForm.documentos_adjuntos.map((doc, idx) => (
                    <span key={`${doc.nombre}-${idx}`} className="cp-badge cp-badge-info">
                      {doc.nombre}
                      <button
                        type="button"
                        onClick={() =>
                          setProvForm((prev) => ({
                            ...prev,
                            documentos_adjuntos: prev.documentos_adjuntos.filter((_, i) => i !== idx),
                          }))
                        }
                        style={{ background: 'none', border: 0, color: 'inherit', cursor: 'pointer', fontWeight: 800 }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </label>
          </div>

          <div className="cp-actions">
            <button type="submit" className="cp-button cp-primary" disabled={savingProv}>
              {savingProv ? 'Guardando…' : editingProvId ? 'Guardar cambios' : 'Registrar proveedor'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="cp-panel">Cargando proveedores y registros comerciales…</div>
      ) : (
        <div className="cp-layout">
          {/* Barra lateral de proveedores */}
          <aside className="cp-panel cp-sidebar">
            <input
              className="cp-input"
              placeholder="Buscar RUT, razón social, ciudad..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="cp-input"
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              aria-label="Filtrar por categoría"
            >
              <option value="">Todas las categorías ({proveedores.length})</option>
              {CATEGORIAS_PROVEEDOR.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <div className="cp-vendor-list">
              {filteredProveedores.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`cp-vendor ${selectedId === p.id ? 'cp-vendor-active' : ''}`}
                  onClick={() => setSelectedId(p.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem', alignItems: 'center' }}>
                    <strong>{p.razon_social}</strong>
                    <span className={`cp-status-pill ${p.estado === 'Activo' ? 'is-active' : 'is-inactive'}`}>{p.estado}</span>
                  </div>
                  <small>{p.codigo_interno || 'PROV'} · RUT {p.rut_identificador}</small>
                  {(p.categorias || []).length > 0 && (
                    <small>{p.categorias.slice(0, 3).join(', ')}{p.categorias.length > 3 ? ` +${p.categorias.length - 3}` : ''}</small>
                  )}
                </button>
              ))}
              {filteredProveedores.length === 0 && (
                <p className="cp-muted">No hay proveedores que coincidan con el filtro.</p>
              )}
            </div>
          </aside>

          {/* Hoja de vida del proveedor */}
          <main className="cp-main">
            {!selectedProv ? (
              <div className="cp-panel">
                <h2>Maestro de proveedores</h2>
                <p className="cp-muted">
                  {proveedores.length === 0
                    ? 'Aún no hay proveedores registrados en el maestro. Crea el primero para comenzar a asociar repuestos, cotizaciones, órdenes de compra y facturas.'
                    : 'Selecciona un proveedor del listado izquierdo o registra uno nuevo.'}
                </p>
                {canOperate && (
                  <div className="cp-actions" style={{ marginTop: '0.9rem' }}>
                    <button type="button" className="cp-button cp-primary" onClick={openNewProv}>
                      + Agregar proveedor al maestro
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <section className="cp-panel">
                  <div className="cp-header-line">
                    <div>
                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
                        <span className="cp-badge cp-badge-info">{selectedProv.codigo_interno || 'PROV'}</span>
                        <span className={`cp-status-pill ${selectedProv.estado === 'Activo' ? 'is-active' : 'is-inactive'}`}>
                          {selectedProv.estado}
                        </span>
                      </div>
                      <h2>{selectedProv.razon_social}</h2>
                      {selectedProv.nombre_comercial && (
                        <p className="cp-muted">Nombre comercial: <strong>{selectedProv.nombre_comercial}</strong></p>
                      )}
                    </div>
                    {canOperate && (
                      <button type="button" className="cp-button cp-secondary cp-small" onClick={() => openEditProv(selectedProv)}>
                        Editar proveedor
                      </button>
                    )}
                  </div>

                  <div className="cp-contact">
                    <span>RUT: <strong>{selectedProv.rut_identificador}</strong></span>
                    <span>Contacto: <strong>{selectedProv.contacto || '—'}</strong></span>
                    <span>Teléfono: <strong>{selectedProv.telefono || '—'}</strong></span>
                    <span>Correo: <strong>{selectedProv.email || '—'}</strong></span>
                    <span>Ciudad: <strong>{selectedProv.ciudad || '—'}</strong></span>
                    <span>Pago: <strong>{selectedProv.condiciones_pago || '—'}</strong></span>
                    <span>Plazo habitual: <strong>{selectedProv.plazo_entrega_habitual || '—'}</strong></span>
                  </div>

                  {(selectedProv.categorias || []).length > 0 && (
                    <div className="cp-chip-group" style={{ marginTop: '0.75rem' }}>
                      {selectedProv.categorias.map((c) => (
                        <span key={c} className="cp-badge cp-badge-info">{c}</span>
                      ))}
                    </div>
                  )}

                  <div className="cp-stats">
                    <div>
                      <span>Repuestos suministrados</span>
                      <strong>{provVinculos.length}</strong>
                    </div>
                    <div>
                      <span>Facturas registradas</span>
                      <div className="cp-currency-stack">
                        <strong>{provFacturas.length} doc(s)</strong>
                        {totalesFacturasMoneda.map(([cur, tot]) => (
                          <span key={cur}>{formatMoney(tot, cur)}</span>
                        ))}
                      </div>
                    </div>
                    <div>
                      <span>Órdenes de compra / Cotizaciones</span>
                      <strong>{provOcs.length} OC · {provCotizaciones.length} Cot.</strong>
                    </div>
                  </div>
                </section>

                <section className="cp-panel">
                  <div className="cp-tabs" style={{ marginBottom: '1rem' }}>
                    <button type="button" className={activeTab === 'repuestos' ? 'on' : ''} onClick={() => setActiveTab('repuestos')}>
                      Repuestos ({provVinculos.length})
                    </button>
                    <button type="button" className={activeTab === 'precios' ? 'on' : ''} onClick={() => setActiveTab('precios')}>
                      Historial precios/compras ({provCompras.length})
                    </button>
                    <button type="button" className={activeTab === 'facturas' ? 'on' : ''} onClick={() => setActiveTab('facturas')}>
                      Facturas ({provFacturas.length})
                    </button>
                    <button type="button" className={activeTab === 'cotizaciones' ? 'on' : ''} onClick={() => setActiveTab('cotizaciones')}>
                      Cotizaciones ({provCotizaciones.length})
                    </button>
                    <button type="button" className={activeTab === 'oc' ? 'on' : ''} onClick={() => setActiveTab('oc')}>
                      Órdenes de compra ({provOcs.length})
                    </button>
                    <button type="button" className={activeTab === 'comercial' ? 'on' : ''} onClick={() => setActiveTab('comercial')}>
                      Condiciones y docs
                    </button>
                    <button type="button" className={activeTab === 'comparar' ? 'on' : ''} onClick={() => setActiveTab('comparar')}>
                      Comparar precios repuesto
                    </button>
                  </div>

                  {/* TAB 1: REPUESTOS SUMINISTRADOS */}
                  {activeTab === 'repuestos' && (
                    <>
                      {provVinculos.length > 0 ? (
                        <div className="cp-table-wrap">
                          <table className="cp-table cp-table-repuestos">
                            <thead>
                              <tr>
                                <th>Código interno</th>
                                <th>Descripción</th>
                                <th>Cód. proveedor / Marca</th>
                                <th>Plazo entrega</th>
                                <th>Última compra</th>
                                <th>Último precio real</th>
                              </tr>
                            </thead>
                            <tbody>
                              {provVinculos.map((v) => {
                                const rep = repuestosById[v.repuesto_id]
                                const last = latestByRepuestoForProv[v.repuesto_id]
                                return (
                                  <tr key={v.id}>
                                    <th>
                                      {rep?.codigo || '—'}
                                      {v.es_preferente && <small style={{ color: '#6ee7b7' }}>★ Preferente</small>}
                                    </th>
                                    <td className="cp-desc-col">
                                      <strong>{rep?.nombre || 'Repuesto'}</strong>
                                      {v.observaciones && <small>{v.observaciones}</small>}
                                    </td>
                                    <td>
                                      {v.codigo_proveedor || '—'}
                                      {(v.marca || v.modelo) && <small>{[v.marca, v.modelo].filter(Boolean).join(' · ')}</small>}
                                    </td>
                                    <td>{v.lead_time_dias != null ? `${v.lead_time_dias} días` : '—'}</td>
                                    <td>{last?.fecha ? formatDateCL(last.fecha) : 'Sin compras'}</td>
                                    <td>
                                      <strong>
                                        {last
                                          ? formatMoney(last.precio, last.moneda)
                                          : v.precio != null
                                            ? formatMoney(v.precio, v.moneda || 'CLP')
                                            : '—'}
                                      </strong>
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="cp-muted">Este proveedor aún no tiene repuestos asociados.</p>
                      )}

                      {canOperate && (
                        <form className="cp-form-inline" onSubmit={handleSaveVinculo}>
                          <h3>Asociar repuesto existente a este proveedor (relación N:M)</h3>
                          <p className="cp-muted">
                            Utiliza siempre el código interno único del inventario; no crees códigos nuevos cuando un mismo repuesto lo venden distintos proveedores.
                          </p>
                          <label className="cp-field">
                            <span>Repuesto del maestro *</span>
                            <select
                              value={vinculoForm.repuesto_id}
                              onChange={(e) => setVinculoForm({ ...vinculoForm, repuesto_id: e.target.value })}
                              required
                            >
                              <option value="">Seleccionar repuesto...</option>
                              {repuestos.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.codigo} — {r.nombre}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="cp-field">
                            <span>Código comercial del proveedor</span>
                            <input
                              value={vinculoForm.codigo_proveedor}
                              onChange={(e) => setVinculoForm({ ...vinculoForm, codigo_proveedor: e.target.value })}
                              placeholder="SKU o código en catálogo proveedor"
                            />
                          </label>
                          <label className="cp-field">
                            <span>Marca</span>
                            <input
                              value={vinculoForm.marca}
                              onChange={(e) => setVinculoForm({ ...vinculoForm, marca: e.target.value })}
                              placeholder="Ej: SKF, Festo, Schneider"
                            />
                          </label>
                          <label className="cp-field">
                            <span>Modelo</span>
                            <input
                              value={vinculoForm.modelo}
                              onChange={(e) => setVinculoForm({ ...vinculoForm, modelo: e.target.value })}
                              placeholder="Modelo / serie"
                            />
                          </label>
                          <label className="cp-field">
                            <span>Plazo de entrega (días)</span>
                            <input
                              type="number"
                              min="0"
                              value={vinculoForm.lead_time_dias}
                              onChange={(e) => setVinculoForm({ ...vinculoForm, lead_time_dias: e.target.value })}
                              placeholder="Ej: 3"
                            />
                          </label>
                          <label className="cp-field">
                            <span>Observaciones</span>
                            <input
                              value={vinculoForm.observaciones}
                              onChange={(e) => setVinculoForm({ ...vinculoForm, observaciones: e.target.value })}
                              placeholder="Notas de compatibilidad o venta"
                            />
                          </label>
                          <button type="submit" className="cp-button cp-primary" disabled={savingVinculo}>
                            {savingVinculo ? 'Guardando…' : 'Guardar asociación'}
                          </button>
                        </form>
                      )}
                    </>
                  )}

                  {/* TAB 2: HISTORIAL DE PRECIOS Y COMPRAS */}
                  {activeTab === 'precios' && (
                    <>
                      <div className="cp-header-line">
                        <label className="cp-inline-filter">
                          <span>Filtrar por repuesto</span>
                          <select value={filterRepuestoId} onChange={(e) => setFilterRepuestoId(e.target.value)}>
                            <option value="">Todos los repuestos</option>
                            {repuestos.map((r) => (
                              <option key={r.id} value={r.id}>{r.codigo} — {r.nombre}</option>
                            ))}
                          </select>
                        </label>
                      </div>

                      {provCompras.length > 0 ? (
                        <div className="cp-table-wrap">
                          <table className="cp-table cp-table-historial">
                            <thead>
                              <tr>
                                <th>Fecha</th>
                                <th>Código</th>
                                <th>Descripción</th>
                                <th>Cantidad</th>
                                <th>Precio unit. real</th>
                                <th>Total</th>
                                <th>Documento</th>
                              </tr>
                            </thead>
                            <tbody>
                              {provCompras.map((c) => {
                                const rep = repuestosById[c.repuesto_id]
                                const tot = Number(c.cantidad) * Number(c.precio_unitario)
                                return (
                                  <tr key={c.id}>
                                    <th>{formatDateCL(c.fecha_compra)}</th>
                                    <td>{rep?.codigo || '—'}</td>
                                    <td className="cp-desc-col">
                                      {rep?.nombre || '—'}
                                      {c.observaciones && <small>{c.observaciones}</small>}
                                    </td>
                                    <td>{c.cantidad} {rep?.unidad_medida || ''}</td>
                                    <td>{formatMoney(c.precio_unitario, c.moneda)}</td>
                                    <td><strong>{formatMoney(tot, c.moneda)}</strong></td>
                                    <td>{c.documento_tipo}{c.numero_documento ? ` ${c.numero_documento}` : ''}</td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="cp-muted">No hay compras históricas directas registradas en <code>compra_repuesto</code> para este proveedor. Revisa también la pestaña Facturas.</p>
                      )}

                      {isAdmin ? (
                        <form className="cp-form-inline" onSubmit={handleSaveCompraHistorica}>
                          <h3>Registrar compra histórica directa (solo Administrador · sin mover stock)</h3>
                          <label className="cp-field">
                            <span>Repuesto *</span>
                            <select
                              value={compraForm.repuesto_id}
                              onChange={(e) => setCompraForm({ ...compraForm, repuesto_id: e.target.value })}
                              required
                            >
                              <option value="">Seleccionar repuesto...</option>
                              {repuestos.map((r) => (
                                <option key={r.id} value={r.id}>{r.codigo} — {r.nombre}</option>
                              ))}
                            </select>
                          </label>
                          <label className="cp-field">
                            <span>Fecha real de compra *</span>
                            <input
                              type="date"
                              value={compraForm.fecha_compra}
                              onChange={(e) => setCompraForm({ ...compraForm, fecha_compra: e.target.value })}
                              required
                            />
                          </label>
                          <label className="cp-field">
                            <span>Cantidad *</span>
                            <input
                              type="number"
                              step="any"
                              min="0.001"
                              value={compraForm.cantidad}
                              onChange={(e) => setCompraForm({ ...compraForm, cantidad: e.target.value })}
                              required
                            />
                          </label>
                          <label className="cp-field">
                            <span>Precio unitario real *</span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={compraForm.precio_unitario}
                              onChange={(e) => setCompraForm({ ...compraForm, precio_unitario: e.target.value })}
                              required
                            />
                          </label>
                          <label className="cp-field">
                            <span>Moneda</span>
                            <select value={compraForm.moneda} onChange={(e) => setCompraForm({ ...compraForm, moneda: e.target.value })}>
                              {MONEDAS.map((m) => <option key={m} value={m}>{m}</option>)}
                            </select>
                          </label>
                          <label className="cp-field">
                            <span>Documento</span>
                            <select value={compraForm.documento_tipo} onChange={(e) => setCompraForm({ ...compraForm, documento_tipo: e.target.value })}>
                              {DOC_TYPES_COMPRA.map((d) => <option key={d} value={d}>{d}</option>)}
                            </select>
                          </label>
                          <label className="cp-field">
                            <span>N.° documento</span>
                            <input
                              value={compraForm.numero_documento}
                              onChange={(e) => setCompraForm({ ...compraForm, numero_documento: e.target.value })}
                              placeholder="Folio factura / OC"
                            />
                          </label>
                          <label className="cp-field">
                            <span>Observaciones</span>
                            <input
                              value={compraForm.observaciones}
                              onChange={(e) => setCompraForm({ ...compraForm, observaciones: e.target.value })}
                            />
                          </label>
                          <button type="submit" className="cp-button cp-primary" disabled={savingCompra}>
                            {savingCompra ? 'Registrando…' : 'Registrar precio histórico'}
                          </button>
                        </form>
                      ) : (
                        <div className="cp-alert cp-info" style={{ marginTop: '1rem' }}>
                          Los registros históricos aprobados de precios son inmutables. Para cargar documentos de compra históricos, utiliza la interfaz <strong>Facturas de mantenimiento</strong>.
                        </div>
                      )}
                    </>
                  )}

                  {/* TAB 3: FACTURAS */}
                  {activeTab === 'facturas' && (
                    provFacturas.length > 0 ? (
                      <div className="cp-table-wrap">
                        <table className="cp-table">
                          <thead>
                            <tr>
                              <th>Fecha</th>
                              <th>Tipo / Folio</th>
                              <th>Neto</th>
                              <th>Total</th>
                              <th>Estado clasificación</th>
                            </tr>
                          </thead>
                          <tbody>
                            {provFacturas.map((f) => (
                              <tr key={f.id}>
                                <th>{formatDateCL(f.fecha_emision)}</th>
                                <td>{f.tipo_documento} {f.numero_documento}</td>
                                <td>{formatMoney(f.valor_neto, f.moneda)}</td>
                                <td><strong>{formatMoney(f.valor_total, f.moneda)}</strong></td>
                                <td><span className={`cp-badge cp-badge-${badgeToneForStatus(f.estado_clasificacion)}`}>{f.estado_clasificacion}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="cp-muted">No hay facturas registradas para este proveedor.</p>
                    )
                  )}

                  {/* TAB 4: COTIZACIONES */}
                  {activeTab === 'cotizaciones' && (
                    provCotizaciones.length > 0 ? (
                      <div className="cp-table-wrap">
                        <table className="cp-table">
                          <thead>
                            <tr>
                              <th>Fecha</th>
                              <th>N.° Cotización</th>
                              <th>Vigencia</th>
                              <th>Plazo / Pago</th>
                              <th>Total</th>
                              <th>Estado</th>
                            </tr>
                          </thead>
                          <tbody>
                            {provCotizaciones.map((c) => (
                              <tr key={c.id}>
                                <th>{formatDateCL(c.fecha_cotizacion)}</th>
                                <td>{c.numero_cotizacion}</td>
                                <td>{formatDateCL(c.vigencia_hasta)}</td>
                                <td>{c.plazo_entrega_texto || '—'} · {c.condiciones_pago || '—'}</td>
                                <td><strong>{formatMoney(c.valor_total, c.moneda)}</strong></td>
                                <td>
                                  <span className={`cp-badge ${c.es_seleccionada ? 'cp-badge-ok' : 'cp-badge-info'}`}>
                                    {c.es_seleccionada ? 'Seleccionada' : 'Evaluación'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="cp-muted">No hay cotizaciones registradas para este proveedor.</p>
                    )
                  )}

                  {/* TAB 5: ÓRDENES DE COMPRA */}
                  {activeTab === 'oc' && (
                    provOcs.length > 0 ? (
                      <div className="cp-table-wrap">
                        <table className="cp-table">
                          <thead>
                            <tr>
                              <th>Código OC</th>
                              <th>Emisión</th>
                              <th>Entrega requerida</th>
                              <th>Total</th>
                              <th>Estado</th>
                            </tr>
                          </thead>
                          <tbody>
                            {provOcs.map((o) => (
                              <tr key={o.id}>
                                <th>{o.codigo}</th>
                                <td>{formatDateCL(o.fecha_emision)}</td>
                                <td>{formatDateCL(o.fecha_entrega_requerida)}</td>
                                <td><strong>{formatMoney(o.valor_total, o.moneda)}</strong></td>
                                <td><span className={`cp-badge cp-badge-${badgeToneForStatus(o.estado)}`}>{o.estado}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="cp-muted">No hay órdenes de compra registradas para este proveedor.</p>
                    )
                  )}

                  {/* TAB 6: CONDICIONES COMERCIALES Y DOCUMENTOS */}
                  {activeTab === 'comercial' && (
                    <div className="cp-grid-2">
                      <div className="cp-item-box">
                        <h3>Datos comerciales</h3>
                        <p className="cp-muted"><strong>Giro:</strong> {selectedProv.giro || '—'}</p>
                        <p className="cp-muted"><strong>Dirección:</strong> {selectedProv.direccion || '—'} {selectedProv.ciudad ? `(${selectedProv.ciudad})` : ''}</p>
                        <p className="cp-muted"><strong>Web:</strong> {selectedProv.sitio_web || '—'}</p>
                        <p className="cp-muted"><strong>Condiciones de pago:</strong> {selectedProv.condiciones_pago || '—'}</p>
                        <p className="cp-muted"><strong>Plazo habitual:</strong> {selectedProv.plazo_entrega_habitual || '—'}</p>
                        <p className="cp-muted"><strong>Observaciones:</strong> {selectedProv.observaciones || '—'}</p>
                      </div>
                      <div className="cp-item-box">
                        <h3>Documentación adjunta ({(selectedProv.documentos_adjuntos || []).length})</h3>
                        {(selectedProv.documentos_adjuntos || []).length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {selectedProv.documentos_adjuntos.map((doc, idx) => (
                              <div key={`${doc.nombre}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                                <span style={{ fontSize: '0.86rem' }}>{doc.nombre}</span>
                                <button
                                  type="button"
                                  className="cp-button cp-secondary cp-small"
                                  onClick={() => downloadBase64File(doc.nombre, doc.data)}
                                >
                                  Descargar
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="cp-muted">Sin documentos adjuntos. Puedes subir respaldos editando el proveedor.</p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 7: COMPARADOR MULTI-PROVEEDOR POR REPUESTO */}
                  {activeTab === 'comparar' && (
                    <>
                      <label className="cp-inline-filter" style={{ marginBottom: '0.9rem' }}>
                        <span>Selecciona un repuesto para comparar precios reales entre proveedores</span>
                        <select value={compareRepuestoId} onChange={(e) => setCompareRepuestoId(e.target.value)}>
                          <option value="">Seleccionar repuesto...</option>
                          {repuestos.map((r) => (
                            <option key={r.id} value={r.id}>{r.codigo} — {r.nombre}</option>
                          ))}
                        </select>
                      </label>
                      {compareRepuestoId ? (
                        compareRows.length > 0 ? (
                          <div className="cp-table-wrap">
                            <table className="cp-table cp-table-comparar">
                              <thead>
                                <tr>
                                  <th>Fecha</th>
                                  <th>Proveedor</th>
                                  <th>Cantidad</th>
                                  <th>Precio unit. real</th>
                                  <th>Total</th>
                                  <th>Documento / Origen</th>
                                </tr>
                              </thead>
                              <tbody>
                                {compareRows.map((r) => (
                                  <tr key={r.key}>
                                    <th>{formatDateCL(r.fecha)}</th>
                                    <td>{r.proveedor}</td>
                                    <td>{r.cantidad}</td>
                                    <td><strong>{formatMoney(r.precio_unitario, r.moneda)}</strong></td>
                                    <td>{formatMoney(r.total, r.moneda)}</td>
                                    <td>{r.documento} <small>{r.origen}</small></td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="cp-muted">Aún no existen compras o facturas registradas para este repuesto.</p>
                        )
                      ) : (
                        <p className="cp-muted">Elige un repuesto del selector para ver su historial comparativo de precios reales.</p>
                      )}
                    </>
                  )}
                </section>
              </>
            )}
          </main>
        </div>
      )}
    </div>
  )
}
