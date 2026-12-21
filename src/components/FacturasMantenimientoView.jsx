import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { canApproveCompras, canManageComprasOperativo, getUserDisplayInfo } from '../lib/authRoles'
import { reconocerFacturaChilenaDesdeFoto } from '../lib/facturaChileOcr'
import {
  MONEDAS,
  UNIDADES_MEDIDA,
  TIPOS_DOC_FACTURA,
  ESTADOS_FACTURA,
  formatMoney,
  formatDateCL,
  sumByCurrency,
  todayISO,
  readAttachmentFile,
  downloadBase64File,
  badgeToneForStatus,
} from '../lib/comprasUtils'
import './ComprasProveedoresView.css'

const createEmptyItem = () => ({
  repuesto_id: '',
  codigo_repuesto: '',
  descripcion_original: '',
  descripcion_normalizada: '',
  cantidad: 1,
  unidad_medida: 'UND',
  precio_unitario: 0,
  descuento: 0,
  centro_costo_id: '',
  equipo_id: '',
  orden_trabajo_id: '',
  observaciones: '',
})

const createEmptyFactura = () => ({
  numero_documento: '',
  tipo_documento: 'Factura',
  fecha_emision: todayISO(),
  fecha_vencimiento: '',
  proveedor_id: '',
  rut_proveedor: '',
  orden_compra_id: '',
  moneda: 'CLP',
  valor_neto: 0,
  iva: 0,
  valor_total: 0,
  estado_clasificacion: 'Pendiente de clasificación',
  archivo_pdf_nombre: '',
  archivo_pdf_data: '',
  observaciones: '',
})

