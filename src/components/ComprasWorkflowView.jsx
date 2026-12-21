import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { canApproveCompras, canManageComprasOperativo, getUserDisplayInfo } from '../lib/authRoles'
import { descargarOrdenCompraPdf } from '../lib/ordenCompraPdf'
import {
  MONEDAS,
  UNIDADES_MEDIDA,
  PRIORIDADES_COMPRA,
  ESTADOS_SOLICITUD_COMPRA,
  ESTADOS_ORDEN_COMPRA,
  formatMoney,
  formatDateCL,
  todayISO,
  readAttachmentFile,
  downloadBase64File,
  badgeToneForStatus,
} from '../lib/comprasUtils'
import './ComprasProveedoresView.css'

const emptyScItem = () => ({ repuesto_id: '', codigo_repuesto: '', descripcion: '', cantidad: 1, unidad_medida: 'UND', stock_disponible_referencia: null, observaciones: '' })
const emptyCotItem = () => ({ repuesto_id: '', codigo_repuesto: '', descripcion: '', cantidad: 1, unidad_medida: 'UND', precio_unitario: 0, descuento: 0 })
const emptyOcItem = () => ({ repuesto_id: '', codigo_repuesto: '', descripcion: '', cantidad: 1, unidad_medida: 'UND', precio_unitario: 0, descuento: 0 })