export default function FacturasMantenimientoView({ session, onNavigate }) {
  const user = session?.user
  const isAdmin = canApproveCompras(user)
  const canOperate = isAdmin || canManageComprasOperativo(user)
  const userInfo = getUserDisplayInfo(user)

  const [facturas, setFacturas] = useState([])
  const [itemsAll, setItemsAll] = useState([])
  const [proveedores, setProveedores] = useState([])
  const [centrosCosto, setCentrosCosto] = useState([])
  const [repuestos, setRepuestos] = useState([])
  const [equipos, setEquipos] = useState([])
  const [ordenesTrabajo, setOrdenesTrabajo] = useState([])
  const [ordenesCompra, setOrdenesCompra] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const [search, setSearch] = useState('')
  const [filterEstado, setFilterEstado] = useState('')
  const [filterCc, setFilterCc] = useState('')
  const [selectedId, setSelectedId] = useState(null)

  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(createEmptyFactura)
  const [formItems, setFormItems] = useState([createEmptyItem()])
  const [saving, setSaving] = useState(false)

  // Alta rápida de proveedor en el maestro sin salir del formulario de factura
  const [showQuickProv, setShowQuickProv] = useState(false)
  const [quickProv, setQuickProv] = useState({ rut_identificador: '', razon_social: '', contacto: '', telefono: '', email: '' })
  const [savingQuickProv, setSavingQuickProv] = useState(false)

  // Reconocimiento fotográfico de Factura Chilena (SII + OCR)
  const cameraInputRef = useRef(null)
  const galleryInputRef = useRef(null)
  const [ocrRunning, setOcrRunning] = useState(false)
  const [ocrProgress, setOcrProgress] = useState({ step: '', pct: 0 })
  const [ocrResult, setOcrResult] = useState(null)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('')

  const missingFieldSet = useMemo(
    () => new Set((ocrResult?.missing || []).map((m) => m.field)),
    [ocrResult]
  )

  const handleScanFacturaPhoto = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    setError('')
    setAviso('')
    setOcrRunning(true)
    setOcrProgress({ step: 'Iniciando lectura de factura chilena…', pct: 5 })
    try {
      const res = await reconocerFacturaChilenaDesdeFoto(file, proveedores, (p) => setOcrProgress(p))
      setOcrResult(res)
      if (res.attachment?.data) {
        setPhotoPreviewUrl(res.attachment.data)
      }

      // Aplicar automáticamente todos los campos detectados; dejar intactos/vacíos los que falten para que Ángela los rellene
      setForm((prev) => ({
        ...prev,
        tipo_documento: res.tipo_documento || prev.tipo_documento,
        numero_documento: res.numero_documento || prev.numero_documento,
        fecha_emision: res.fecha_emision || prev.fecha_emision,
        fecha_vencimiento: res.fecha_vencimiento || prev.fecha_vencimiento,
        proveedor_id: res.proveedor_match?.id || prev.proveedor_id,
        rut_proveedor: res.rut_emisor || res.proveedor_match?.rut_identificador || prev.rut_proveedor,
        moneda: res.moneda || 'CLP',
        valor_neto: res.valor_neto !== null ? res.valor_neto : prev.valor_neto,
        iva: res.iva !== null ? res.iva : prev.iva,
        valor_total: res.valor_total !== null ? res.valor_total : prev.valor_total,
        archivo_pdf_nombre: res.attachment?.nombre || prev.archivo_pdf_nombre,
        archivo_pdf_data: res.attachment?.data || prev.archivo_pdf_data,
      }))

      // Si se detectaron ítems preliminares en la foto, cargarlos en el detalle (sin asignar CC automáticamente)
      if (Array.isArray(res.items) && res.items.length > 0) {
        setFormItems(
          res.items.map((it) => ({
            ...createEmptyItem(),
            descripcion_original: it.descripcion_original || '',
            cantidad: it.cantidad || 1,
            precio_unitario: it.precio_unitario || 0,
          }))
        )
      }

      // Si el proveedor no existe aún en el maestro pero se detectó RUT o Razón social, precargar alta rápida
      if (!res.proveedor_match && (res.rut_emisor || res.razon_social_detectada)) {
        setQuickProv((prev) => ({
          ...prev,
          rut_identificador: res.rut_emisor || prev.rut_identificador,
          razon_social: res.razon_social_detectada || prev.razon_social,
        }))
        setShowQuickProv(true)
      }

      setAviso(
        res.origen_ted
          ? 'Factura chilena reconocida mediante Timbre Electrónico SII y OCR. Revisa y completa los campos faltantes.'
          : 'Fotografía analizada como factura chilena (OCR). Revisa los datos detectados y completa los campos marcados en amarillo.'
      )
    } catch (err) {
      setError(err.message || 'No se pudo analizar la fotografía de la factura.')
    } finally {
      setOcrRunning(false)
    }
  }

  const handleCreateQuickProv = async () => {
    if (!canOperate) return
    setError('')
    const rut = quickProv.rut_identificador.trim().toUpperCase()
    const razon = quickProv.razon_social.trim()
    if (!rut || !razon) {
      setError('Para agregar un proveedor al maestro debes ingresar al menos RUT y Razón social.')
      return
    }
    setSavingQuickProv(true)
    try {
      const { data: created, error: pErr } = await supabase
        .from('proveedor')
        .insert({
          rut_identificador: rut,
          razon_social: razon,
          contacto: quickProv.contacto.trim() || null,
          telefono: quickProv.telefono.trim() || null,
          email: quickProv.email.trim() || null,
          estado: 'Activo',
        })
        .select('id, razon_social, rut_identificador, estado')
        .single()
      if (pErr) throw pErr
      setProveedores((prev) => [...prev, created].sort((a, b) => a.razon_social.localeCompare(b.razon_social)))
      setForm((prev) => ({
        ...prev,
        proveedor_id: created.id,
        rut_proveedor: created.rut_identificador,
      }))
      setQuickProv({ rut_identificador: '', razon_social: '', contacto: '', telefono: '', email: '' })
      setShowQuickProv(false)
      setAviso(`Proveedor "${created.razon_social}" agregado al maestro de proveedores y seleccionado en la factura.`)
    } catch (err) {
      setError(err.message || 'No se pudo agregar el proveedor al maestro.')
    } finally {
      setSavingQuickProv(false)
    }
  }

  const cargar = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [fRes, fiRes, pRes, ccRes, rRes, eqRes, otRes, ocRes] = await Promise.all([
        supabase.from('factura_mantenimiento').select('*').order('fecha_emision', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('factura_mantenimiento_item').select('*').order('created_at', { ascending: true }),
        supabase.from('proveedor').select('id, razon_social, rut_identificador, estado').order('razon_social', { ascending: true }),
        supabase.from('centro_costo').select('id, codigo, nombre, estado').order('codigo', { ascending: true }),
        supabase.from('repuesto').select('id, codigo, nombre, unidad_medida').order('codigo', { ascending: true }),
        supabase.from('equipo').select('id, codigo, nombre, area').order('nombre', { ascending: true }),
        supabase.from('orden_trabajo').select('id, codigo_ot, numero_ot, titulo, estado').order('created_at', { ascending: false }).limit(200),
        supabase.from('orden_compra').select('id, codigo, proveedor_id, estado').order('created_at', { ascending: false }).limit(150),
      ])
      if (fRes.error) throw fRes.error
      const fList = fRes.data || []
      setFacturas(fList)
      setItemsAll(fiRes.data || [])
      setProveedores(pRes.data || [])
      setCentrosCosto(ccRes.data || [])
      setRepuestos(rRes.data || [])
      setEquipos(eqRes.data || [])
      setOrdenesTrabajo(otRes.data || [])
      setOrdenesCompra(ocRes.data || [])
      setSelectedId((prev) => (prev && fList.some((x) => x.id === prev) ? prev : fList[0]?.id || null))
    } catch (err) {
      setError(err.message || 'No se pudieron cargar las facturas de mantenimiento.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const provMap = useMemo(() => Object.fromEntries(proveedores.map((p) => [p.id, p])), [proveedores])
  const ccMap = useMemo(() => Object.fromEntries(centrosCosto.map((c) => [c.id, c])), [centrosCosto])
  const eqMap = useMemo(() => Object.fromEntries(equipos.map((e) => [e.id, e])), [equipos])
  const otMap = useMemo(() => Object.fromEntries(ordenesTrabajo.map((o) => [o.id, o])), [ordenesTrabajo])
  const ocMap = useMemo(() => Object.fromEntries(ordenesCompra.map((o) => [o.id, o])), [ordenesCompra])

  const itemsByFactura = useMemo(() => {
    const m = {}
    for (const it of itemsAll) {
      if (!m[it.factura_id]) m[it.factura_id] = []
      m[it.factura_id].push(it)
    }
    return m
  }, [itemsAll])

  const filteredFacturas = useMemo(() => {
    const q = search.trim().toLowerCase()
    return facturas.filter((f) => {
      if (filterEstado && f.estado_clasificacion !== filterEstado) return false
      const fItems = itemsByFactura[f.id] || []
      if (filterCc === '__SIN_CC__') {
        if (!fItems.some((it) => !it.centro_costo_id)) return false
      } else if (filterCc) {
        if (!fItems.some((it) => it.centro_costo_id === filterCc)) return false
      }
      if (!q) return true
      const prov = provMap[f.proveedor_id]
      return (
        String(f.numero_documento || '').toLowerCase().includes(q) ||
        String(prov?.razon_social || '').toLowerCase().includes(q) ||
        String(f.rut_proveedor || '').toLowerCase().includes(q) ||
        fItems.some(
          (it) =>
            String(it.descripcion_original || '').toLowerCase().includes(q) ||
            String(it.descripcion_normalizada || '').toLowerCase().includes(q) ||
            String(it.codigo_repuesto || '').toLowerCase().includes(q)
        )
      )
    })
  }, [facturas, filterEstado, filterCc, search, itemsByFactura, provMap])

  const selectedFactura = useMemo(() => facturas.find((f) => f.id === selectedId) || null, [facturas, selectedId])
  const selectedItems = useMemo(() => (selectedFactura ? itemsByFactura[selectedFactura.id] || [] : []), [selectedFactura, itemsByFactura])

  const calcSubtotal = (it) => {
    const qty = Number(it.cantidad) || 0
    const pu = Number(it.precio_unitario) || 0
    const desc = Number(it.descuento) || 0
    return Math.max(0, qty * pu - desc)
  }

  const recalcTotalesFromItems = (nextItems, nextTipo = form.tipo_documento, nextMoneda = form.moneda) => {
    const neto = nextItems.reduce((acc, it) => acc + calcSubtotal(it), 0)
    const aplicaIva = nextTipo === 'Factura' && nextMoneda === 'CLP'
    const iva = aplicaIva ? Math.round(neto * 0.19) : 0
    const total = neto + iva
    setForm((prev) => ({ ...prev, valor_neto: neto, iva, valor_total: total }))
  }

  const updateItem = (idx, patch) => {
    setFormItems((prev) => {
      const next = prev.map((it, i) => (i === idx ? { ...it, ...patch } : it))
      recalcTotalesFromItems(next)
      return next
    })
  }

  const handleSelectRepuestoForItem = (idx, repId) => {
    const rep = repuestos.find((r) => r.id === repId)
    updateItem(idx, {
      repuesto_id: repId,
      codigo_repuesto: rep?.codigo || '',
      descripcion_normalizada: rep?.nombre || formItems[idx]?.descripcion_normalizada || '',
      unidad_medida: rep?.unidad_medida || formItems[idx]?.unidad_medida || 'UND',
    })
  }

  const handleUploadPdf = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const att = await readAttachmentFile(file, 5)
      if (att) {
        setForm((prev) => ({
          ...prev,
          archivo_pdf_nombre: att.nombre,
          archivo_pdf_data: att.data,
        }))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      e.target.value = ''
    }
  }

  const openCreate = (triggerPhoto = false) => {
    setEditingId(null)
    setForm(createEmptyFactura())
    setFormItems([createEmptyItem()])
    setOcrResult(null)
    setPhotoPreviewUrl('')
    setShowQuickProv(false)
    setShowForm(true)
    setError('')
    setAviso('')
    if (triggerPhoto) {
      setTimeout(() => {
        galleryInputRef.current?.click()
      }, 80)
    }
  }

  const openEdit = (fac) => {
    if (!canOperate) return
    if (!isAdmin && fac.estado_clasificacion === 'Validada') {
      setError('Esta factura ya fue Validada por jefatura y no puede modificarse.')
      return
    }
    setEditingId(fac.id)
    setForm({
      numero_documento: fac.numero_documento || '',
      tipo_documento: fac.tipo_documento || 'Factura',
      fecha_emision: fac.fecha_emision || todayISO(),
      fecha_vencimiento: fac.fecha_vencimiento || '',
      proveedor_id: fac.proveedor_id || '',
      rut_proveedor: fac.rut_proveedor || provMap[fac.proveedor_id]?.rut_identificador || '',
      orden_compra_id: fac.orden_compra_id || '',
      moneda: fac.moneda || 'CLP',
      valor_neto: Number(fac.valor_neto) || 0,
      iva: Number(fac.iva) || 0,
      valor_total: Number(fac.valor_total) || 0,
      estado_clasificacion: fac.estado_clasificacion || 'Pendiente de clasificación',
      archivo_pdf_nombre: fac.archivo_pdf_nombre || '',
      archivo_pdf_data: fac.archivo_pdf_data || '',
      observaciones: fac.observaciones || '',
    })
    const existingItems = (itemsByFactura[fac.id] || []).map((it) => ({
      repuesto_id: it.repuesto_id || '',
      codigo_repuesto: it.codigo_repuesto || '',
      descripcion_original: it.descripcion_original || '',
      descripcion_normalizada: it.descripcion_normalizada || '',
      cantidad: Number(it.cantidad) || 1,
      unidad_medida: it.unidad_medida || 'UND',
      precio_unitario: Number(it.precio_unitario) || 0,
      descuento: Number(it.descuento) || 0,
      centro_costo_id: it.centro_costo_id || '',
      equipo_id: it.equipo_id || '',
      orden_trabajo_id: it.orden_trabajo_id || '',
      observaciones: it.observaciones || '',
    }))
    setFormItems(existingItems.length > 0 ? existingItems : [createEmptyItem()])
    setShowForm(true)
    setError('')
    setAviso('')
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!canOperate) return
    setError('')
    setAviso('')

    if (!form.numero_documento.trim() || !form.proveedor_id || !form.fecha_emision) {
      setError('Número de documento, proveedor y fecha de emisión son obligatorios.')
      return
    }
    const validItems = formItems.filter((it) => it.descripcion_original.trim() && Number(it.cantidad) > 0)
    if (validItems.length === 0) {
      setError('Agrega al menos un ítem con descripción original y cantidad mayor a cero.')
      return
    }

    // Validación previa de duplicidad (proveedor + tipo + folio)
    const folioNorm = form.numero_documento.trim().toUpperCase()
    const dup = facturas.find(
      (f) =>
        f.id !== editingId &&
        f.proveedor_id === form.proveedor_id &&
        f.tipo_documento === form.tipo_documento &&
        String(f.numero_documento || '').trim().toUpperCase() === folioNorm
    )
    if (dup) {
      setError(`Ya existe registrada la ${form.tipo_documento} N.° ${folioNorm} para este proveedor. No se permiten duplicados.`)
      return
    }

    const todosClasificados = validItems.every((it) => Boolean(it.centro_costo_id))
    let estadoFinal = form.estado_clasificacion
    if (!isAdmin && estadoFinal === 'Validada') {
      estadoFinal = 'Clasificada'
    }
    if (estadoFinal === 'Clasificada' && !todosClasificados) {
      setError('No puedes marcar la factura como "Clasificada" mientras existan ítems sin centro de costo asignado. Déjala en "Pendiente de clasificación" o "En revisión".')
      return
    }

    setSaving(true)
    try {
      const headerPayload = {
        numero_documento: folioNorm,
        tipo_documento: form.tipo_documento,
        fecha_emision: form.fecha_emision,
        fecha_vencimiento: form.fecha_vencimiento || null,
        proveedor_id: form.proveedor_id,
        rut_proveedor: form.rut_proveedor.trim() || provMap[form.proveedor_id]?.rut_identificador || null,
        orden_compra_id: form.orden_compra_id || null,
        moneda: form.moneda,
        valor_neto: Number(form.valor_neto) || 0,
        iva: Number(form.iva) || 0,
        valor_total: Number(form.valor_total) || 0,
        estado_clasificacion: estadoFinal,
        archivo_pdf_nombre: form.archivo_pdf_nombre || null,
        archivo_pdf_data: form.archivo_pdf_data || null,
        observaciones: form.observaciones.trim() || null,
        registrado_por_nombre: userInfo.name || user?.email || 'Usuario',
      }

      let facturaId = editingId
      if (editingId) {
        const { error: uErr } = await supabase.from('factura_mantenimiento').update(headerPayload).eq('id', editingId)
        if (uErr) throw uErr
        const { error: dErr } = await supabase.from('factura_mantenimiento_item').delete().eq('factura_id', editingId)
        if (dErr) throw dErr
      } else {
        const { data: ins, error: iErr } = await supabase
          .from('factura_mantenimiento')
          .insert(headerPayload)
          .select('id')
          .single()
        if (iErr) throw iErr
        facturaId = ins.id
      }

      const itemsPayload = validItems.map((it) => ({
        factura_id: facturaId,
        repuesto_id: it.repuesto_id || null,
        codigo_repuesto: it.codigo_repuesto.trim() || null,
        descripcion_original: it.descripcion_original.trim(),
        descripcion_normalizada: it.descripcion_normalizada.trim() || null,
        cantidad: Number(it.cantidad),
        unidad_medida: it.unidad_medida || 'UND',
        precio_unitario: Number(it.precio_unitario) || 0,
        descuento: Number(it.descuento) || 0,
        subtotal: calcSubtotal(it),
        centro_costo_id: it.centro_costo_id || null,
        equipo_id: it.equipo_id || null,
        orden_trabajo_id: it.orden_trabajo_id || null,
        observaciones: it.observaciones.trim() || null,
      }))

      const { error: iiErr } = await supabase.from('factura_mantenimiento_item').insert(itemsPayload)
      if (iiErr) throw iiErr

      setAviso(
        editingId
          ? `Factura ${folioNorm} actualizada correctamente (stock de bodega intacto).`
          : `Factura ${folioNorm} registrada con ${itemsPayload.length} ítem(s) (sin generar movimientos de stock).`
      )
      setShowForm(false)
      setEditingId(null)
      setSelectedId(facturaId)
      await cargar()
    } catch (err) {
      setError(err.message || 'No se pudo guardar la factura.')
    } finally {
      setSaving(false)
    }
  }

  const handleValidarFactura = async (fac) => {
    if (!isAdmin) return
    setError('')
    setAviso('')
    const fItems = itemsByFactura[fac.id] || []
    if (fItems.some((it) => !it.centro_costo_id)) {
      setError('Todos los ítems de la factura deben tener centro de costo antes de marcarla como Validada.')
      return
    }
    const { error: uErr } = await supabase
      .from('factura_mantenimiento')
      .update({ estado_clasificacion: 'Validada' })
      .eq('id', fac.id)
    if (uErr) {
      setError(uErr.message)
      return
    }
    setAviso(`Factura ${fac.numero_documento} marcada como Validada por jefatura.`)
    await cargar()
  }

  const resumenPendientes = useMemo(
    () => facturas.filter((f) => f.estado_clasificacion === 'Pendiente de clasificación').length,
    [facturas]
  )
  const totalesPorMoneda = useMemo(
    () => sumByCurrency(filteredFacturas, (f) => f.valor_total, (f) => f.moneda),
    [filteredFacturas]
  )

  return (
    <div className="cp-root">
      <div className="cp-heading">
        <div>
          <h1>Facturas de mantenimiento</h1>
          <p>
            Registro y clasificación multi-centro de costo de facturas históricas y futuras. <strong>No modifica el stock ni genera movimientos de inventario.</strong>
          </p>
        </div>
        <div className="cp-actions">
          {onNavigate && (
            <>
              <button type="button" className="cp-button cp-secondary" onClick={() => onNavigate('centros-costo')}>
                Centros de costo
              </button>
              <button type="button" className="cp-button cp-secondary" onClick={() => onNavigate('propuestas-repuestos')}>
                Proponer repuesto
              </button>
            </>
          )}
          {canOperate && (
            <>
              <button type="button" className="cp-button cp-secondary" onClick={() => openCreate(true)}>
                📷 Factura desde foto (Chile)
              </button>
              <button type="button" className="cp-button cp-primary" onClick={() => openCreate(false)}>
                + Registrar factura
              </button>
            </>
          )}
        </div>
      </div>

      <div className="cp-kpi-grid">
        <div className="cp-kpi-card">
          <span>Facturas filtradas</span>
          <strong>{filteredFacturas.length}</strong>
          <small>Total registradas: {facturas.length}</small>
        </div>
        <div className="cp-kpi-card">
          <span>Pendientes de clasificación</span>
          <strong style={{ color: resumenPendientes > 0 ? '#fcd34d' : '#6ee7b7' }}>{resumenPendientes}</strong>
          <small>No asignar CC sin información suficiente</small>
        </div>
        <div className="cp-kpi-card">
          <span>Monto total filtrado (moneda real)</span>
          <div className="cp-currency-stack">
            {totalesPorMoneda.length ? (
              totalesPorMoneda.map(([cur, val]) => <strong key={cur}>{formatMoney(val, cur)}</strong>)
            ) : (
              <strong>Sin registros</strong>
            )}
          </div>
        </div>
      </div>

      {aviso && <div className="cp-alert cp-alert-ok">{aviso}</div>}
      {error && <div className="cp-alert cp-alert-error">{error}</div>}

      {/* FORMULARIO CREAR / EDITAR FACTURA MULTI-ÍTEM */}
      {showForm && canOperate && (
        <form className="cp-panel cp-new-vendor" onSubmit={handleSave}>
          <div className="cp-header-line">
            <h2>{editingId ? `Editar ${form.tipo_documento} ${form.numero_documento}` : 'Registrar nueva factura de mantenimiento'}</h2>
            <button type="button" className="cp-button cp-secondary cp-small" onClick={() => setShowForm(false)}>
              Cerrar
            </button>
          </div>

          {/* ESCÁNER FOTOGRÁFICO DE FACTURA EMITIDA EN CHILE (SII + OCR) */}
          <div className="cp-ocr-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
              <div>
                <strong style={{ color: '#7dd3fc', fontSize: '0.94rem' }}>
                  Reconocimiento automático de factura emitida en Chile (Fotografía / SII)
                </strong>
                <p className="cp-muted" style={{ margin: '0.2rem 0 0' }}>
                  Toma una foto o sube una imagen de la factura chilena. El sistema lee Timbre SII / texto OCR (tipo, folio, RUT emisor, fecha y montos) y guarda la foto como respaldo. Los campos que no logre detectar quedarán destacados para que los completes manualmente.
                </p>
              </div>
              <div className="cp-actions">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: 'none' }}
                  onChange={handleScanFacturaPhoto}
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleScanFacturaPhoto}
                />
                <button
                  type="button"
                  className="cp-button cp-primary cp-small"
                  disabled={ocrRunning}
                  onClick={() => cameraInputRef.current?.click()}
                >
                  📷 Tomar foto
                </button>
                <button
                  type="button"
                  className="cp-button cp-secondary cp-small"
                  disabled={ocrRunning}
                  onClick={() => galleryInputRef.current?.click()}
                >
                  Subir foto de factura
                </button>
              </div>
            </div>

            {ocrRunning && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: '#bae6fd' }}>
                  <span>{ocrProgress.step}</span>
                  <strong>{ocrProgress.pct}%</strong>
                </div>
                <div className="cp-bar-track">
                  <div className="cp-bar-fill" style={{ width: `${ocrProgress.pct}%` }} />
                </div>
              </div>
            )}

            {(photoPreviewUrl || ocrResult) && !ocrRunning && (
              <div style={{ display: 'grid', gridTemplateColumns: photoPreviewUrl ? 'minmax(110px, 150px) 1fr' : '1fr', gap: '0.85rem', alignItems: 'start' }}>
                {photoPreviewUrl && (
                  <img
                    src={photoPreviewUrl}
                    alt="Fotografía de factura adjunta"
                    style={{ width: '100%', maxHeight: 160, objectFit: 'cover', borderRadius: 8, border: '1px solid rgba(135,170,205,.35)' }}
                  />
                )}
                {ocrResult && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {ocrResult.found.length > 0 && (
                      <div>
                        <small style={{ color: '#6ee7b7', fontWeight: 700, display: 'block', marginBottom: '0.25rem' }}>
                          ✓ Campos reconocidos automáticamente ({ocrResult.found.length}):
                        </small>
                        <div className="cp-chip-group">
                          {ocrResult.found.map((txt, i) => (
                            <span key={i} className="cp-badge cp-badge-ok">{txt}</span>
                          ))}
                        </div>
                      </div>
                    )}
                    {ocrResult.missing.length > 0 && (
                      <div>
                        <small style={{ color: '#fcd34d', fontWeight: 700, display: 'block', marginBottom: '0.25rem' }}>
                          Campos no encontrados o pendientes — completar manualmente:
                        </small>
                        <div className="cp-chip-group">
                          {ocrResult.missing.map((m, i) => (
                            <span key={i} className="cp-badge cp-badge-warn">✎ {m.label}</span>
                          ))}
                        </div>
                      </div>
                    )}
                    {ocrResult.rawText && (
                      <details style={{ marginTop: '0.2rem' }}>
                        <summary style={{ cursor: 'pointer', fontSize: '0.78rem', color: '#94a3b8' }}>
                          Ver texto completo leído de la fotografía (OCR)
                        </summary>
                        <pre style={{ margin: '0.4rem 0 0', padding: '0.6rem', borderRadius: 8, background: 'rgba(6,24,43,.85)', color: '#cbd5e1', fontSize: '0.75rem', maxHeight: 140, overflow: 'auto', whiteSpace: 'pre-wrap' }}>
                          {ocrResult.rawText}
                        </pre>
                      </details>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="cp-grid-4">
            <label className={`cp-field ${missingFieldSet.has('tipo_documento') ? 'cp-field-missing' : ''}`}>
              <span>Tipo de documento *</span>
              <select
                value={form.tipo_documento}
                onChange={(e) => {
                  const t = e.target.value
                  setForm((prev) => ({ ...prev, tipo_documento: t }))
                  recalcTotalesFromItems(formItems, t, form.moneda)
                }}
              >
                {TIPOS_DOC_FACTURA.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label className={`cp-field ${missingFieldSet.has('numero_documento') && !form.numero_documento ? 'cp-field-missing' : ''}`}>
              <span>Número / Folio *</span>
              <input
                value={form.numero_documento}
                onChange={(e) => setForm({ ...form, numero_documento: e.target.value })}
                placeholder="Ej: 154820"
                required
              />
            </label>
            <label className={`cp-field ${missingFieldSet.has('fecha_emision') && !form.fecha_emision ? 'cp-field-missing' : ''}`}>
              <span>Fecha de emisión *</span>
              <input
                type="date"
                value={form.fecha_emision}
                onChange={(e) => setForm({ ...form, fecha_emision: e.target.value })}
                required
              />
            </label>
            <label className="cp-field">
              <span>Fecha vencimiento (opc.)</span>
              <input
                type="date"
                value={form.fecha_vencimiento}
                onChange={(e) => setForm({ ...form, fecha_vencimiento: e.target.value })}
              />
            </label>
          </div>

          <div className="cp-grid-4">
            <label className={`cp-field ${missingFieldSet.has('proveedor_id') && !form.proveedor_id ? 'cp-field-missing' : ''}`}>
              <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                <span>Proveedor *</span>
                {canOperate && (
                  <button
                    type="button"
                    className="cp-button cp-secondary cp-small"
                    style={{ padding: '0.18rem 0.5rem', fontSize: '0.74rem' }}
                    onClick={() => setShowQuickProv((v) => !v)}
                  >
                    {showQuickProv ? 'Cancelar' : '+ Nuevo proveedor'}
                  </button>
                )}
              </span>
              <select
                value={form.proveedor_id}
                onChange={(e) => {
                  const pid = e.target.value
                  setForm((prev) => ({
                    ...prev,
                    proveedor_id: pid,
                    rut_proveedor: provMap[pid]?.rut_identificador || prev.rut_proveedor,
                  }))
                }}
                required
              >
                <option value="">Seleccionar proveedor...</option>
                {proveedores.map((p) => (
                  <option key={p.id} value={p.id}>{p.razon_social} ({p.rut_identificador})</option>
                ))}
              </select>
            </label>
            <label className="cp-field">
              <span>RUT proveedor</span>
              <input
                value={form.rut_proveedor}
                onChange={(e) => setForm({ ...form, rut_proveedor: e.target.value })}
                placeholder="Auto desde maestro"
              />
            </label>
            <label className="cp-field">
              <span>Orden de compra relacionada</span>
              <select
                value={form.orden_compra_id}
                onChange={(e) => setForm({ ...form, orden_compra_id: e.target.value })}
              >
                <option value="">Sin OC vinculada</option>
                {ordenesCompra.map((oc) => (
                  <option key={oc.id} value={oc.id}>{oc.codigo} ({oc.estado})</option>
                ))}
              </select>
            </label>
            <label className="cp-field">
              <span>Estado de clasificación</span>
              <select
                value={form.estado_clasificacion}
                onChange={(e) => setForm({ ...form, estado_clasificacion: e.target.value })}
              >
                {ESTADOS_FACTURA.filter((st) => isAdmin || st !== 'Validada').map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </label>
          </div>

          {showQuickProv && canOperate && (
            <div className="cp-item-box" style={{ borderColor: '#38bdf8' }}>
              <strong>Alta rápida en Maestro de Proveedores</strong>
              <div className="cp-grid-3">
                <label className="cp-field">
                  <span>RUT *</span>
                  <input
                    value={quickProv.rut_identificador}
                    onChange={(e) => setQuickProv({ ...quickProv, rut_identificador: e.target.value })}
                    placeholder="76.123.456-7"
                  />
                </label>
                <label className="cp-field">
                  <span>Razón social *</span>
                  <input
                    value={quickProv.razon_social}
                    onChange={(e) => setQuickProv({ ...quickProv, razon_social: e.target.value })}
                    placeholder="Nombre legal del proveedor"
                  />
                </label>
                <label className="cp-field">
                  <span>Contacto (opc.)</span>
                  <input
                    value={quickProv.contacto}
                    onChange={(e) => setQuickProv({ ...quickProv, contacto: e.target.value })}
                    placeholder="Ejecutivo comercial"
                  />
                </label>
              </div>
              <div className="cp-grid-3">
                <label className="cp-field">
                  <span>Teléfono (opc.)</span>
                  <input
                    value={quickProv.telefono}
                    onChange={(e) => setQuickProv({ ...quickProv, telefono: e.target.value })}
                    placeholder="+56 9 ..."
                  />
                </label>
                <label className="cp-field">
                  <span>Correo (opc.)</span>
                  <input
                    value={quickProv.email}
                    onChange={(e) => setQuickProv({ ...quickProv, email: e.target.value })}
                    placeholder="ventas@proveedor.cl"
                  />
                </label>
                <div className="cp-actions" style={{ alignItems: 'flex-end' }}>
                  <button
                    type="button"
                    className="cp-button cp-primary cp-small"
                    disabled={savingQuickProv}
                    onClick={handleCreateQuickProv}
                  >
                    {savingQuickProv ? 'Guardando…' : 'Guardar en maestro y seleccionar'}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="cp-grid-4">
            <label className="cp-field">
              <span>Moneda</span>
              <select
                value={form.moneda}
                onChange={(e) => {
                  const m = e.target.value
                  setForm((prev) => ({ ...prev, moneda: m }))
                  recalcTotalesFromItems(formItems, form.tipo_documento, m)
                }}
              >
                {MONEDAS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            <label className="cp-field">
              <span>Valor neto</span>
              <input
                type="number"
                step="any"
                min="0"
                value={form.valor_neto}
                onChange={(e) => {
                  const neto = Number(e.target.value) || 0
                  setForm((prev) => ({ ...prev, valor_neto: neto, valor_total: neto + (Number(prev.iva) || 0) }))
                }}
              />
            </label>
            <label className="cp-field">
              <span>IVA</span>
              <input
                type="number"
                step="any"
                min="0"
                value={form.iva}
                onChange={(e) => {
                  const iva = Number(e.target.value) || 0
                  setForm((prev) => ({ ...prev, iva, valor_total: (Number(prev.valor_neto) || 0) + iva }))
                }}
              />
            </label>
            <label className="cp-field">
              <span>Valor total</span>
              <input
                type="number"
                step="any"
                min="0"
                value={form.valor_total}
                onChange={(e) => setForm({ ...form, valor_total: Number(e.target.value) || 0 })}
              />
            </label>
          </div>

          <div className="cp-grid-2">
            <label className="cp-field">
              <span>Archivo PDF / respaldo (≤ 5 MB)</span>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={handleUploadPdf} />
              {form.archivo_pdf_nombre && (
                <small className="cp-muted">Adjunto cargado: <strong>{form.archivo_pdf_nombre}</strong></small>
              )}
            </label>
            <label className="cp-field">
              <span>Observaciones</span>
              <input
                value={form.observaciones}
                onChange={(e) => setForm({ ...form, observaciones: e.target.value })}
                placeholder="Notas sobre recepción, dudas de clasificación o respaldo"
              />
            </label>
          </div>

          {/* DETALLE DE ÍTEMS (DISTRIBUCIÓN MULTI-CENTRO DE COSTO) */}
          <div style={{ marginTop: '0.6rem' }}>
            <div className="cp-header-line" style={{ marginBottom: '0.5rem' }}>
              <h3>Detalle de ítems (puedes asignar un centro de costo distinto por ítem)</h3>
              <button
                type="button"
                className="cp-button cp-secondary cp-small"
                onClick={() => setFormItems((prev) => [...prev, createEmptyItem()])}
              >
                + Agregar ítem
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {formItems.map((it, idx) => (
                <div key={idx} className="cp-item-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>Ítem #{idx + 1} · Subtotal: {formatMoney(calcSubtotal(it), form.moneda)}</strong>
                    {formItems.length > 1 && (
                      <button
                        type="button"
                        className="cp-button cp-danger-btn cp-small"
                        onClick={() => {
                          const next = formItems.filter((_, i) => i !== idx)
                          setFormItems(next)
                          recalcTotalesFromItems(next)
                        }}
                      >
                        Quitar
                      </button>
                    )}
                  </div>

                  <div className="cp-grid-3">
                    <label className="cp-field">
                      <span>Repuesto del maestro (opcional)</span>
                      <select value={it.repuesto_id} onChange={(e) => handleSelectRepuestoForItem(idx, e.target.value)}>
                        <option value="">Sin vincular aún</option>
                        {repuestos.map((r) => (
                          <option key={r.id} value={r.id}>{r.codigo} — {r.nombre}</option>
                        ))}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>Descripción original de la factura *</span>
                      <input
                        value={it.descripcion_original}
                        onChange={(e) => updateItem(idx, { descripcion_original: e.target.value })}
                        placeholder="Texto tal como viene en la factura"
                        required
                      />
                    </label>
                    <label className="cp-field">
                      <span>Descripción normalizada</span>
                      <input
                        value={it.descripcion_normalizada}
                        onChange={(e) => updateItem(idx, { descripcion_normalizada: e.target.value })}
                        placeholder="Nombre estandarizado del repuesto"
                      />
                    </label>
                  </div>

                  <div className="cp-grid-4">
                    <label className="cp-field">
                      <span>Cantidad *</span>
                      <input
                        type="number"
                        step="any"
                        min="0.001"
                        value={it.cantidad}
                        onChange={(e) => updateItem(idx, { cantidad: e.target.value })}
                        required
                      />
                    </label>
                    <label className="cp-field">
                      <span>Unidad</span>
                      <select value={it.unidad_medida} onChange={(e) => updateItem(idx, { unidad_medida: e.target.value })}>
                        {UNIDADES_MEDIDA.map((u) => <option key={u} value={u}>{u}</option>)}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>Precio unitario real *</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={it.precio_unitario}
                        onChange={(e) => updateItem(idx, { precio_unitario: e.target.value })}
                        required
                      />
                    </label>
                    <label className="cp-field">
                      <span>Descuento</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={it.descuento}
                        onChange={(e) => updateItem(idx, { descuento: e.target.value })}
                      />
                    </label>
                  </div>

                  <div className="cp-grid-3">
                    <label className="cp-field">
                      <span>Centro de costo (dejar vacío si falta info)</span>
                      <select
                        value={it.centro_costo_id}
                        onChange={(e) => updateItem(idx, { centro_costo_id: e.target.value })}
                      >
                        <option value="">Pendiente de clasificación</option>
                        {centrosCosto.filter((c) => c.estado === 'Activo').map((c) => (
                          <option key={c.id} value={c.id}>{c.codigo} — {c.nombre}</option>
                        ))}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>Equipo asociado (opcional)</span>
                      <select value={it.equipo_id} onChange={(e) => updateItem(idx, { equipo_id: e.target.value })}>
                        <option value="">Sin equipo específico</option>
                        {equipos.map((eq) => (
                          <option key={eq.id} value={eq.id}>{eq.nombre} ({eq.area || 'Planta'})</option>
                        ))}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>Orden de trabajo relacionada (opc.)</span>
                      <select value={it.orden_trabajo_id} onChange={(e) => updateItem(idx, { orden_trabajo_id: e.target.value })}>
                        <option value="">Sin OT asociada</option>
                        {ordenesTrabajo.map((ot) => (
                          <option key={ot.id} value={ot.id}>
                            {ot.codigo_ot || `OT-${ot.numero_ot}`} — {String(ot.titulo || '').slice(0, 40)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="cp-actions" style={{ marginTop: '0.6rem' }}>
            <button type="submit" className="cp-button cp-primary" disabled={saving}>
              {saving ? 'Guardando factura…' : editingId ? 'Guardar cambios' : 'Guardar factura'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="cp-panel">Cargando facturas de mantenimiento…</div>
      ) : (
        <div className="cp-layout">
          <aside className="cp-panel cp-sidebar">
            <input
              className="cp-input"
              placeholder="Buscar folio, proveedor, repuesto..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select className="cp-input" value={filterEstado} onChange={(e) => setFilterEstado(e.target.value)}>
              <option value="">Todos los estados</option>
              {ESTADOS_FACTURA.map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
            <select className="cp-input" value={filterCc} onChange={(e) => setFilterCc(e.target.value)}>
              <option value="">Todos los centros de costo</option>
              <option value="__SIN_CC__">Con ítems sin clasificar</option>
              {centrosCosto.map((c) => <option key={c.id} value={c.id}>{c.codigo} — {c.nombre}</option>)}
            </select>

            <div className="cp-vendor-list">
              {filteredFacturas.map((f) => {
                const prov = provMap[f.proveedor_id]
                return (
                  <button
                    key={f.id}
                    type="button"
                    className={`cp-vendor ${selectedId === f.id ? 'cp-vendor-active' : ''}`}
                    onClick={() => setSelectedId(f.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem', alignItems: 'center' }}>
                      <strong>{f.tipo_documento} {f.numero_documento}</strong>
                      <span className={`cp-badge cp-badge-${badgeToneForStatus(f.estado_clasificacion)}`}>
                        {f.estado_clasificacion}
                      </span>
                    </div>
                    <small>{prov?.razon_social || 'Proveedor'} · {formatDateCL(f.fecha_emision)}</small>
                    <small><strong>{formatMoney(f.valor_total, f.moneda)}</strong></small>
                  </button>
                )
              })}
              {filteredFacturas.length === 0 && <p className="cp-muted">No hay facturas para los filtros aplicados.</p>}
            </div>
          </aside>

          <main className="cp-main">
            {!selectedFactura ? (
              <div className="cp-panel">
                <h2>Sin factura seleccionada</h2>
                <p className="cp-muted">Registra tu primera factura de mantenimiento o selecciona una del listado izquierdo.</p>
              </div>
            ) : (
              <section className="cp-panel">
                <div className="cp-header-line">
                  <div>
                    <span className={`cp-badge cp-badge-${badgeToneForStatus(selectedFactura.estado_clasificacion)}`} style={{ marginBottom: '0.35rem' }}>
                      {selectedFactura.estado_clasificacion}
                    </span>
                    <h2>{selectedFactura.tipo_documento} N.° {selectedFactura.numero_documento}</h2>
                    <p className="cp-muted">
                      Proveedor: <strong>{provMap[selectedFactura.proveedor_id]?.razon_social || '—'}</strong> · RUT {selectedFactura.rut_proveedor || provMap[selectedFactura.proveedor_id]?.rut_identificador || '—'}
                    </p>
                  </div>
                  <div className="cp-actions">
                    {selectedFactura.archivo_pdf_data && (
                      <button
                        type="button"
                        className="cp-button cp-secondary cp-small"
                        onClick={() => downloadBase64File(selectedFactura.archivo_pdf_nombre || 'factura.pdf', selectedFactura.archivo_pdf_data)}
                      >
                        Descargar PDF
                      </button>
                    )}
                    {canOperate && (isAdmin || selectedFactura.estado_clasificacion !== 'Validada') && (
                      <button type="button" className="cp-button cp-secondary cp-small" onClick={() => openEdit(selectedFactura)}>
                        Editar / Clasificar
                      </button>
                    )}
                    {isAdmin && selectedFactura.estado_clasificacion !== 'Validada' && (
                      <button type="button" className="cp-button cp-success-btn cp-small" onClick={() => handleValidarFactura(selectedFactura)}>
                        ✓ Validar (Jefatura)
                      </button>
                    )}
                  </div>
                </div>

                <div className="cp-contact">
                  <span>Emisión: <strong>{formatDateCL(selectedFactura.fecha_emision)}</strong></span>
                  <span>Vencimiento: <strong>{formatDateCL(selectedFactura.fecha_vencimiento)}</strong></span>
                  <span>OC vinculada: <strong>{selectedFactura.orden_compra_id ? ocMap[selectedFactura.orden_compra_id]?.codigo || 'Sí' : '—'}</strong></span>
                  <span>Registrado por: <strong>{selectedFactura.registrado_por_nombre || '—'}</strong></span>
                  {selectedFactura.validado_por_nombre && (
                    <span>Validado por: <strong>{selectedFactura.validado_por_nombre}</strong></span>
                  )}
                </div>

                <div className="cp-stats">
                  <div>
                    <span>Valor neto</span>
                    <strong>{formatMoney(selectedFactura.valor_neto, selectedFactura.moneda)}</strong>
                  </div>
                  <div>
                    <span>IVA</span>
                    <strong>{formatMoney(selectedFactura.iva, selectedFactura.moneda)}</strong>
                  </div>
                  <div>
                    <span>Valor total</span>
                    <strong>{formatMoney(selectedFactura.valor_total, selectedFactura.moneda)}</strong>
                  </div>
                </div>

                {selectedFactura.observaciones && (
                  <p className="cp-muted" style={{ marginTop: '0.8rem' }}>
                    <strong>Observaciones:</strong> {selectedFactura.observaciones}
                  </p>
                )}

                <h3 style={{ marginTop: '1.25rem' }}>Detalle de ítems ({selectedItems.length})</h3>
                <div className="cp-table-wrap">
                  <table className="cp-table">
                    <thead>
                      <tr>
                        <th>Código</th>
                        <th>Descripción factura / normalizada</th>
                        <th>Cantidad</th>
                        <th>P. Unitario</th>
                        <th>Subtotal</th>
                        <th>Centro de costo</th>
                        <th>Equipo / OT</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedItems.map((it) => {
                        const cc = ccMap[it.centro_costo_id]
                        const eq = eqMap[it.equipo_id]
                        const ot = otMap[it.orden_trabajo_id]
                        return (
                          <tr key={it.id}>
                            <th>{it.codigo_repuesto || 'Sin cód.'}</th>
                            <td className="cp-desc-col">
                              <strong>{it.descripcion_original}</strong>
                              {it.descripcion_normalizada && <small>Normalizado: {it.descripcion_normalizada}</small>}
                            </td>
                            <td>{it.cantidad} {it.unidad_medida}</td>
                            <td>{formatMoney(it.precio_unitario, selectedFactura.moneda)}</td>
                            <td><strong>{formatMoney(it.subtotal, selectedFactura.moneda)}</strong></td>
                            <td>
                              {cc ? (
                                <span className="cp-badge cp-badge-ok">{cc.codigo} · {cc.nombre}</span>
                              ) : (
                                <span className="cp-badge cp-badge-warn">Pendiente</span>
                              )}
                            </td>
                            <td className="cp-desc-col">
                              {eq ? eq.nombre : '—'}
                              {ot && <small>{ot.codigo_ot || `OT-${ot.numero_ot}`}</small>}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </main>
        </div>
      )}
    </div>
  )
}