export default function ComprasWorkflowView({ session, onNavigate }) {
  const user = session?.user
  const isAdmin = canApproveCompras(user)
  const canOperate = isAdmin || canManageComprasOperativo(user)
  const userInfo = getUserDisplayInfo(user)

  const [tab, setTab] = useState('solicitudes') // solicitudes | cotizaciones | comparar | oc | seguimiento | historial
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  // Catálogos y datos
  const [proveedores, setProveedores] = useState([])
  const [centrosCosto, setCentrosCosto] = useState([])
  const [repuestosInv, setRepuestosInv] = useState([])
  const [equipos, setEquipos] = useState([])
  const [ordenesTrabajo, setOrdenesTrabajo] = useState([])

  const [solicitudes, setSolicitudes] = useState([])
  const [solicitudItems, setSolicitudItems] = useState([])
  const [cotizaciones, setCotizaciones] = useState([])
  const [cotizacionItems, setCotizacionItems] = useState([])
  const [ordenesCompra, setOrdenesCompra] = useState([])
  const [ocItems, setOcItems] = useState([])
  const [recepciones, setRecepciones] = useState([])
  const [comprasHist, setComprasHist] = useState([])

  // Estados de formularios
  const [showScForm, setShowScForm] = useState(false)
  const [scForm, setScForm] = useState({
    fecha_solicitud: todayISO(),
    centro_costo_id: '',
    equipo_id: '',
    orden_trabajo_id: '',
    prioridad: 'Media',
    justificacion: '',
    fecha_requerida: '',
    observaciones: '',
    estado: 'Pendiente de cotización',
    adjuntos: [],
  })
  const [scItemsForm, setScItemsForm] = useState([emptyScItem()])

  const [showCotForm, setShowCotForm] = useState(false)
  const [cotForm, setCotForm] = useState({
    solicitud_compra_id: '',
    proveedor_id: '',
    numero_cotizacion: '',
    fecha_cotizacion: todayISO(),
    vigencia_hasta: '',
    moneda: 'CLP',
    plazo_entrega_dias: '',
    plazo_entrega_texto: '',
    condiciones_pago: '',
    garantia: '',
    disponibilidad: '',
    compatibilidad_tecnica: '',
    adjunto_nombre: '',
    adjunto_data: '',
    observaciones: '',
  })
  const [cotItemsForm, setCotItemsForm] = useState([emptyCotItem()])
  const [compareScId, setCompareScId] = useState('')

  const [showOcForm, setShowOcForm] = useState(false)
  const [editingOcId, setEditingOcId] = useState(null)
  const [ocForm, setOcForm] = useState({
    fecha_emision: todayISO(),
    proveedor_id: '',
    solicitud_compra_id: '',
    cotizacion_id: '',
    centro_costo_id: '',
    equipo_id: '',
    orden_trabajo_id: '',
    solicitante_nombre: userInfo.name || user?.email || 'Mantenimiento',
    condicion_pago: '',
    fecha_entrega_requerida: '',
    fecha_comprometida: '',
    direccion_entrega: 'Planta AGUACOL — Departamento de Mantenimiento',
    moneda: 'CLP',
    observaciones: '',
    estado: 'Borrador',
  })
  const [ocItemsForm, setOcItemsForm] = useState([emptyOcItem()])

  const [recOcId, setRecOcId] = useState('')
  const [recForm, setRecForm] = useState({
    orden_compra_item_id: '',
    fecha_comprometida: '',
    fecha_recepcion: todayISO(),
    cantidad_recibida: '',
    documento_respaldo: '',
    adjunto_nombre: '',
    adjunto_data: '',
    observaciones: '',
  })

  const [saving, setSaving] = useState(false)

  const cargar = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [pRes, ccRes, invRes, eqRes, otRes, scRes, sciRes, cotRes, cotiRes, ocRes, ociRes, recRes, chRes] =
        await Promise.all([
          supabase.from('proveedor').select('*').order('razon_social', { ascending: true }),
          supabase.from('centro_costo').select('*').order('codigo', { ascending: true }),
          supabase.from('vista_inventario').select('id, codigo, nombre, unidad_medida, stock_actual, precio_compra, moneda_compra').order('codigo', { ascending: true }),
          supabase.from('equipo').select('id, nombre, area').order('nombre', { ascending: true }),
          supabase.from('orden_trabajo').select('id, codigo_ot, numero_ot, titulo').order('created_at', { ascending: false }).limit(200),
          supabase.from('solicitud_compra').select('*').order('created_at', { ascending: false }),
          supabase.from('solicitud_compra_item').select('*').order('created_at', { ascending: true }),
          supabase.from('cotizacion_compra').select('*').order('fecha_cotizacion', { ascending: false }),
          supabase.from('cotizacion_compra_item').select('*').order('created_at', { ascending: true }),
          supabase.from('orden_compra').select('*').order('created_at', { ascending: false }),
          supabase.from('orden_compra_item').select('*').order('created_at', { ascending: true }),
          supabase.from('orden_compra_recepcion').select('*').order('created_at', { ascending: false }),
          supabase.from('compra_repuesto').select('*').order('fecha_compra', { ascending: false }).limit(200),
        ])
      if (scRes.error) throw scRes.error
      setProveedores(pRes.data || [])
      setCentrosCosto(ccRes.data || [])
      setRepuestosInv(invRes.data || [])
      setEquipos(eqRes.data || [])
      setOrdenesTrabajo(otRes.data || [])
      setSolicitudes(scRes.data || [])
      setSolicitudItems(sciRes.data || [])
      setCotizaciones(cotRes.data || [])
      setCotizacionItems(cotiRes.data || [])
      setOrdenesCompra(ocRes.data || [])
      setOcItems(ociRes.data || [])
      setRecepciones(recRes.data || [])
      setComprasHist(chRes.data || [])
      setCompareScId((prev) => prev || scRes.data?.[0]?.id || '')
      setRecOcId((prev) => prev || ocRes.data?.[0]?.id || '')
    } catch (err) {
      setError(err.message || 'No se pudo cargar el módulo de Compras.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const provMap = useMemo(() => Object.fromEntries(proveedores.map((p) => [p.id, p])), [proveedores])
  const ccMap = useMemo(() => Object.fromEntries(centrosCosto.map((c) => [c.id, c])), [centrosCosto])
  const repMap = useMemo(() => Object.fromEntries(repuestosInv.map((r) => [r.id, r])), [repuestosInv])
  const eqMap = useMemo(() => Object.fromEntries(equipos.map((e) => [e.id, e])), [equipos])
  const otMap = useMemo(() => Object.fromEntries(ordenesTrabajo.map((o) => [o.id, o])), [ordenesTrabajo])
  const scMap = useMemo(() => Object.fromEntries(solicitudes.map((s) => [s.id, s])), [solicitudes])
  const cotMap = useMemo(() => Object.fromEntries(cotizaciones.map((c) => [c.id, c])), [cotizaciones])

  const itemsBySc = useMemo(() => {
    const m = {}
    for (const it of solicitudItems) {
      if (!m[it.solicitud_id]) m[it.solicitud_id] = []
      m[it.solicitud_id].push(it)
    }
    return m
  }, [solicitudItems])

  const itemsByCot = useMemo(() => {
    const m = {}
    for (const it of cotizacionItems) {
      if (!m[it.cotizacion_id]) m[it.cotizacion_id] = []
      m[it.cotizacion_id].push(it)
    }
    return m
  }, [cotizacionItems])

  const itemsByOc = useMemo(() => {
    const m = {}
    for (const it of ocItems) {
      if (!m[it.orden_compra_id]) m[it.orden_compra_id] = []
      m[it.orden_compra_id].push(it)
    }
    return m
  }, [ocItems])

  const calcSub = (it) => Math.max(0, (Number(it.cantidad) || 0) * (Number(it.precio_unitario) || 0) - (Number(it.descuento) || 0))

  // ------------------ 1. SOLICITUDES DE COMPRA ------------------
  const handleSaveSc = async (e) => {
    e.preventDefault()
    if (!canOperate) return
    setError('')
    setAviso('')
    if (!scForm.justificacion.trim()) {
      setError('La justificación de compra es obligatoria.')
      return
    }
    const validItems = scItemsForm.filter((it) => it.descripcion.trim() && Number(it.cantidad) > 0)
    if (validItems.length === 0) {
      setError('Agrega al menos un repuesto o servicio requerido.')
      return
    }
    setSaving(true)
    try {
      const { data: scIns, error: sErr } = await supabase
        .from('solicitud_compra')
        .insert({
          codigo: '',
          fecha_solicitud: scForm.fecha_solicitud || todayISO(),
          solicitante_nombre: userInfo.name || user?.email || 'Usuario',
          centro_costo_id: scForm.centro_costo_id || null,
          equipo_id: scForm.equipo_id || null,
          orden_trabajo_id: scForm.orden_trabajo_id || null,
          prioridad: scForm.prioridad,
          justificacion: scForm.justificacion.trim(),
          fecha_requerida: scForm.fecha_requerida || null,
          observaciones: scForm.observaciones.trim() || null,
          adjuntos: scForm.adjuntos || [],
          estado: !isAdmin && ['Aprobada', 'Rechazada', 'Convertida en orden de compra'].includes(scForm.estado)
            ? 'Pendiente de aprobación'
            : scForm.estado,
        })
        .select('*')
        .single()
      if (sErr) throw sErr

      const payloadItems = validItems.map((it) => ({
        solicitud_id: scIns.id,
        repuesto_id: it.repuesto_id || null,
        codigo_repuesto: it.codigo_repuesto || null,
        descripcion: it.descripcion.trim(),
        cantidad: Number(it.cantidad),
        unidad_medida: it.unidad_medida || 'UND',
        stock_disponible_referencia: it.stock_disponible_referencia ?? null,
        observaciones: it.observaciones?.trim() || null,
      }))
      const { error: iErr } = await supabase.from('solicitud_compra_item').insert(payloadItems)
      if (iErr) throw iErr

      setAviso(`Solicitud de compra ${scIns.codigo} creada correctamente.`)
      setShowScForm(false)
      setScForm({
        fecha_solicitud: todayISO(),
        centro_costo_id: '',
        equipo_id: '',
        orden_trabajo_id: '',
        prioridad: 'Media',
        justificacion: '',
        fecha_requerida: '',
        observaciones: '',
        estado: 'Pendiente de cotización',
        adjuntos: [],
      })
      setScItemsForm([emptyScItem()])
      await cargar()
    } catch (err) {
      setError(err.message || 'No se pudo guardar la solicitud de compra.')
    } finally {
      setSaving(false)
    }
  }

  const handleUpdateScEstado = async (scId, nuevoEstado) => {
    setError('')
    setAviso('')
    const patch = { estado: nuevoEstado }
    if (isAdmin && nuevoEstado === 'Aprobada') {
      patch.aprobado_por_nombre = userInfo.name || 'Administrador'
      patch.fecha_aprobacion = new Date().toISOString()
    }
    const { error: uErr } = await supabase.from('solicitud_compra').update(patch).eq('id', scId)
    if (uErr) {
      setError(uErr.message)
      return
    }
    setAviso(`Estado de solicitud actualizado a "${nuevoEstado}".`)
    await cargar()
  }

  // ------------------ 2. COTIZACIONES ------------------
  const openCotForSolicitud = (scId) => {
    const sItems = itemsBySc[scId] || []
    setCotForm((prev) => ({ ...prev, solicitud_compra_id: scId }))
    setCotItemsForm(
      sItems.length > 0
        ? sItems.map((it) => ({
            repuesto_id: it.repuesto_id || '',
            codigo_repuesto: it.codigo_repuesto || '',
            descripcion: it.descripcion || '',
            cantidad: Number(it.cantidad) || 1,
            unidad_medida: it.unidad_medida || 'UND',
            precio_unitario: 0,
            descuento: 0,
          }))
        : [emptyCotItem()]
    )
    setTab('cotizaciones')
    setShowCotForm(true)
  }

  const handleSaveCot = async (e) => {
    e.preventDefault()
    if (!canOperate) return
    setError('')
    setAviso('')
    if (!cotForm.solicitud_compra_id || !cotForm.proveedor_id || !cotForm.numero_cotizacion.trim()) {
      setError('Solicitud de compra, proveedor y número de cotización son obligatorios.')
      return
    }
    const validItems = cotItemsForm.filter((it) => it.descripcion.trim() && Number(it.cantidad) > 0)
    if (validItems.length === 0) {
      setError('Agrega al menos un ítem cotizado.')
      return
    }
    const neto = validItems.reduce((acc, it) => acc + calcSub(it), 0)
    const descTot = validItems.reduce((acc, it) => acc + (Number(it.descuento) || 0), 0)
    const iva = cotForm.moneda === 'CLP' ? Math.round(neto * 0.19) : 0
    const total = neto + iva

    setSaving(true)
    try {
      const { data: cotIns, error: cErr } = await supabase
        .from('cotizacion_compra')
        .insert({
          solicitud_compra_id: cotForm.solicitud_compra_id,
          proveedor_id: cotForm.proveedor_id,
          numero_cotizacion: cotForm.numero_cotizacion.trim(),
          fecha_cotizacion: cotForm.fecha_cotizacion || todayISO(),
          vigencia_hasta: cotForm.vigencia_hasta || null,
          moneda: cotForm.moneda,
          valor_neto: neto,
          descuentos: descTot,
          impuestos: iva,
          valor_total: total,
          plazo_entrega_dias: cotForm.plazo_entrega_dias ? Number(cotForm.plazo_entrega_dias) : null,
          plazo_entrega_texto: cotForm.plazo_entrega_texto.trim() || null,
          condiciones_pago: cotForm.condiciones_pago.trim() || null,
          garantia: cotForm.garantia.trim() || null,
          disponibilidad: cotForm.disponibilidad.trim() || null,
          compatibilidad_tecnica: cotForm.compatibilidad_tecnica.trim() || null,
          adjunto_nombre: cotForm.adjunto_nombre || null,
          adjunto_data: cotForm.adjunto_data || null,
          observaciones: cotForm.observaciones.trim() || null,
          registrado_por_nombre: userInfo.name || user?.email || 'Usuario',
        })
        .select('*')
        .single()
      if (cErr) throw cErr

      const itemsPayload = validItems.map((it) => ({
        cotizacion_id: cotIns.id,
        repuesto_id: it.repuesto_id || null,
        codigo_repuesto: it.codigo_repuesto || null,
        descripcion: it.descripcion.trim(),
        cantidad: Number(it.cantidad),
        unidad_medida: it.unidad_medida || 'UND',
        precio_unitario: Number(it.precio_unitario) || 0,
        descuento: Number(it.descuento) || 0,
        subtotal: calcSub(it),
      }))
      const { error: ciErr } = await supabase.from('cotizacion_compra_item').insert(itemsPayload)
      if (ciErr) throw ciErr

      setAviso(`Cotización ${cotIns.numero_cotizacion} registrada correctamente.`)
      setShowCotForm(false)
      setCompareScId(cotForm.solicitud_compra_id)
      await cargar()
    } catch (err) {
      setError(err.message || 'No se pudo registrar la cotización.')
    } finally {
      setSaving(false)
    }
  }

  const handleSeleccionarCotizacion = async (cot) => {
    if (!isAdmin) return
    setError('')
    setAviso('')
    // Desmarcar otras de la misma solicitud y marcar esta
    await supabase.from('cotizacion_compra').update({ es_seleccionada: false }).eq('solicitud_compra_id', cot.solicitud_compra_id)
    const { error: uErr } = await supabase
      .from('cotizacion_compra')
      .update({ es_seleccionada: true, seleccionada_at: new Date().toISOString() })
      .eq('id', cot.id)
    if (uErr) {
      setError(uErr.message)
      return
    }
    setAviso(`Cotización ${cot.numero_cotizacion} seleccionada por jefatura. Ya puedes generar la Orden de Compra.`)
    await cargar()
  }

  // ------------------ 3. ÓRDENES DE COMPRA V1 ------------------
  const openOcFromCotizacion = (cot) => {
    const sc = scMap[cot.solicitud_compra_id]
    const cItems = itemsByCot[cot.id] || []
    setEditingOcId(null)
    setOcForm({
      fecha_emision: todayISO(),
      proveedor_id: cot.proveedor_id,
      solicitud_compra_id: cot.solicitud_compra_id || '',
      cotizacion_id: cot.id,
      centro_costo_id: sc?.centro_costo_id || '',
      equipo_id: sc?.equipo_id || '',
      orden_trabajo_id: sc?.orden_trabajo_id || '',
      solicitante_nombre: sc?.solicitante_nombre || userInfo.name || 'Mantenimiento',
      condicion_pago: cot.condiciones_pago || provMap[cot.proveedor_id]?.condiciones_pago || '',
      fecha_entrega_requerida: sc?.fecha_requerida || '',
      fecha_comprometida: '',
      direccion_entrega: 'Planta AGUACOL — Departamento de Mantenimiento',
      moneda: cot.moneda || 'CLP',
      observaciones: cot.observaciones || '',
      estado: 'Borrador',
    })
    setOcItemsForm(
      cItems.length > 0
        ? cItems.map((it) => ({
            repuesto_id: it.repuesto_id || '',
            codigo_repuesto: it.codigo_repuesto || '',
            descripcion: it.descripcion || '',
            cantidad: Number(it.cantidad) || 1,
            unidad_medida: it.unidad_medida || 'UND',
            precio_unitario: Number(it.precio_unitario) || 0,
            descuento: Number(it.descuento) || 0,
          }))
        : [emptyOcItem()]
    )
    setTab('oc')
    setShowOcForm(true)
  }

  const openEditOc = (oc) => {
    if (!isAdmin && !['Borrador', 'Pendiente de aprobación'].includes(oc.estado)) {
      setError('Solo los borradores pueden ser editados por el rol practicante.')
      return
    }
    setEditingOcId(oc.id)
    setOcForm({
      fecha_emision: oc.fecha_emision || todayISO(),
      proveedor_id: oc.proveedor_id || '',
      solicitud_compra_id: oc.solicitud_compra_id || '',
      cotizacion_id: oc.cotizacion_id || '',
      centro_costo_id: oc.centro_costo_id || '',
      equipo_id: oc.equipo_id || '',
      orden_trabajo_id: oc.orden_trabajo_id || '',
      solicitante_nombre: oc.solicitante_nombre || userInfo.name || 'Mantenimiento',
      condicion_pago: oc.condicion_pago || '',
      fecha_entrega_requerida: oc.fecha_entrega_requerida || '',
      fecha_comprometida: oc.fecha_comprometida || '',
      direccion_entrega: oc.direccion_entrega || 'Planta AGUACOL — Departamento de Mantenimiento',
      moneda: oc.moneda || 'CLP',
      observaciones: oc.observaciones || '',
      estado: oc.estado || 'Borrador',
    })
    const existing = itemsByOc[oc.id] || []
    setOcItemsForm(
      existing.length > 0
        ? existing.map((it) => ({
            repuesto_id: it.repuesto_id || '',
            codigo_repuesto: it.codigo_repuesto || '',
            descripcion: it.descripcion || '',
            cantidad: Number(it.cantidad) || 1,
            unidad_medida: it.unidad_medida || 'UND',
            precio_unitario: Number(it.precio_unitario) || 0,
            descuento: Number(it.descuento) || 0,
          }))
        : [emptyOcItem()]
    )
    setShowOcForm(true)
  }

  const handleSaveOc = async (e) => {
    e.preventDefault()
    if (!canOperate) return
    setError('')
    setAviso('')
    if (!ocForm.proveedor_id) {
      setError('Debes seleccionar un proveedor para la Orden de Compra.')
      return
    }
    const validItems = ocItemsForm.filter((it) => it.descripcion.trim() && Number(it.cantidad) > 0)
    if (validItems.length === 0) {
      setError('Agrega al menos un ítem a la Orden de Compra.')
      return
    }
    const neto = validItems.reduce((acc, it) => acc + calcSub(it), 0)
    const descTot = validItems.reduce((acc, it) => acc + (Number(it.descuento) || 0), 0)
    const iva = ocForm.moneda === 'CLP' ? Math.round(neto * 0.19) : 0
    const total = neto + iva
    const estadoSeguro = !isAdmin && !['Borrador', 'Pendiente de aprobación'].includes(ocForm.estado) ? 'Borrador' : ocForm.estado

    setSaving(true)
    try {
      const payload = {
        fecha_emision: ocForm.fecha_emision || todayISO(),
        proveedor_id: ocForm.proveedor_id,
        solicitud_compra_id: ocForm.solicitud_compra_id || null,
        cotizacion_id: ocForm.cotizacion_id || null,
        centro_costo_id: ocForm.centro_costo_id || null,
        equipo_id: ocForm.equipo_id || null,
        orden_trabajo_id: ocForm.orden_trabajo_id || null,
        solicitante_nombre: ocForm.solicitante_nombre.trim() || userInfo.name || 'Mantenimiento',
        condicion_pago: ocForm.condicion_pago.trim() || null,
        fecha_entrega_requerida: ocForm.fecha_entrega_requerida || null,
        fecha_comprometida: ocForm.fecha_comprometida || null,
        direccion_entrega: ocForm.direccion_entrega.trim() || 'Planta AGUACOL — Departamento de Mantenimiento',
        moneda: ocForm.moneda,
        valor_neto: neto,
        descuentos: descTot,
        impuestos: iva,
        valor_total: total,
        observaciones: ocForm.observaciones.trim() || null,
        estado: estadoSeguro,
        creado_por_nombre: userInfo.name || user?.email || 'Usuario',
      }

      let ocId = editingOcId
      let ocCode = ''
      if (editingOcId) {
        const { data: upd, error: uErr } = await supabase.from('orden_compra').update(payload).eq('id', editingOcId).select('id, codigo').single()
        if (uErr) throw uErr
        ocCode = upd.codigo
        const { error: dErr } = await supabase.from('orden_compra_item').delete().eq('orden_compra_id', editingOcId)
        if (dErr) throw dErr
      } else {
        const { data: ins, error: iErr } = await supabase.from('orden_compra').insert({ ...payload, codigo: '' }).select('id, codigo').single()
        if (iErr) throw iErr
        ocId = ins.id
        ocCode = ins.codigo
      }

      const itemsPayload = validItems.map((it) => ({
        orden_compra_id: ocId,
        repuesto_id: it.repuesto_id || null,
        codigo_repuesto: it.codigo_repuesto || null,
        descripcion: it.descripcion.trim(),
        cantidad: Number(it.cantidad),
        unidad_medida: it.unidad_medida || 'UND',
        precio_unitario: Number(it.precio_unitario) || 0,
        descuento: Number(it.descuento) || 0,
        subtotal: calcSub(it),
      }))
      const { error: iiErr } = await supabase.from('orden_compra_item').insert(itemsPayload)
      if (iiErr) throw iiErr

      setAviso(`Orden de compra ${ocCode} guardada en estado "${estadoSeguro}".`)
      setShowOcForm(false)
      setEditingOcId(null)
      await cargar()
    } catch (err) {
      setError(err.message || 'No se pudo guardar la orden de compra.')
    } finally {
      setSaving(false)
    }
  }

  const handleResolverOcAdmin = async (oc, nuevoEstado) => {
    if (!isAdmin) return
    setError('')
    setAviso('')
    const obs = window.prompt(`Observación opcional para pasar ${oc.codigo} a "${nuevoEstado}":`, '') ?? ''
    const { error: rpcErr } = await supabase.rpc('resolver_orden_compra', {
      p_oc_id: oc.id,
      p_nuevo_estado: nuevoEstado,
      p_observacion: obs || null,
    })
    if (rpcErr) {
      setError(rpcErr.message)
      return
    }
    setAviso(`Orden de compra ${oc.codigo} actualizada a "${nuevoEstado}".`)
    await cargar()
  }

  const handleEnviarAprobacion = async (oc) => {
    if (!canOperate) return
    setError('')
    setAviso('')
    const { error: uErr } = await supabase.from('orden_compra').update({ estado: 'Pendiente de aprobación' }).eq('id', oc.id)
    if (uErr) {
      setError(uErr.message)
      return
    }
    setAviso(`Borrador ${oc.codigo} enviado a revisión y aprobación de jefatura.`)
    await cargar()
  }

  // ------------------ 4. SEGUIMIENTO Y RECEPCIÓN ------------------
  const handleRegistrarRecepcion = async (e) => {
    e.preventDefault()
    if (!canOperate || !recOcId) return
    setError('')
    setAviso('')
    const qtyRec = Number(recForm.cantidad_recibida)
    if (!Number.isFinite(qtyRec) || qtyRec < 0) {
      setError('Indica una cantidad recibida válida.')
      return
    }
    const item = (itemsByOc[recOcId] || []).find((i) => i.id === recForm.orden_compra_item_id) || null
    const cantSol = item ? Number(item.cantidad) : 0
    const diff = cantSol ? qtyRec - cantSol : 0
    setSaving(true)
    try {
      const { error: iErr } = await supabase.from('orden_compra_recepcion').insert({
        orden_compra_id: recOcId,
        orden_compra_item_id: item?.id || null,
        repuesto_id: item?.repuesto_id || null,
        fecha_comprometida: recForm.fecha_comprometida || null,
        fecha_recepcion: recForm.fecha_recepcion || todayISO(),
        cantidad_solicitada: cantSol,
        cantidad_recibida: qtyRec,
        diferencia: diff,
        documento_respaldo: recForm.documento_respaldo.trim() || null,
        adjunto_nombre: recForm.adjunto_nombre || null,
        adjunto_data: recForm.adjunto_data || null,
        observaciones: recForm.observaciones.trim() || null,
        registrado_por_nombre: userInfo.name || user?.email || 'Usuario',
      })
      if (iErr) throw iErr
      setAviso('Recepción registrada en seguimiento. El ingreso físico a bodega/stock queda pendiente de autorización de jefatura.')
      setRecForm({
        orden_compra_item_id: '',
        fecha_comprometida: '',
        fecha_recepcion: todayISO(),
        cantidad_recibida: '',
        documento_respaldo: '',
        adjunto_nombre: '',
        adjunto_data: '',
        observaciones: '',
      })
      await cargar()
    } catch (err) {
      setError(err.message || 'No se pudo registrar la recepción.')
    } finally {
      setSaving(false)
    }
  }

  const handleAutorizarBodegaAdmin = async (rec) => {
    if (!isAdmin) return
    setError('')
    setAviso('')
    const { error: rpcErr } = await supabase.rpc('autorizar_recepcion_oc_bodega', {
      p_recepcion_id: rec.id,
    })
    if (rpcErr) {
      setError(rpcErr.message)
      return
    }
    setAviso('Recepción autorizada e ingresada al kardex de bodega (con prevención de duplicados).')
    await cargar()
  }

  const cotizacionesComparar = useMemo(
    () => cotizaciones.filter((c) => c.solicitud_compra_id === compareScId),
    [cotizaciones, compareScId]
  )

  return (
    <div className="cp-root">
      <div className="cp-heading">
        <div>
          <h1>Gestión de Compras de Mantenimiento</h1>
          <p>
            Ciclo completo: Solicitudes de compra → Cotizaciones → Comparador → Orden de Compra V1 (PDF) → Seguimiento y Recepción → Historial real.
          </p>
        </div>
        <div className="cp-actions">
          {onNavigate && (
            <>
              <button type="button" className="cp-button cp-secondary" onClick={() => onNavigate('proveedores')}>
                Proveedores
              </button>
              <button type="button" className="cp-button cp-secondary" onClick={() => onNavigate('facturas-mantenimiento')}>
                Facturas
              </button>
            </>
          )}
        </div>
      </div>

      {!isAdmin && canOperate && (
        <div className="cp-alert cp-info">
          <strong>Perfil Practicante de Compras:</strong> Puedes crear solicitudes, registrar/comparar cotizaciones, preparar <strong>borradores de Órdenes de Compra</strong> y registrar seguimientos. La aprobación oficial de OC, selección definitiva de proveedor y el ingreso autorizado a stock corresponden exclusivamente a jefatura (Álvaro Carrasco).
        </div>
      )}

      <div className="cp-tabs" style={{ marginBottom: '1rem' }}>
        <button type="button" className={tab === 'solicitudes' ? 'on' : ''} onClick={() => setTab('solicitudes')}>
          1. Solicitudes ({solicitudes.length})
        </button>
        <button type="button" className={tab === 'cotizaciones' ? 'on' : ''} onClick={() => setTab('cotizaciones')}>
          2. Cotizaciones ({cotizaciones.length})
        </button>
        <button type="button" className={tab === 'comparar' ? 'on' : ''} onClick={() => setTab('comparar')}>
          3. Comparador
        </button>
        <button type="button" className={tab === 'oc' ? 'on' : ''} onClick={() => setTab('oc')}>
          4. Órdenes de compra V1 ({ordenesCompra.length})
        </button>
        <button type="button" className={tab === 'seguimiento' ? 'on' : ''} onClick={() => setTab('seguimiento')}>
          5. Seguimiento y recepción ({recepciones.length})
        </button>
        <button type="button" className={tab === 'historial' ? 'on' : ''} onClick={() => setTab('historial')}>
          6. Historial real
        </button>
      </div>

      {aviso && <div className="cp-alert cp-alert-ok">{aviso}</div>}
      {error && <div className="cp-alert cp-alert-error">{error}</div>}

      {loading ? (
        <div className="cp-panel">Cargando ciclo de compras…</div>
      ) : (
        <>
          {/* ==================== TAB 1: SOLICITUDES DE COMPRA ==================== */}
          {tab === 'solicitudes' && (
            <section className="cp-panel">
              <div className="cp-header-line">
                <div>
                  <h2>Solicitudes de compra</h2>
                  <p className="cp-muted">Verifica existencias de inventario en tiempo real antes de solicitar compras.</p>
                </div>
                {canOperate && (
                  <button type="button" className="cp-button cp-primary" onClick={() => setShowScForm((v) => !v)}>
                    {showScForm ? 'Cerrar formulario' : '+ Nueva solicitud de compra'}
                  </button>
                )}
              </div>

              {showScForm && canOperate && (
                <form className="cp-new-vendor" onSubmit={handleSaveSc}>
                  <div className="cp-grid-4">
                    <label className="cp-field">
                      <span>Fecha solicitud</span>
                      <input type="date" value={scForm.fecha_solicitud} onChange={(e) => setScForm({ ...scForm, fecha_solicitud: e.target.value })} />
                    </label>
                    <label className="cp-field">
                      <span>Centro de costo</span>
                      <select value={scForm.centro_costo_id} onChange={(e) => setScForm({ ...scForm, centro_costo_id: e.target.value })}>
                        <option value="">Seleccionar CC...</option>
                        {centrosCosto.filter((c) => c.estado === 'Activo').map((c) => (
                          <option key={c.id} value={c.id}>{c.codigo} — {c.nombre}</option>
                        ))}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>Prioridad</span>
                      <select value={scForm.prioridad} onChange={(e) => setScForm({ ...scForm, prioridad: e.target.value })}>
                        {PRIORIDADES_COMPRA.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>Fecha requerida</span>
                      <input type="date" value={scForm.fecha_requerida} onChange={(e) => setScForm({ ...scForm, fecha_requerida: e.target.value })} />
                    </label>
                  </div>

                  <div className="cp-grid-3">
                    <label className="cp-field">
                      <span>Equipo asociado (opcional)</span>
                      <select value={scForm.equipo_id} onChange={(e) => setScForm({ ...scForm, equipo_id: e.target.value })}>
                        <option value="">Sin equipo específico</option>
                        {equipos.map((eq) => <option key={eq.id} value={eq.id}>{eq.nombre}</option>)}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>OT asociada (opcional)</span>
                      <select value={scForm.orden_trabajo_id} onChange={(e) => setScForm({ ...scForm, orden_trabajo_id: e.target.value })}>
                        <option value="">Sin OT asociada</option>
                        {ordenesTrabajo.map((ot) => (
                          <option key={ot.id} value={ot.id}>{ot.codigo_ot || `OT-${ot.numero_ot}`} — {String(ot.titulo || '').slice(0, 35)}</option>
                        ))}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>Estado inicial</span>
                      <select value={scForm.estado} onChange={(e) => setScForm({ ...scForm, estado: e.target.value })}>
                        {ESTADOS_SOLICITUD_COMPRA.filter((st) => isAdmin || !['Aprobada', 'Rechazada', 'Convertida en orden de compra'].includes(st)).map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="cp-field">
                    <span>Justificación de compra *</span>
                    <textarea rows={2} value={scForm.justificacion} onChange={(e) => setScForm({ ...scForm, justificacion: e.target.value })} required placeholder="Motivo técnico u operacional del requerimiento..." />
                  </label>

                  <div className="cp-grid-2">
                    <label className="cp-field">
                      <span>Observaciones</span>
                      <input value={scForm.observaciones} onChange={(e) => setScForm({ ...scForm, observaciones: e.target.value })} />
                    </label>
                    <label className="cp-field">
                      <span>Adjuntar respaldo (≤ 5 MB)</span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx"
                        onChange={async (e) => {
                          const file = e.target.files?.[0]
                          if (!file) return
                          try {
                            const att = await readAttachmentFile(file, 5)
                            if (att) setScForm((prev) => ({ ...prev, adjuntos: [...(prev.adjuntos || []), att] }))
                          } catch (err) { setError(err.message) }
                          e.target.value = ''
                        }}
                      />
                    </label>
                  </div>

                  <div className="cp-header-line" style={{ marginBottom: 0 }}>
                    <h3>Repuestos / servicios requeridos (con stock actual de inventario)</h3>
                    <button type="button" className="cp-button cp-secondary cp-small" onClick={() => setScItemsForm((p) => [...p, emptyScItem()])}>
                      + Agregar línea
                    </button>
                  </div>
                  {scItemsForm.map((it, idx) => (
                    <div key={idx} className="cp-item-box">
                      <div className="cp-grid-4">
                        <label className="cp-field">
                          <span>Repuesto maestro (ver stock)</span>
                          <select
                            value={it.repuesto_id}
                            onChange={(e) => {
                              const r = repMap[e.target.value]
                              setScItemsForm((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? {
                                        ...row,
                                        repuesto_id: e.target.value,
                                        codigo_repuesto: r?.codigo || '',
                                        descripcion: r ? r.nombre : row.descripcion,
                                        unidad_medida: r?.unidad_medida || row.unidad_medida,
                                        stock_disponible_referencia: r ? Number(r.stock_actual) : null,
                                      }
                                    : row
                                )
                              )
                            }}
                          >
                            <option value="">Ítem libre / servicio</option>
                            {repuestosInv.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.codigo} — {r.nombre} [Stock: {r.stock_actual}]
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="cp-field">
                          <span>Descripción requerida *</span>
                          <input
                            value={it.descripcion}
                            onChange={(e) => setScItemsForm((prev) => prev.map((r, i) => (i === idx ? { ...r, descripcion: e.target.value } : r)))}
                            required
                          />
                        </label>
                        <label className="cp-field">
                          <span>Cantidad *</span>
                          <input
                            type="number"
                            step="any"
                            min="0.001"
                            value={it.cantidad}
                            onChange={(e) => setScItemsForm((prev) => prev.map((r, i) => (i === idx ? { ...r, cantidad: e.target.value } : r)))}
                            required
                          />
                        </label>
                        <label className="cp-field">
                          <span>Unidad {it.stock_disponible_referencia != null ? `(Stock actual: ${it.stock_disponible_referencia})` : ''}</span>
                          <select
                            value={it.unidad_medida}
                            onChange={(e) => setScItemsForm((prev) => prev.map((r, i) => (i === idx ? { ...r, unidad_medida: e.target.value } : r)))}
                          >
                            {UNIDADES_MEDIDA.map((u) => <option key={u} value={u}>{u}</option>)}
                          </select>
                        </label>
                      </div>
                    </div>
                  ))}
                  <div className="cp-actions">
                    <button type="submit" className="cp-button cp-primary" disabled={saving}>
                      {saving ? 'Guardando…' : 'Crear solicitud de compra'}
                    </button>
                  </div>
                </form>
              )}

              {solicitudes.length === 0 ? (
                <p className="cp-muted">Aún no hay solicitudes de compra registradas.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {solicitudes.map((sc) => {
                    const sItems = itemsBySc[sc.id] || []
                    const sCots = cotizaciones.filter((c) => c.solicitud_compra_id === sc.id)
                    return (
                      <div key={sc.id} className="cp-item-box">
                        <div className="cp-header-line" style={{ marginBottom: 0 }}>
                          <div>
                            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.25rem' }}>
                              <strong style={{ color: '#7dd3fc' }}>{sc.codigo}</strong>
                              <span className={`cp-badge cp-badge-${badgeToneForStatus(sc.estado)}`}>{sc.estado}</span>
                              <span className="cp-badge cp-badge-info">Prioridad: {sc.prioridad}</span>
                              {sc.centro_costo_id && <span className="cp-badge cp-badge-info">{ccMap[sc.centro_costo_id]?.codigo} · {ccMap[sc.centro_costo_id]?.nombre}</span>}
                            </div>
                            <p style={{ margin: '0.2rem 0', fontSize: '0.9rem' }}>{sc.justificacion}</p>
                            <small className="cp-muted">
                              Fecha: {formatDateCL(sc.fecha_solicitud)} · Solicitante: {sc.solicitante_nombre}
                              {sc.fecha_requerida ? ` · Requerida: ${formatDateCL(sc.fecha_requerida)}` : ''}
                              {sc.equipo_id ? ` · Equipo: ${eqMap[sc.equipo_id]?.nombre || ''}` : ''}
                              {sc.orden_trabajo_id ? ` · OT: ${otMap[sc.orden_trabajo_id]?.codigo_ot || ''}` : ''}
                              {` · ${sItems.length} ítem(s) · ${sCots.length} cotización(es)`}
                            </small>
                          </div>
                          <div className="cp-actions">
                            {canOperate && (
                              <button type="button" className="cp-button cp-secondary cp-small" onClick={() => openCotForSolicitud(sc.id)}>
                                + Cotizar
                              </button>
                            )}
                            {sCots.length > 0 && (
                              <button
                                type="button"
                                className="cp-button cp-secondary cp-small"
                                onClick={() => {
                                  setCompareScId(sc.id)
                                  setTab('comparar')
                                }}
                              >
                                Comparar ({sCots.length})
                              </button>
                            )}
                            {isAdmin && sc.estado !== 'Aprobada' && sc.estado !== 'Convertida en orden de compra' && (
                              <button type="button" className="cp-button cp-success-btn cp-small" onClick={() => handleUpdateScEstado(sc.id, 'Aprobada')}>
                                ✓ Aprobar SC
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          {/* ==================== TAB 2: COTIZACIONES ==================== */}
          {tab === 'cotizaciones' && (
            <section className="cp-panel">
              <div className="cp-header-line">
                <div>
                  <h2>Cotizaciones de proveedores</h2>
                  <p className="cp-muted">Registra múltiples ofertas asociadas a una misma solicitud de compra.</p>
                </div>
                {canOperate && (
                  <button type="button" className="cp-button cp-primary" onClick={() => setShowCotForm((v) => !v)}>
                    {showCotForm ? 'Cerrar formulario' : '+ Registrar cotización'}
                  </button>
                )}
              </div>

              {showCotForm && canOperate && (
                <form className="cp-new-vendor" onSubmit={handleSaveCot}>
                  <div className="cp-grid-4">
                    <label className="cp-field">
                      <span>Solicitud de compra *</span>
                      <select value={cotForm.solicitud_compra_id} onChange={(e) => setCotForm({ ...cotForm, solicitud_compra_id: e.target.value })} required>
                        <option value="">Seleccionar SC...</option>
                        {solicitudes.map((s) => <option key={s.id} value={s.id}>{s.codigo} — {s.justificacion.slice(0, 35)}</option>)}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>Proveedor *</span>
                      <select value={cotForm.proveedor_id} onChange={(e) => setCotForm({ ...cotForm, proveedor_id: e.target.value })} required>
                        <option value="">Seleccionar proveedor...</option>
                        {proveedores.map((p) => <option key={p.id} value={p.id}>{p.razon_social}</option>)}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>N.° Cotización *</span>
                      <input value={cotForm.numero_cotizacion} onChange={(e) => setCotForm({ ...cotForm, numero_cotizacion: e.target.value })} placeholder="Ej: COT-2026-441" required />
                    </label>
                    <label className="cp-field">
                      <span>Moneda</span>
                      <select value={cotForm.moneda} onChange={(e) => setCotForm({ ...cotForm, moneda: e.target.value })}>
                        {MONEDAS.map((m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </label>
                  </div>

                  <div className="cp-grid-4">
                    <label className="cp-field">
                      <span>Fecha cotización</span>
                      <input type="date" value={cotForm.fecha_cotizacion} onChange={(e) => setCotForm({ ...cotForm, fecha_cotizacion: e.target.value })} />
                    </label>
                    <label className="cp-field">
                      <span>Vigencia hasta</span>
                      <input type="date" value={cotForm.vigencia_hasta} onChange={(e) => setCotForm({ ...cotForm, vigencia_hasta: e.target.value })} />
                    </label>
                    <label className="cp-field">
                      <span>Plazo entrega (días)</span>
                      <input type="number" min="0" value={cotForm.plazo_entrega_dias} onChange={(e) => setCotForm({ ...cotForm, plazo_entrega_dias: e.target.value })} placeholder="Ej: 5" />
                    </label>
                    <label className="cp-field">
                      <span>Plazo entrega (texto)</span>
                      <input value={cotForm.plazo_entrega_texto} onChange={(e) => setCotForm({ ...cotForm, plazo_entrega_texto: e.target.value })} placeholder="Ej: 5 días hábiles" />
                    </label>
                  </div>

                  <div className="cp-grid-4">
                    <label className="cp-field">
                      <span>Condiciones de pago</span>
                      <input value={cotForm.condiciones_pago} onChange={(e) => setCotForm({ ...cotForm, condiciones_pago: e.target.value })} placeholder="Crédito 30 días" />
                    </label>
                    <label className="cp-field">
                      <span>Disponibilidad</span>
                      <input value={cotForm.disponibilidad} onChange={(e) => setCotForm({ ...cotForm, disponibilidad: e.target.value })} placeholder="En stock / Importación" />
                    </label>
                    <label className="cp-field">
                      <span>Compatibilidad técnica</span>
                      <input value={cotForm.compatibilidad_tecnica} onChange={(e) => setCotForm({ ...cotForm, compatibilidad_tecnica: e.target.value })} placeholder="Original / Equivalente verificado" />
                    </label>
                    <label className="cp-field">
                      <span>Garantía</span>
                      <input value={cotForm.garantia} onChange={(e) => setCotForm({ ...cotForm, garantia: e.target.value })} placeholder="6 meses / 1 año" />
                    </label>
                  </div>

                  <div className="cp-grid-2">
                    <label className="cp-field">
                      <span>Documento cotización PDF (≤ 5 MB)</span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        onChange={async (e) => {
                          const f = e.target.files?.[0]
                          if (!f) return
                          try {
                            const att = await readAttachmentFile(f, 5)
                            if (att) setCotForm((p) => ({ ...p, adjunto_nombre: att.nombre, adjunto_data: att.data }))
                          } catch (err) { setError(err.message) }
                          e.target.value = ''
                        }}
                      />
                    </label>
                    <label className="cp-field">
                      <span>Observaciones</span>
                      <input value={cotForm.observaciones} onChange={(e) => setCotForm({ ...cotForm, observaciones: e.target.value })} />
                    </label>
                  </div>

                  <div className="cp-header-line" style={{ marginBottom: 0 }}>
                    <h3>Ítems cotizados</h3>
                    <button type="button" className="cp-button cp-secondary cp-small" onClick={() => setCotItemsForm((p) => [...p, emptyCotItem()])}>
                      + Agregar ítem
                    </button>
                  </div>
                  {cotItemsForm.map((it, idx) => (
                    <div key={idx} className="cp-grid-4 cp-item-box">
                      <label className="cp-field">
                        <span>Descripción *</span>
                        <input value={it.descripcion} onChange={(e) => setCotItemsForm((p) => p.map((r, i) => (i === idx ? { ...r, descripcion: e.target.value } : r)))} required />
                      </label>
                      <label className="cp-field">
                        <span>Cantidad</span>
                        <input type="number" step="any" min="0.001" value={it.cantidad} onChange={(e) => setCotItemsForm((p) => p.map((r, i) => (i === idx ? { ...r, cantidad: e.target.value } : r)))} />
                      </label>
                      <label className="cp-field">
                        <span>Precio unitario *</span>
                        <input type="number" step="any" min="0" value={it.precio_unitario} onChange={(e) => setCotItemsForm((p) => p.map((r, i) => (i === idx ? { ...r, precio_unitario: e.target.value } : r)))} required />
                      </label>
                      <label className="cp-field">
                        <span>Descuento (Subtotal: {formatMoney(calcSub(it), cotForm.moneda)})</span>
                        <input type="number" step="any" min="0" value={it.descuento} onChange={(e) => setCotItemsForm((p) => p.map((r, i) => (i === idx ? { ...r, descuento: e.target.value } : r)))} />
                      </label>
                    </div>
                  ))}
                  <div className="cp-actions">
                    <button type="submit" className="cp-button cp-primary" disabled={saving}>
                      {saving ? 'Guardando…' : 'Guardar cotización'}
                    </button>
                  </div>
                </form>
              )}

              {cotizaciones.length === 0 ? (
                <p className="cp-muted">No hay cotizaciones registradas todavía.</p>
              ) : (
                <div className="cp-table-wrap">
                  <table className="cp-table">
                    <thead>
                      <tr>
                        <th>Solicitud</th>
                        <th>Proveedor</th>
                        <th>N.° Cotiz.</th>
                        <th>Fecha / Vigencia</th>
                        <th>Plazo / Pago</th>
                        <th>Total</th>
                        <th>Estado / Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cotizaciones.map((c) => (
                        <tr key={c.id}>
                          <th>{scMap[c.solicitud_compra_id]?.codigo || '—'}</th>
                          <td>{provMap[c.proveedor_id]?.razon_social || '—'}</td>
                          <td>{c.numero_cotizacion}</td>
                          <td>{formatDateCL(c.fecha_cotizacion)} <small>Vig: {formatDateCL(c.vigencia_hasta)}</small></td>
                          <td>{c.plazo_entrega_texto || (c.plazo_entrega_dias != null ? `${c.plazo_entrega_dias} días` : '—')} <small>{c.condiciones_pago || ''}</small></td>
                          <td><strong>{formatMoney(c.valor_total, c.moneda)}</strong></td>
                          <td>
                            <div className="cp-actions">
                              {c.es_seleccionada && <span className="cp-badge cp-badge-ok">✓ Seleccionada</span>}
                              {c.adjunto_data && (
                                <button type="button" className="cp-button cp-secondary cp-small" onClick={() => downloadBase64File(c.adjunto_nombre || 'cotizacion.pdf', c.adjunto_data)}>
                                  PDF
                                </button>
                              )}
                              {canOperate && (
                                <button type="button" className="cp-button cp-secondary cp-small" onClick={() => openOcFromCotizacion(c)}>
                                  Crear Borrador OC
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* ==================== TAB 3: COMPARADOR DE COTIZACIONES ==================== */}
          {tab === 'comparar' && (
            <section className="cp-panel">
              <div className="cp-header-line">
                <div>
                  <h2>Comparación de cotizaciones</h2>
                  <p className="cp-muted">Evalúa precio, disponibilidad, plazo de entrega, condiciones comerciales, compatibilidad técnica y garantía. La selección definitiva requiere autorización de jefatura.</p>
                </div>
                <select className="cp-input" style={{ maxWidth: 320, margin: 0 }} value={compareScId} onChange={(e) => setCompareScId(e.target.value)}>
                  <option value="">Seleccionar solicitud de compra...</option>
                  {solicitudes.map((s) => (
                    <option key={s.id} value={s.id}>{s.codigo} — {s.justificacion.slice(0, 42)}</option>
                  ))}
                </select>
              </div>

              {cotizacionesComparar.length === 0 ? (
                <p className="cp-muted">No hay cotizaciones registradas para la solicitud seleccionada.</p>
              ) : (
                <div className="cp-grid-3">
                  {cotizacionesComparar.map((c) => (
                    <div key={c.id} className="cp-item-box" style={{ borderColor: c.es_seleccionada ? '#10b981' : undefined }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                        <strong>{provMap[c.proveedor_id]?.razon_social || 'Proveedor'}</strong>
                        {c.es_seleccionada && <span className="cp-badge cp-badge-ok">✓ Ganadora</span>}
                      </div>
                      <small className="cp-muted">Cotización {c.numero_cotizacion} · Vigencia: {formatDateCL(c.vigencia_hasta)}</small>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#7dd3fc' }}>{formatMoney(c.valor_total, c.moneda)}</div>
                      <small className="cp-muted">Neto: {formatMoney(c.valor_neto, c.moneda)} · IVA: {formatMoney(c.impuestos, c.moneda)}</small>
                      <div style={{ fontSize: '0.83rem', display: 'flex', flexDirection: 'column', gap: '0.25rem', color: '#cbd5e1' }}>
                        <span><strong>Plazo entrega:</strong> {c.plazo_entrega_texto || (c.plazo_entrega_dias != null ? `${c.plazo_entrega_dias} días` : '—')}</span>
                        <span><strong>Disponibilidad:</strong> {c.disponibilidad || '—'}</span>
                        <span><strong>Cond. pago:</strong> {c.condiciones_pago || '—'}</span>
                        <span><strong>Compatibilidad:</strong> {c.compatibilidad_tecnica || '—'}</span>
                        <span><strong>Garantía:</strong> {c.garantia || '—'}</span>
                      </div>
                      <div className="cp-actions" style={{ marginTop: '0.4rem' }}>
                        {isAdmin && !c.es_seleccionada && (
                          <button type="button" className="cp-button cp-success-btn cp-small" onClick={() => handleSeleccionarCotizacion(c)}>
                            ✓ Seleccionar oferta (Jefatura)
                          </button>
                        )}
                        {canOperate && (
                          <button type="button" className="cp-button cp-secondary cp-small" onClick={() => openOcFromCotizacion(c)}>
                            Preparar Borrador OC
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ==================== TAB 4: ÓRDENES DE COMPRA V1 ==================== */}
          {tab === 'oc' && (
            <section className="cp-panel">
              <div className="cp-header-line">
                <div>
                  <h2>Órdenes de compra de mantenimiento V1</h2>
                  <p className="cp-muted">Formato corporativo AGUACOL con PDF exportable. Los borradores llevan marca visible «BORRADOR — NO AUTORIZADO» hasta aprobación de jefatura.</p>
                </div>
                {canOperate && (
                  <button
                    type="button"
                    className="cp-button cp-primary"
                    onClick={() => {
                      setEditingOcId(null)
                      setShowOcForm((v) => !v)
                    }}
                  >
                    {showOcForm ? 'Cerrar formulario' : '+ Nuevo borrador de OC'}
                  </button>
                )}
              </div>

              {showOcForm && canOperate && (
                <form className="cp-new-vendor" onSubmit={handleSaveOc}>
                  <div className="cp-grid-4">
                    <label className="cp-field">
                      <span>Proveedor *</span>
                      <select value={ocForm.proveedor_id} onChange={(e) => setOcForm({ ...ocForm, proveedor_id: e.target.value })} required>
                        <option value="">Seleccionar proveedor...</option>
                        {proveedores.map((p) => <option key={p.id} value={p.id}>{p.razon_social} ({p.rut_identificador})</option>)}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>Centro de costo</span>
                      <select value={ocForm.centro_costo_id} onChange={(e) => setOcForm({ ...ocForm, centro_costo_id: e.target.value })}>
                        <option value="">Seleccionar CC...</option>
                        {centrosCosto.filter((c) => c.estado === 'Activo').map((c) => <option key={c.id} value={c.id}>{c.codigo} — {c.nombre}</option>)}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>Fecha emisión</span>
                      <input type="date" value={ocForm.fecha_emision} onChange={(e) => setOcForm({ ...ocForm, fecha_emision: e.target.value })} />
                    </label>
                    <label className="cp-field">
                      <span>Moneda</span>
                      <select value={ocForm.moneda} onChange={(e) => setOcForm({ ...ocForm, moneda: e.target.value })}>
                        {MONEDAS.map((m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </label>
                  </div>

                  <div className="cp-grid-4">
                    <label className="cp-field">
                      <span>Solicitante</span>
                      <input value={ocForm.solicitante_nombre} onChange={(e) => setOcForm({ ...ocForm, solicitante_nombre: e.target.value })} />
                    </label>
                    <label className="cp-field">
                      <span>Condición de pago</span>
                      <input value={ocForm.condicion_pago} onChange={(e) => setOcForm({ ...ocForm, condicion_pago: e.target.value })} placeholder="Crédito 30 días" />
                    </label>
                    <label className="cp-field">
                      <span>Fecha entrega requerida</span>
                      <input type="date" value={ocForm.fecha_entrega_requerida} onChange={(e) => setOcForm({ ...ocForm, fecha_entrega_requerida: e.target.value })} />
                    </label>
                    <label className="cp-field">
                      <span>Estado inicial</span>
                      <select value={ocForm.estado} onChange={(e) => setOcForm({ ...ocForm, estado: e.target.value })}>
                        {ESTADOS_ORDEN_COMPRA.filter((st) => isAdmin || ['Borrador', 'Pendiente de aprobación'].includes(st)).map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="cp-grid-3">
                    <label className="cp-field">
                      <span>Dirección de entrega</span>
                      <input value={ocForm.direccion_entrega} onChange={(e) => setOcForm({ ...ocForm, direccion_entrega: e.target.value })} />
                    </label>
                    <label className="cp-field">
                      <span>Equipo asociado (opc.)</span>
                      <select value={ocForm.equipo_id} onChange={(e) => setOcForm({ ...ocForm, equipo_id: e.target.value })}>
                        <option value="">Sin equipo</option>
                        {equipos.map((eq) => <option key={eq.id} value={eq.id}>{eq.nombre}</option>)}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>OT asociada (opc.)</span>
                      <select value={ocForm.orden_trabajo_id} onChange={(e) => setOcForm({ ...ocForm, orden_trabajo_id: e.target.value })}>
                        <option value="">Sin OT</option>
                        {ordenesTrabajo.map((ot) => <option key={ot.id} value={ot.id}>{ot.codigo_ot || `OT-${ot.numero_ot}`}</option>)}
                      </select>
                    </label>
                  </div>

                  <label className="cp-field">
                    <span>Observaciones de la orden de compra</span>
                    <textarea rows={2} value={ocForm.observaciones} onChange={(e) => setOcForm({ ...ocForm, observaciones: e.target.value })} />
                  </label>

                  <div className="cp-header-line" style={{ marginBottom: 0 }}>
                    <h3>Detalle de la Orden de Compra</h3>
                    <button type="button" className="cp-button cp-secondary cp-small" onClick={() => setOcItemsForm((p) => [...p, emptyOcItem()])}>
                      + Agregar línea
                    </button>
                  </div>
                  {ocItemsForm.map((it, idx) => (
                    <div key={idx} className="cp-item-box">
                      <div className="cp-grid-4">
                        <label className="cp-field">
                          <span>Repuesto maestro (opc.)</span>
                          <select
                            value={it.repuesto_id}
                            onChange={(e) => {
                              const r = repMap[e.target.value]
                              setOcItemsForm((p) =>
                                p.map((row, i) =>
                                  i === idx
                                    ? {
                                        ...row,
                                        repuesto_id: e.target.value,
                                        codigo_repuesto: r?.codigo || '',
                                        descripcion: r ? r.nombre : row.descripcion,
                                        unidad_medida: r?.unidad_medida || row.unidad_medida,
                                      }
                                    : row
                                )
                              )
                            }}
                          >
                            <option value="">Ítem libre</option>
                            {repuestosInv.map((r) => <option key={r.id} value={r.id}>{r.codigo} — {r.nombre}</option>)}
                          </select>
                        </label>
                        <label className="cp-field">
                          <span>Descripción *</span>
                          <input value={it.descripcion} onChange={(e) => setOcItemsForm((p) => p.map((r, i) => (i === idx ? { ...r, descripcion: e.target.value } : r)))} required />
                        </label>
                        <label className="cp-field">
                          <span>Cantidad *</span>
                          <input type="number" step="any" min="0.001" value={it.cantidad} onChange={(e) => setOcItemsForm((p) => p.map((r, i) => (i === idx ? { ...r, cantidad: e.target.value } : r)))} required />
                        </label>
                        <label className="cp-field">
                          <span>Precio unitario real *</span>
                          <input type="number" step="any" min="0" value={it.precio_unitario} onChange={(e) => setOcItemsForm((p) => p.map((r, i) => (i === idx ? { ...r, precio_unitario: e.target.value } : r)))} required />
                        </label>
                      </div>
                    </div>
                  ))}
                  <div className="cp-actions">
                    <button type="submit" className="cp-button cp-primary" disabled={saving}>
                      {saving ? 'Guardando…' : editingOcId ? 'Guardar cambios de borrador' : 'Guardar Orden de Compra'}
                    </button>
                  </div>
                </form>
              )}

              {ordenesCompra.length === 0 ? (
                <p className="cp-muted">Aún no hay órdenes de compra registradas.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                  {ordenesCompra.map((oc) => {
                    const oItems = itemsByOc[oc.id] || []
                    const esBorrador = ['Borrador', 'Pendiente de aprobación'].includes(oc.estado)
                    return (
                      <div key={oc.id} className="cp-item-box">
                        <div className="cp-header-line" style={{ marginBottom: 0 }}>
                          <div>
                            <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.25rem' }}>
                              <strong style={{ color: '#7dd3fc' }}>{oc.codigo}</strong>
                              <span className={`cp-badge cp-badge-${badgeToneForStatus(oc.estado)}`}>{oc.estado}</span>
                              {esBorrador && <span className="cp-badge cp-badge-warn">Documento no autorizado</span>}
                              {oc.centro_costo_id && <span className="cp-badge cp-badge-info">{ccMap[oc.centro_costo_id]?.codigo}</span>}
                            </div>
                            <strong>{provMap[oc.proveedor_id]?.razon_social || 'Proveedor'}</strong> · Total: <strong>{formatMoney(oc.valor_total, oc.moneda)}</strong>
                            <p className="cp-muted" style={{ margin: '0.2rem 0 0' }}>
                              Emisión: {formatDateCL(oc.fecha_emision)} · Creado por: {oc.creado_por_nombre || '—'}
                              {oc.aprobado_por_nombre ? ` · Aprobado por: ${oc.aprobado_por_nombre} (${formatDateCL(oc.fecha_aprobacion)})` : ''}
                              {` · ${oItems.length} ítem(s)`}
                            </p>
                          </div>
                          <div className="cp-actions">
                            <button
                              type="button"
                              className="cp-button cp-secondary cp-small"
                              onClick={() =>
                                descargarOrdenCompraPdf({
                                  oc,
                                  items: oItems,
                                  proveedor: provMap[oc.proveedor_id],
                                  centroCosto: ccMap[oc.centro_costo_id],
                                  solicitud: scMap[oc.solicitud_compra_id],
                                  cotizacion: cotMap[oc.cotizacion_id],
                                  equipo: eqMap[oc.equipo_id],
                                  ordenTrabajo: otMap[oc.orden_trabajo_id],
                                })
                              }
                            >
                              Exportar PDF {esBorrador ? '(Borrador)' : 'Oficial'}
                            </button>
                            {canOperate && (isAdmin || esBorrador) && (
                              <button type="button" className="cp-button cp-secondary cp-small" onClick={() => openEditOc(oc)}>
                                Editar
                              </button>
                            )}
                            {canOperate && oc.estado === 'Borrador' && (
                              <button type="button" className="cp-button cp-primary cp-small" onClick={() => handleEnviarAprobacion(oc)}>
                                Enviar a aprobación
                              </button>
                            )}
                            {isAdmin && esBorrador && (
                              <button type="button" className="cp-button cp-success-btn cp-small" onClick={() => handleResolverOcAdmin(oc, 'Aprobada')}>
                                ✓ Aprobar OC
                              </button>
                            )}
                            {isAdmin && oc.estado === 'Aprobada' && (
                              <button type="button" className="cp-button cp-primary cp-small" onClick={() => handleResolverOcAdmin(oc, 'Enviada al proveedor')}>
                                Marcar Enviada
                              </button>
                            )}
                            {isAdmin && oc.estado === 'Pendiente de aprobación' && (
                              <button type="button" className="cp-button cp-danger-btn cp-small" onClick={() => handleResolverOcAdmin(oc, 'Borrador')}>
                                Pedir corrección
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          {/* ==================== TAB 5: SEGUIMIENTO Y RECEPCIÓN ==================== */}
          {tab === 'seguimiento' && (
            <section className="cp-panel">
              <div className="cp-header-line">
                <div>
                  <h2>Seguimiento y recepción de compras</h2>
                  <p className="cp-muted">Registra fechas comprometidas, entregas parciales o totales y diferencias. El ingreso efectivo a bodega/stock requiere autorización exclusiva de jefatura.</p>
                </div>
                <select className="cp-input" style={{ maxWidth: 320, margin: 0 }} value={recOcId} onChange={(e) => setRecOcId(e.target.value)}>
                  <option value="">Seleccionar Orden de Compra...</option>
                  {ordenesCompra.map((o) => (
                    <option key={o.id} value={o.id}>{o.codigo} — {provMap[o.proveedor_id]?.razon_social || ''} ({o.estado})</option>
                  ))}
                </select>
              </div>

              {recOcId && canOperate && (
                <form className="cp-new-vendor" onSubmit={handleRegistrarRecepcion}>
                  <h3>Registrar recepción / seguimiento de entrega</h3>
                  <div className="cp-grid-4">
                    <label className="cp-field">
                      <span>Ítem de la OC</span>
                      <select value={recForm.orden_compra_item_id} onChange={(e) => setRecForm({ ...recForm, orden_compra_item_id: e.target.value })}>
                        <option value="">Recepción general de la OC</option>
                        {(itemsByOc[recOcId] || []).map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.codigo_repuesto || 'Ítem'} — {it.descripcion.slice(0, 35)} (Sol: {it.cantidad} / Rec: {it.cantidad_recibida})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>Fecha comprometida</span>
                      <input type="date" value={recForm.fecha_comprometida} onChange={(e) => setRecForm({ ...recForm, fecha_comprometida: e.target.value })} />
                    </label>
                    <label className="cp-field">
                      <span>Fecha efectiva recepción</span>
                      <input type="date" value={recForm.fecha_recepcion} onChange={(e) => setRecForm({ ...recForm, fecha_recepcion: e.target.value })} />
                    </label>
                    <label className="cp-field">
                      <span>Cantidad recibida *</span>
                      <input type="number" step="any" min="0" value={recForm.cantidad_recibida} onChange={(e) => setRecForm({ ...recForm, cantidad_recibida: e.target.value })} required />
                    </label>
                  </div>
                  <div className="cp-grid-3">
                    <label className="cp-field">
                      <span>Guía de despacho / documento respaldo</span>
                      <input value={recForm.documento_respaldo} onChange={(e) => setRecForm({ ...recForm, documento_respaldo: e.target.value })} placeholder="GD N.° ..." />
                    </label>
                    <label className="cp-field">
                      <span>Adjunto respaldo (≤ 5 MB)</span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        onChange={async (e) => {
                          const f = e.target.files?.[0]
                          if (!f) return
                          try {
                            const att = await readAttachmentFile(f, 5)
                            if (att) setRecForm((p) => ({ ...p, adjunto_nombre: att.nombre, adjunto_data: att.data }))
                          } catch (err) { setError(err.message) }
                          e.target.value = ''
                        }}
                      />
                    </label>
                    <label className="cp-field">
                      <span>Observaciones / diferencias</span>
                      <input value={recForm.observaciones} onChange={(e) => setRecForm({ ...recForm, observaciones: e.target.value })} />
                    </label>
                  </div>
                  <div className="cp-actions">
                    <button type="submit" className="cp-button cp-primary" disabled={saving}>
                      {saving ? 'Guardando…' : 'Registrar recepción'}
                    </button>
                  </div>
                </form>
              )}

              {recepciones.length === 0 ? (
                <p className="cp-muted">No hay recepciones registradas todavía.</p>
              ) : (
                <div className="cp-table-wrap">
                  <table className="cp-table">
                    <thead>
                      <tr>
                        <th>OC</th>
                        <th>Fecha recepción</th>
                        <th>Sol. / Rec. / Dif.</th>
                        <th>Documento respaldo</th>
                        <th>Ingreso a bodega</th>
                        <th>Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recepciones.map((r) => {
                        const oc = ordenesCompra.find((o) => o.id === r.orden_compra_id)
                        return (
                          <tr key={r.id}>
                            <th>{oc?.codigo || '—'}</th>
                            <td>{formatDateCL(r.fecha_recepcion)}</td>
                            <td>{r.cantidad_solicitada} / <strong>{r.cantidad_recibida}</strong> / {r.diferencia}</td>
                            <td>
                              {r.documento_respaldo || '—'}
                              {r.observaciones && <small>{r.observaciones}</small>}
                            </td>
                            <td>
                              {r.ingreso_bodega_autorizado ? (
                                <span className="cp-badge cp-badge-ok">✓ Ingresado ({r.autorizado_por_nombre || 'Admin'})</span>
                              ) : (
                                <span className="cp-badge cp-badge-warn">Pendiente autorización</span>
                              )}
                            </td>
                            <td>
                              <div className="cp-actions">
                                {r.adjunto_data && (
                                  <button type="button" className="cp-button cp-secondary cp-small" onClick={() => downloadBase64File(r.adjunto_nombre || 'recepcion.pdf', r.adjunto_data)}>
                                    Ver adj.
                                  </button>
                                )}
                                {isAdmin && !r.ingreso_bodega_autorizado && (
                                  <button type="button" className="cp-button cp-success-btn cp-small" onClick={() => handleAutorizarBodegaAdmin(r)}>
                                    ✓ Autorizar ingreso bodega
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* ==================== TAB 6: HISTORIAL CONSOLIDADO ==================== */}
          {tab === 'historial' && (
            <section className="cp-panel">
              <h2>Historial real de adquisiciones</h2>
              <p className="cp-muted">Muestra compras históricas directas registradas con precio unitario real (sin costo promedio).</p>
              {comprasHist.length === 0 ? (
                <p className="cp-muted">Aún no hay compras históricas registradas en <code>compra_repuesto</code>. También puedes consultar documentos históricos en <strong>Facturas de mantenimiento</strong>.</p>
              ) : (
                <div className="cp-table-wrap">
                  <table className="cp-table">
                    <thead>
                      <tr>
                        <th>Fecha</th>
                        <th>Proveedor</th>
                        <th>Repuesto</th>
                        <th>Cantidad</th>
                        <th>P. Unitario real</th>
                        <th>Total</th>
                        <th>Documento</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comprasHist.map((c) => {
                        const rep = repMap[c.repuesto_id]
                        return (
                          <tr key={c.id}>
                            <th>{formatDateCL(c.fecha_compra)}</th>
                            <td>{provMap[c.proveedor_id]?.razon_social || '—'}</td>
                            <td className="cp-desc-col">{rep ? `${rep.codigo} — ${rep.nombre}` : '—'}</td>
                            <td>{c.cantidad}</td>
                            <td>{formatMoney(c.precio_unitario, c.moneda)}</td>
                            <td><strong>{formatMoney(Number(c.cantidad) * Number(c.precio_unitario), c.moneda)}</strong></td>
                            <td>{c.documento_tipo} {c.numero_documento || ''}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  )
}
