import { supabase } from '../lib/supabase.js'
import { parseTecnicos, formatTecnicos } from '../lib/tecnicos.js'

export const ESTADOS_OT = ['Pendiente', 'En curso', 'Finalizada']
export const SET_ESTADOS_OT = new Set(ESTADOS_OT)

export const ORIGENES_OT = ['Manual', 'Inspección', 'WhatsApp', 'Solicitud QR']

export const TIPOS_SERVICIO_TERCERO = [
  'Reparación externa',
  'Mantenimiento especializado',
  'Fabricación / Maestranza',
  'Calibración / Certificación',
  'Instalación / Montaje',
  'Diagnóstico técnico',
  'Otro'
]

export const EMPRESA_PLASTICOS_AGUACOL = {
  id: 'plasticos',
  label: 'Plásticos (AGUACOL LIMITADA · 76.155.566-9)',
  razon_social: 'Industria elaboradora de objeto de plásticos y similares AGUACOL LIMITADA',
  rut: '76.155.566-9'
}

export const isAreaPlasticosText = (text = '') => {
  const norm = String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  return (
    norm.includes('plastico') ||
    norm.includes('extrusion') ||
    norm.includes('extrusora') ||
    norm.includes('inyeccion') ||
    norm.includes('inyectora') ||
    norm.includes('soplado') ||
    norm.includes('sopladora') ||
    norm.includes('borche') ||
    norm.includes('preforma') ||
    norm.includes('embolsadora')
  )
}

/**
 * Retorna la lista completa y deduplicada de equipos asignados a una OT
 * (equipo principal equipo_id + equipos_adicionales).
 */
export const getOtEquiposList = (ot, equiposList = []) => {
  if (!ot) return []
  const result = []
  const seenIds = new Set()
  const seenNames = new Set()

  const pushUnique = (item) => {
    if (!item) return
    const idKey = item.id ? String(item.id) : ''
    const nameKey = (item.nombre || '').trim().toLowerCase()
    if (idKey && seenIds.has(idKey)) return
    if (!idKey && nameKey && seenNames.has(nameKey)) return
    if (idKey) seenIds.add(idKey)
    if (nameKey) seenNames.add(nameKey)
    result.push({
      id: item.id || null,
      codigo: item.codigo || '',
      nombre: item.nombre || 'Equipo',
      area: item.area || '',
      ubicacion: item.ubicacion || ''
    })
  }

  if (ot.equipo && ot.equipo.id) {
    pushUnique(ot.equipo)
  } else if (ot.equipo_id && Array.isArray(equiposList)) {
    const primary = equiposList.find((e) => e.id === ot.equipo_id)
    if (primary) pushUnique(primary)
  }

  const extra = Array.isArray(ot.equipos_adicionales) ? ot.equipos_adicionales : []
  extra.forEach((raw) => {
    if (!raw) return
    if (typeof raw === 'string') {
      const found = Array.isArray(equiposList) ? equiposList.find((e) => e.id === raw) : null
      if (found) pushUnique(found)
      return
    }
    const found =
      raw.id && Array.isArray(equiposList)
        ? equiposList.find((e) => e.id === raw.id)
        : null
    pushUnique(found || raw)
  })

  return result
}

/**
 * Consulta los proveedores activos registrados en public.proveedor para asociarlos a OTs de servicio a tercero.
 */
export const fetchProveedoresActivos = async () => {
  try {
    const { data, error } = await supabase
      .from('proveedor')
      .select('id, rut_identificador, razon_social, contacto, telefono, email, estado')
      .order('razon_social', { ascending: true })
    if (error) return []
    return (data || []).filter((p) => (p.estado || 'Activo').toLowerCase() !== 'inactivo')
  } catch {
    return []
  }
}

/**
 * Calcula la duración legible de trabajo entre inicio y finalización (ej: "1 h 33 min")
 */
export const formatDuracionTrabajo = (inicio, fin) => {
  if (!inicio || !fin) return '—'
  const dInicio = new Date(inicio)
  const dFin = new Date(fin)
  if (isNaN(dInicio.getTime()) || isNaN(dFin.getTime())) return '—'
  const diffMs = Math.max(0, dFin.getTime() - dInicio.getTime())
  const totalMins = Math.round(diffMs / 60000)
  const hours = Math.floor(totalMins / 60)
  const mins = totalMins % 60
  if (hours === 0) return `${mins} min`
  if (mins === 0) return `${hours} h`
  return `${hours} h ${mins} min`
}

/**
 * Formatea minutos a formato legible (ej: 90 -> "1 h 30 min", 45 -> "45 min")
 */
export const formatMinutosLegible = (minutos) => {
  if (minutos === null || minutos === undefined || minutos === '' || isNaN(Number(minutos))) return null
  const totalMins = Math.max(0, Math.round(Number(minutos)))
  if (totalMins === 0) return '0 min'
  const hours = Math.floor(totalMins / 60)
  const mins = totalMins % 60
  if (hours === 0) return `${mins} min`
  if (mins === 0) return `${hours} h`
  return `${hours} h ${mins} min`
}
export const PRIORIDADES_OT = ['Baja', 'Media', 'Alta', 'Crítica']

const LOCAL_OT_STORAGE_KEY = 'aguacol_orden_trabajo_db_v1'
const LOCAL_HISTORIAL_STORAGE_KEY = 'aguacol_orden_trabajo_historial_db_v1'
const REALTIME_BROADCAST_CHANNEL = 'aguacol_orden_trabajo_realtime_v1'

/**
 * Formatea el código legible de la OT (ej: OT-000125)
 */
export const formatCodigoOt = (ot) => {
  if (!ot) return 'OT-000000'
  if (ot.codigo_ot && typeof ot.codigo_ot === 'string' && ot.codigo_ot.startsWith('OT-')) {
    return ot.codigo_ot
  }
  const num = Number(ot.numero_ot)
  if (!isNaN(num) && num > 0) {
    return `OT-${String(num).padStart(6, '0')}`
  }
  return `OT-${String(ot.id || '').slice(0, 6).toUpperCase()}`
}

/**
 * Resuelve el nombre limpio del equipo y su ubicación técnica sin mostrar códigos técnicos innecesarios (Regla 12)
 */
export const resolveOtEquipoDisplay = (ot, equiposList = []) => {
  if (!ot) {
    return { equipoNombre: 'Equipo sin especificar', ubicacionDisplay: 'Planta AGUACOL' }
  }

  let matchedEq = ot.equipo || null
  if (!matchedEq && ot.equipo_id && Array.isArray(equiposList)) {
    matchedEq = equiposList.find((e) => e.id === ot.equipo_id) || null
  }

  // Si no hizo match por equipo_id, intentar por ubicacion o equipo_solicitado en equiposList
  if (!matchedEq && Array.isArray(equiposList) && equiposList.length > 0) {
    const candidatos = [ot.ubicacion, ot.equipo_solicitado, ot.equipo_nombre].filter(Boolean)
    for (const c of candidatos) {
      const cNorm = c.toLowerCase().trim()
      let found = equiposList.find(
        (e) => e.nombre?.toLowerCase() === cNorm || e.codigo?.toLowerCase() === cNorm
      )
      if (found) { matchedEq = found; break }

      if (/inyectora\s*2/i.test(cNorm)) {
        found = equiposList.find((e) => e.codigo === 'AGL-PLA-GPL-INY-02' || /inyectora\s*2/i.test(e.nombre || ''))
        if (found) { matchedEq = found; break }
      }
      if (/borche/i.test(cNorm)) {
        found = equiposList.find((e) => e.codigo === 'AGL-PLA-GPL-INY-BOR' || /borche/i.test(e.nombre || ''))
        if (found) { matchedEq = found; break }
      }
      if (/sopladora\s*s2|\bs2\b/i.test(cNorm)) {
        found = equiposList.find((e) => e.codigo === 'AGL-SOP-S02' || e.nombre === 'S2')
        if (found) { matchedEq = found; break }
      }
      if (/sopladora\s*s1|\bs1\b/i.test(cNorm)) {
        found = equiposList.find((e) => e.codigo === 'AGL-SOP-S01' || e.nombre === 'S1')
        if (found) { matchedEq = found; break }
      }
      if (/preformas?\s*1/i.test(cNorm)) {
        found = equiposList.find((e) => e.codigo === 'AGL-PLA-GPL-INY-PREF' || /preformas?\s*1/i.test(e.nombre || ''))
        if (found) { matchedEq = found; break }
      }
      if (/preformas?\s*2/i.test(cNorm)) {
        found = equiposList.find((e) => e.codigo === 'AGL-PLA-GPL-INY-PREF-02' || /preformas?\s*2/i.test(e.nombre || ''))
        if (found) { matchedEq = found; break }
      }
      if (/extrusora\s*m([1-5])/i.test(cNorm)) {
        const num = cNorm.match(/extrusora\s*m([1-5])/i)[1]
        found = equiposList.find((e) => e.nombre?.toLowerCase() === `extrusora m${num}`)
        if (found) { matchedEq = found; break }
      }
    }
  }

  // Nombre de equipo resuelto
  let equipoNombre = matchedEq?.nombre || ot.equipo_nombre
  if (!equipoNombre) {
    if (ot.ubicacion && ot.ubicacion.trim()) {
      equipoNombre = ot.ubicacion.trim()
    } else if (ot.equipo_solicitado && ot.equipo_solicitado.trim()) {
      equipoNombre = ot.equipo_solicitado.trim()
    } else {
      equipoNombre = 'Equipo general'
    }
  }

  // Determinar ubicación limpia (ej: Extrusión, Soplado, Inyección, Producción)
  let rawUbicacion = (matchedEq?.area || ot.area || ot.ubicacion || matchedEq?.ubicacion || '').trim()
  if (rawUbicacion.includes('→')) {
    const parts = rawUbicacion.split('→').map((p) => p.trim()).filter(Boolean)
    rawUbicacion = parts[parts.length - 1] || rawUbicacion
  } else if (rawUbicacion.includes(' - ')) {
    const parts = rawUbicacion.split(' - ').map((p) => p.trim()).filter(Boolean)
    rawUbicacion = parts[parts.length - 1] || rawUbicacion
  } else if (rawUbicacion.includes(' / ')) {
    // Solo separar por ' / ' (espacio-barra-espacio), nunca por '/' simple para no mutilar "Tapas/Manillas" o "M4/M5"
    const parts = rawUbicacion.split(' / ').map((p) => p.trim()).filter(Boolean)
    rawUbicacion = parts[parts.length - 1] || rawUbicacion
  }

  // Mapeos limpios según jerarquía oficial de planta AGUACOL
  const nomUpper = equipoNombre.toUpperCase()
  if (!rawUbicacion || rawUbicacion.toLowerCase() === 'plásticos' || rawUbicacion.toLowerCase() === 'plasticos') {
    if (['M1', 'M2', 'M3', 'M4', 'M5'].includes(nomUpper) || nomUpper.includes('EXTRUSORA') || nomUpper.includes('M4-M5')) {
      rawUbicacion = 'Extrusión'
    } else if (nomUpper.includes('INYECTOR') || nomUpper.includes('BORCHE') || nomUpper.includes('PREFORMA')) {
      rawUbicacion = 'Inyección'
    } else if (['S1', 'S2'].includes(nomUpper) || nomUpper.includes('SOPLAD') || nomUpper.includes('PET')) {
      rawUbicacion = 'Soplado'
    }
  }

  // Si se solicitó un componente específico sobre la máquina (ej: "Lainera" o "Caja Reductora")
  let ubicacionDisplay = rawUbicacion || ot.area || matchedEq?.area || 'Planta General'
  if (
    ot.equipo_solicitado &&
    ot.equipo_solicitado.trim() &&
    ot.equipo_solicitado.trim().toLowerCase() !== equipoNombre.toLowerCase()
  ) {
    ubicacionDisplay = `${ot.equipo_solicitado.trim()} • ${ubicacionDisplay}`
  }

  return {
    equipoNombre,
    ubicacionDisplay,
    areaDisplay: ot.area || matchedEq?.area || rawUbicacion || 'Planta General'
  }
}

/**
 * Regla 20: Deja preparada la estructura de intervención hacia public.bitacora_mantenimiento
 * conservando ot_id para trazabilidad, sin duplicar registros automáticamente sin confirmación.
 */
export const prepareBitacoraPayloadFromOt = (ot, equiposList = []) => {
  if (!ot || ot.estado !== 'Finalizada') return null
  const { areaDisplay } = resolveOtEquipoDisplay(ot, equiposList)
  return {
    ot_id: ot.id,
    fecha_hora: ot.fecha_finalizacion || new Date().toISOString(),
    equipo_id: ot.equipo_id || null,
    tecnico: formatTecnicos(ot.tecnico),
    es_falla: ot.es_falla !== undefined ? Boolean(ot.es_falla) : true,
    tipo_intervencion: ot.tipo_intervencion || 'Correctiva',
    falla_motivo: ot.trabajo || null,
    trabajo_realizado: ot.solucion_definitiva || ot.trabajo || '',
    estado_final: ot.trabajo_pendiente ? 'Operativo con seguimiento' : 'Operativo',
    area: ot.area || areaDisplay || null,
    tipo_falla: ot.es_falla ? (ot.tipo_falla || 'Mecánica') : null,
    origen: `OT (${formatCodigoOt(ot)})`
  }
}

/**
 * Emite evento de sincronización multi-pestaña / sesión local para complementar Supabase Realtime
 */
const broadcastOtSyncEvent = (eventType, record) => {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(REALTIME_BROADCAST_CHANNEL)
      bc.postMessage({
        type: eventType,
        record,
        timestamp: Date.now()
      })
      bc.close()
    }
  } catch {
    // Ignorar si el entorno no soporta BroadcastChannel
  }
}

/**
 * Inicializa datos semilla realistas si la tabla remota aún no ha sido creada en Supabase SQL Editor
 */
const getOrSeedLocalOrdenes = (equiposList = []) => {
  try {
    const raw = localStorage.getItem(LOCAL_OT_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed
      }
    }
  } catch {
    // continue to seed
  }

  const findEq = (targetName) => {
    if (!Array.isArray(equiposList) || equiposList.length === 0) return null
    const lower = targetName.toLowerCase()
    return (
      equiposList.find((e) => (e.nombre || '').toLowerCase() === lower) ||
      equiposList.find((e) => (e.codigo || '').toLowerCase() === lower) ||
      equiposList.find((e) => (e.nombre || '').toLowerCase().includes(lower)) ||
      null
    )
  }

  const eqM3 = findEq('M3')
  const eqS2 = findEq('S2')
  const eqIny2 = findEq('Inyectora 2')
  const eqM4 = findEq('M4')

  const seedOts = [
    {
      id: 'c1000125-0000-4000-8000-000000000125',
      numero_ot: 125,
      codigo_ot: 'OT-000125',
      equipo_id: eqM3?.id || null,
      equipo_nombre: 'M3',
      ubicacion: 'Extrusión',
      area: eqM3?.area || 'Plásticos',
      trabajo: 'Problema en cuchillo inferior de corte.',
      tecnico: 'Maximiliano Badilla',
      estado: 'Pendiente',
      origen: 'Manual',
      prioridad: 'Alta',
      tipo_intervencion: 'Correctiva',
      es_falla: true,
      tipo_falla: 'Mecánica',
      solucion_definitiva: null,
      trabajo_pendiente: null,
      fecha_reporte: '2026-10-28T14:23:00.000Z',
      fecha_inicio: null,
      fecha_finalizacion: null,
      created_at: '2026-10-28T14:23:00.000Z',
      updated_at: '2026-10-28T14:23:00.000Z'
    },
    {
      id: 'c1000126-0000-4000-8000-000000000126',
      numero_ot: 126,
      codigo_ot: 'OT-000126',
      equipo_id: eqS2?.id || null,
      equipo_nombre: 'S2',
      ubicacion: 'Soplado',
      area: eqS2?.area || 'Soplado',
      trabajo: 'Fuga neumática en válvula de soplado principal.',
      tecnico: 'Leonel Carreño',
      estado: 'Pendiente',
      origen: 'WhatsApp',
      prioridad: 'Alta',
      tipo_intervencion: 'Correctiva',
      es_falla: true,
      tipo_falla: 'Neumática',
      solucion_definitiva: null,
      trabajo_pendiente: null,
      fecha_reporte: '2026-10-28T15:10:00.000Z',
      fecha_inicio: null,
      fecha_finalizacion: null,
      created_at: '2026-10-28T15:10:00.000Z',
      updated_at: '2026-10-28T15:10:00.000Z'
    },
    {
      id: 'c1000120-0000-4000-8000-000000000120',
      numero_ot: 120,
      codigo_ot: 'OT-000120',
      equipo_id: eqIny2?.id || null,
      equipo_nombre: 'Inyectora 2',
      ubicacion: 'Inyección',
      area: eqIny2?.area || 'Plásticos',
      trabajo: 'Problema molde: desalineación en cierre de cavidades.',
      tecnico: 'Maximiliano Badilla',
      estado: 'En curso',
      origen: 'Inspección',
      prioridad: 'Crítica',
      tipo_intervencion: 'Correctiva',
      es_falla: true,
      tipo_falla: 'Mecánica',
      solucion_definitiva: null,
      trabajo_pendiente: null,
      fecha_reporte: '2026-10-28T08:30:00.000Z',
      fecha_inicio: '2026-10-28T09:10:00.000Z',
      fecha_finalizacion: null,
      created_at: '2026-10-28T08:30:00.000Z',
      updated_at: '2026-10-28T09:10:00.000Z'
    },
    {
      id: 'c1000118-0000-4000-8000-000000000118',
      numero_ot: 118,
      codigo_ot: 'OT-000118',
      equipo_id: eqM4?.id || null,
      equipo_nombre: 'M4',
      ubicacion: 'Extrusión',
      area: eqM4?.area || 'Plásticos',
      trabajo: 'Cambio sensor de proximidad en cabezal.',
      tecnico: 'Mauricio Riquelme',
      estado: 'Finalizada',
      origen: 'Manual',
      prioridad: 'Media',
      tipo_intervencion: 'Correctiva',
      es_falla: true,
      tipo_falla: 'Eléctrica / Control',
      solucion_definitiva: 'Se reemplaza sensor inductivo M12, se calibra distancia de detección y queda equipo operativo.',
      trabajo_pendiente: null,
      fecha_reporte: '2026-10-27T10:15:00.000Z',
      fecha_inicio: '2026-10-27T10:30:00.000Z',
      fecha_finalizacion: '2026-10-27T11:45:00.000Z',
      created_at: '2026-10-27T10:15:00.000Z',
      updated_at: '2026-10-27T11:45:00.000Z'
    }
  ]

  const seedHistorial = [
    {
      id: 'h1000120-0001-4000-8000-000000000001',
      ot_id: 'c1000120-0000-4000-8000-000000000120',
      estado_anterior: 'Pendiente',
      estado_nuevo: 'En curso',
      fecha_hora: '2026-10-28T09:10:00.000Z',
      usuario_id: null,
      usuario_nombre: 'Maximiliano Badilla',
      comentario: 'Inicio de atención en terreno'
    },
    {
      id: 'h1000118-0001-4000-8000-000000000001',
      ot_id: 'c1000118-0000-4000-8000-000000000118',
      estado_anterior: 'Pendiente',
      estado_nuevo: 'En curso',
      fecha_hora: '2026-10-27T10:30:00.000Z',
      usuario_id: null,
      usuario_nombre: 'Mauricio Riquelme',
      comentario: 'OT iniciada'
    },
    {
      id: 'h1000118-0002-4000-8000-000000000002',
      ot_id: 'c1000118-0000-4000-8000-000000000118',
      estado_anterior: 'En curso',
      estado_nuevo: 'Finalizada',
      fecha_hora: '2026-10-27T11:45:00.000Z',
      usuario_id: null,
      usuario_nombre: 'Mauricio Riquelme',
      comentario: 'Cierre con solución definitiva registrada'
    }
  ]

  try {
    localStorage.setItem(LOCAL_OT_STORAGE_KEY, JSON.stringify(seedOts))
    if (!localStorage.getItem(LOCAL_HISTORIAL_STORAGE_KEY)) {
      localStorage.setItem(LOCAL_HISTORIAL_STORAGE_KEY, JSON.stringify(seedHistorial))
    }
  } catch {
    // ignore storage errors
  }

  return seedOts
}

const saveLocalOrdenes = (list) => {
  try {
    localStorage.setItem(LOCAL_OT_STORAGE_KEY, JSON.stringify(list))
  } catch {
    // ignore
  }
}

const getLocalHistorial = () => {
  try {
    const raw = localStorage.getItem(LOCAL_HISTORIAL_STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

const appendLocalHistorial = (entry) => {
  try {
    const current = getLocalHistorial()
    const next = [entry, ...current]
    localStorage.setItem(LOCAL_HISTORIAL_STORAGE_KEY, JSON.stringify(next))
    return entry
  } catch {
    return entry
  }
}

/**
 * Enriquece cada registro de OT con su relación de equipo y código formateado
 */
const enrichOrdenTrabajo = (ot, equiposList = []) => {
  if (!ot) return ot
  let matchedEq = null
  if (ot.equipo && ot.equipo_id && ot.equipo.id === ot.equipo_id) {
    matchedEq = ot.equipo
  } else if (ot.equipo_id && Array.isArray(equiposList)) {
    matchedEq = equiposList.find((e) => e.id === ot.equipo_id) || ot.equipo || null
  } else {
    matchedEq = ot.equipo || null
  }

  return {
    ...ot,
    codigo_ot: formatCodigoOt(ot),
    equipo: matchedEq
  }
}

const isFallbackEligibleError = (err) => {
  if (!err) return false
  const msg = String(err.message || '').toLowerCase()
  return (
    err.code === 'PGRST205' ||
    msg.includes('orden_trabajo') ||
    msg.includes('fetch failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('placeholder.supabase.co')
  )
}

/**
 * 1. Consultar todas las Órdenes de Trabajo desde la fuente de verdad (public.orden_trabajo)
 */
// Si la última carga de la lista falló, el sondeo reintenta aunque no haya cambios.
let ultimaCargaFallo = false

export const fetchOrdenesTrabajo = async (equiposList = []) => {
  try {
    const { data, error } = await supabase
      .from('orden_trabajo')
      // Sin foto_url: es una imagen en base64 (~70 KB por solicitud) que la lista nunca muestra y alentaba la carga en el teléfono.
      .select(`
        id,numero_ot,codigo_ot,equipo_id,ubicacion,area,trabajo,tecnico,estado,origen,prioridad,tipo_intervencion,es_falla,tipo_falla,solucion_definitiva,trabajo_pendiente,fecha_reporte,fecha_inicio,fecha_finalizacion,created_by,created_at,updated_at,solicitante_nombre,solicitante_area,fecha_hora_inicio_trabajo,fecha_hora_fin_trabajo,condicion_linea,utilizo_repuestos,equipo_solicitado,tiempo_detencion_minutos,kpi_validado,kpi_validado_el,kpi_validado_por,kpi_omitido,kpi_horas_aprobadas,kpi_registro_id,es_servicio_tercero,proveedor_id,tercero_nombre,tercero_rut,tercero_contacto,tercero_tipo_servicio,tercero_alcance,tercero_fecha_requerida,tercero_solicitante_empresa,tercero_solicitante_rut,equipos_adicionales,tercero_vb_aprobado,tercero_vb_fecha,tercero_vb_usuario_id,tercero_vb_usuario_email,tercero_vb_usuario_nombre,tercero_vb_observacion,tercero_vb_codigo,tercero_envio_aprobado,tercero_envio_fecha,tercero_envio_usuario_id,tercero_envio_usuario_email,tercero_envio_usuario_nombre,tercero_envio_observacion,tercero_envio_codigo,
        equipo:equipo_id (
          id,
          codigo,
          nombre,
          area,
          ubicacion
        )
      `)
      .order('fecha_reporte', { ascending: false })

    if (error) {
      // Si la tabla aún no fue creada en Supabase SQL Editor (PGRST205), usar persistencia sincronizada local y avisar
      if (error.code === 'PGRST205') { // solo si la tabla no existe; un corte de red no debe cambiar la lista por datos locales
        const localData = getOrSeedLocalOrdenes(equiposList).map((item) =>
          enrichOrdenTrabajo(item, equiposList)
        )
        return {
          data: localData,
          storageMode: 'supabase_pending_migration',
          error: null
        }
      }
      throw new Error(error.message)
    }

    const enriched = (data || []).map((item) => enrichOrdenTrabajo(item, equiposList))
    ultimaCargaFallo = false
    return {
      data: enriched,
      storageMode: 'supabase_live',
      error: null
    }
  } catch (err) {
    ultimaCargaFallo = true
    return {
      data: [],
      storageMode: 'error',
      error: err.message || 'Error al cargar Órdenes de Trabajo'
    }
  }
}

/**
 * 2. Crear una nueva Orden de Trabajo (Manual, Inspección o WhatsApp)
 * Reglas 21 y 22: Toda OT nueva de Inspección o WhatsApp entra automáticamente en estado = 'Pendiente'
 */
export const createOrdenTrabajo = async (payload, equiposList = [], session = null) => {
  const trabajo = (payload.trabajo || '').trim()
  if (!trabajo) {
    throw new Error('La descripción del trabajo o problema reportado es obligatoria.')
  }

  const origen = ORIGENES_OT.includes(payload.origen) ? payload.origen : 'Manual'
  // Reglas 21 y 22: Inspección y WhatsApp entran siempre en 'Pendiente'
  const estadoInicial =
    origen === 'Inspección' || origen === 'WhatsApp'
      ? 'Pendiente'
      : SET_ESTADOS_OT.has(payload.estado)
      ? payload.estado
      : 'Pendiente'

  if (estadoInicial === 'Finalizada' && !(payload.solucion_definitiva || '').trim()) {
    throw new Error('No es posible crear una OT en estado Finalizada sin solución definitiva.')
  }

  const matchedEq = payload.equipo_id
    ? equiposList.find((e) => e.id === payload.equipo_id)
    : null

  const esServicioTercero = Boolean(payload.es_servicio_tercero)
  const terceroNombre = (payload.tercero_nombre || '').trim()
  if (esServicioTercero && !terceroNombre) {
    throw new Error('Debe indicar el nombre o razón social del tercero / proveedor externo.')
  }

  const normalizedExtraEquipos = Array.isArray(payload.equipos_adicionales)
    ? payload.equipos_adicionales
        .filter((e) => e && e.id && e.id !== payload.equipo_id)
        .map((e) => ({
          id: e.id,
          codigo: e.codigo || '',
          nombre: e.nombre || 'Equipo',
          area: e.area || ''
        }))
    : []

  const nowIso = new Date().toISOString()
  const insertRow = {
    equipo_id: payload.equipo_id || null,
    ubicacion: (payload.ubicacion || matchedEq?.ubicacion || matchedEq?.area || '').trim() || null,
    area: (payload.area || matchedEq?.area || '').trim() || null,
    trabajo,
    tecnico: parseTecnicos(payload.tecnico).join(' / ') || null,
    estado: estadoInicial,
    origen,
    prioridad: PRIORIDADES_OT.includes(payload.prioridad) ? payload.prioridad : 'Media',
    tipo_intervencion: payload.tipo_intervencion || 'Correctiva',
    es_falla: payload.es_falla !== undefined ? Boolean(payload.es_falla) : true,
    tipo_falla: payload.es_falla !== false ? (payload.tipo_falla || 'Mecánica') : null,
    solucion_definitiva: (payload.solucion_definitiva || '').trim() || null,
    trabajo_pendiente: (payload.trabajo_pendiente || '').trim() || null,
    solicitante_nombre: (payload.solicitante_nombre || '').trim() || null,
    solicitante_area: (payload.solicitante_area || '').trim() || null,
    condicion_linea: esServicioTercero ? null : (payload.condicion_linea || null),
    tiempo_detencion_minutos: esServicioTercero
      ? null
      : payload.tiempo_detencion_minutos !== undefined &&
          payload.tiempo_detencion_minutos !== null &&
          payload.tiempo_detencion_minutos !== ''
        ? Math.max(0, parseInt(payload.tiempo_detencion_minutos, 10) || 0)
        : null,
    utilizo_repuestos: payload.utilizo_repuestos !== undefined ? Boolean(payload.utilizo_repuestos) : false,
    es_servicio_tercero: esServicioTercero,
    proveedor_id: esServicioTercero ? (payload.proveedor_id || null) : null,
    tercero_nombre: esServicioTercero ? (terceroNombre || null) : null,
    tercero_rut: esServicioTercero ? ((payload.tercero_rut || '').trim() || null) : null,
    tercero_contacto: esServicioTercero ? ((payload.tercero_contacto || '').trim() || null) : null,
    tercero_tipo_servicio: esServicioTercero ? ((payload.tercero_tipo_servicio || '').trim() || null) : null,
    tercero_alcance: esServicioTercero ? ((payload.tercero_alcance || '').trim() || null) : null,
    tercero_fecha_requerida: esServicioTercero ? (payload.tercero_fecha_requerida || null) : null,
    tercero_solicitante_empresa: esServicioTercero
      ? ((payload.tercero_solicitante_empresa || '').trim() || null)
      : null,
    tercero_solicitante_rut: esServicioTercero
      ? ((payload.tercero_solicitante_rut || '').trim() || null)
      : null,
    equipos_adicionales: normalizedExtraEquipos,
    fecha_reporte: payload.fecha_reporte || nowIso,
    fecha_inicio: estadoInicial === 'En curso' || estadoInicial === 'Finalizada' ? nowIso : null,
    fecha_finalizacion: estadoInicial === 'Finalizada' ? nowIso : null,
    fecha_hora_inicio_trabajo: payload.fecha_hora_inicio_trabajo || (estadoInicial === 'En curso' || estadoInicial === 'Finalizada' ? nowIso : null),
    fecha_hora_fin_trabajo: payload.fecha_hora_fin_trabajo || (estadoInicial === 'Finalizada' ? nowIso : null)
  }

  const { data, error } = await supabase
    .from('orden_trabajo')
    .insert([insertRow])
    .select(`
      *,
      equipo:equipo_id (
        id,
        codigo,
        nombre,
        area,
        ubicacion
      )
    `)
    .single()

  if (error) {
    if (isFallbackEligibleError(error)) {
      const currentList = getOrSeedLocalOrdenes(equiposList)
      const maxNum = currentList.reduce((acc, item) => Math.max(acc, Number(item.numero_ot) || 100), 126)
      const nextNum = maxNum + 1
      const newId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `ot-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`

      const newOt = enrichOrdenTrabajo(
        {
          id: newId,
          numero_ot: nextNum,
          codigo_ot: `OT-${String(nextNum).padStart(6, '0')}`,
          ...insertRow,
          equipo_nombre: matchedEq?.nombre || payload.equipo_nombre || 'Equipo general',
          created_by: session?.user?.id || null,
          created_at: nowIso,
          updated_at: nowIso
        },
        equiposList
      )

      const updatedList = [newOt, ...currentList]
      saveLocalOrdenes(updatedList)

      appendLocalHistorial({
        id: `hist-${Date.now()}`,
        ot_id: newOt.id,
        estado_anterior: null,
        estado_nuevo: estadoInicial,
        fecha_hora: nowIso,
        usuario_id: session?.user?.id || null,
        usuario_nombre: session?.user?.email || newOt.tecnico || 'Sistema',
        comentario: `Creación de OT (${origen})`
      })

      broadcastOtSyncEvent('INSERT', newOt)
      return newOt
    }
    if (error.code === '23505' || error.message?.includes('idéntica')) {
      throw new Error(error.message || 'Ya existe una orden de trabajo idéntica activa registrada en el sistema.')
    }
    throw new Error(error.message)
  }

  // Registrar auditoría inicial en public.orden_trabajo_estado_historial
  try {
    await supabase.from('orden_trabajo_estado_historial').insert([
      {
        ot_id: data.id,
        estado_anterior: null,
        estado_nuevo: data.estado,
        fecha_hora: nowIso,
        usuario_id: session?.user?.id || null,
        usuario_nombre: session?.user?.email || data.tecnico || 'Sistema',
        comentario: `Creación de OT (${origen})`
      }
    ])
  } catch {
    // No bloquear si el trigger de BD ya lo insertó
  }

  const enriched = enrichOrdenTrabajo(data, equiposList)
  broadcastOtSyncEvent('INSERT', enriched)
  return enriched
}

/**
 * 3. FUNCIÓN ÚNICA Y REUTILIZABLE DE CAMBIO DE ESTADO (Reglas 2, 3, 4, 5, 6, 7, 8, 15, 16)
 *
 * changeOtStatus(otId, newStatus, payload, session, equiposList)
 *
 * - Usa exclusivamente orden_trabajo.estado ('Pendiente', 'En curso', 'Finalizada')
 * - Aplica las mismas reglas tanto desde Dashboard Kanban (Drag & Drop o Botones) como desde Ficha de OT
 * - Valida estrictamente que solucion_definitiva no esté vacía al pasar a 'Finalizada'
 * - Registra la transición en orden_trabajo_estado_historial
 */
export const changeOtStatus = async (
  otId,
  newStatus,
  payload = {},
  session = null,
  equiposList = []
) => {
  if (!otId) {
    throw new Error('Identificador de OT requerido.')
  }

  if (!SET_ESTADOS_OT.has(newStatus)) {
    throw new Error(`Estado inválido: "${newStatus}". Valores permitidos: Pendiente, En curso, Finalizada.`)
  }

  // Soporte para probar reversión de Optimistic UI ante fallo de red/servidor (Regla 15)
  if (payload.simulateServerError) {
    throw new Error('No fue posible actualizar la OT.')
  }

  const nowIso = new Date().toISOString()
  const usuarioNombre =
    payload.usuario_nombre ||
    session?.user?.email ||
    payload.tecnico ||
    'Usuario autenticado'

  // Validación previa en servicio antes de enviar a BD (Regla 5)
  if (newStatus === 'Finalizada') {
    const candidateSolucion =
      payload.solucion_definitiva !== undefined
        ? String(payload.solucion_definitiva || '').trim()
        : String(payload.currentSolucionDefinitiva || '').trim()

    if (!candidateSolucion) {
      throw new Error('No es posible finalizar la OT sin ingresar una solución definitiva.')
    }
  }

  // 1. Intentar primero mediante el RPC transaccional en Supabase (si existe en BD)
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('cambiar_estado_orden_trabajo', {
      p_ot_id: otId,
      p_nuevo_estado: newStatus,
      p_solucion_definitiva: payload.solucion_definitiva ?? null,
      p_trabajo_pendiente: payload.trabajo_pendiente ?? null,
      p_tecnico: payload.tecnico ?? null,
      p_comentario: payload.comentario ?? null,
      p_usuario_nombre: usuarioNombre
    })

    if (!rpcError && rpcData) {
      const enrichedRpc = enrichOrdenTrabajo(rpcData, equiposList)
      broadcastOtSyncEvent('UPDATE', enrichedRpc)
      return enrichedRpc
    }

    // Si el error proviene de la validación estricta en PostgreSQL, propagarlo inmediatamente
    if (rpcError && rpcError.message && rpcError.message.includes('solución definitiva')) {
      throw new Error(rpcError.message)
    }
  } catch (rpcErr) {
    if (rpcErr.message && rpcErr.message.includes('solución definitiva')) {
      throw rpcErr
    }
    // Si el RPC no existe aún (PGRST202 / PGRST205), continuar con actualización directa sobre public.orden_trabajo
  }

  // 2. Consultar estado actual del registro en public.orden_trabajo
  const { data: currentOt, error: fetchErr } = await supabase
    .from('orden_trabajo')
    .select('*')
    .eq('id', otId)
    .maybeSingle()

  if (fetchErr) {
    // Fallback sincronizado cuando la tabla remota aún no ha sido creada en Supabase SQL Editor
    if (isFallbackEligibleError(fetchErr)) {
      const currentList = getOrSeedLocalOrdenes(equiposList)
      const idx = currentList.findIndex((item) => item.id === otId)
      if (idx === -1) {
        throw new Error('No fue posible actualizar la OT.')
      }

      const existing = currentList[idx]
      const estadoAnterior = existing.estado

      const finalSolucion =
        payload.solucion_definitiva !== undefined
          ? String(payload.solucion_definitiva || '').trim()
          : String(existing.solucion_definitiva || '').trim()

      // Regla 5 estricta
      if (newStatus === 'Finalizada' && !finalSolucion) {
        throw new Error('No es posible finalizar la OT sin ingresar una solución definitiva.')
      }

      const nextOt = { ...existing, estado: newStatus, updated_at: nowIso }

      if (newStatus === 'En curso') {
        // Regla 3 y Regla 6: conservar fecha_inicio existente; si era NULL asignar ahora. Limpiar fecha_finalizacion.
        nextOt.fecha_inicio = existing.fecha_inicio || nowIso
        nextOt.fecha_finalizacion = null
        // Regla 6: al reabrir NO borrar solucion_definitiva ni trabajo_pendiente
      } else if (newStatus === 'Finalizada') {
        // Regla 4: estado = 'Finalizada', fecha_finalizacion = NOW(), solucion_definitiva, trabajo_pendiente, tecnico
        nextOt.fecha_inicio = existing.fecha_inicio || nowIso
        nextOt.fecha_finalizacion = nowIso
        nextOt.solucion_definitiva = finalSolucion
        if (payload.trabajo_pendiente !== undefined) {
          nextOt.trabajo_pendiente = String(payload.trabajo_pendiente || '').trim() || null
        }
        if (payload.tecnico !== undefined && String(payload.tecnico).trim()) {
          nextOt.tecnico = String(payload.tecnico).trim()
        }
      } else if (newStatus === 'Pendiente') {
        // Regla 7: En curso -> Pendiente NO borra fecha_inicio (trazabilidad)
        nextOt.fecha_finalizacion = null
      }

      if (payload.condicion_linea !== undefined) {
        nextOt.condicion_linea = payload.condicion_linea
      }
      if (payload.tiempo_detencion_minutos !== undefined) {
        nextOt.tiempo_detencion_minutos =
          payload.tiempo_detencion_minutos !== null && payload.tiempo_detencion_minutos !== ''
            ? Math.max(0, parseInt(payload.tiempo_detencion_minutos, 10) || 0)
            : null
      }
      if (payload.utilizo_repuestos !== undefined) {
        nextOt.utilizo_repuestos = Boolean(payload.utilizo_repuestos)
      }
      if (payload.fecha_hora_inicio_trabajo !== undefined) {
        nextOt.fecha_hora_inicio_trabajo = payload.fecha_hora_inicio_trabajo
      }
      if (payload.fecha_hora_fin_trabajo !== undefined) {
        nextOt.fecha_hora_fin_trabajo = payload.fecha_hora_fin_trabajo
      }

      const enrichedNext = enrichOrdenTrabajo(nextOt, equiposList)
      const nextList = [...currentList]
      nextList[idx] = enrichedNext
      saveLocalOrdenes(nextList)

      // Regla 16: Auditoría en orden_trabajo_estado_historial
      if (estadoAnterior !== newStatus || payload.comentario) {
        appendLocalHistorial({
          id: `hist-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          ot_id: otId,
          estado_anterior: estadoAnterior,
          estado_nuevo: newStatus,
          fecha_hora: nowIso,
          usuario_id: session?.user?.id || null,
          usuario_nombre: nextOt.tecnico || usuarioNombre,
          comentario:
            payload.comentario ||
            (newStatus === 'Finalizada'
              ? `Finalizada: ${finalSolucion}`
              : `${estadoAnterior} → ${newStatus}`)
        })
      }

      broadcastOtSyncEvent('UPDATE', enrichedNext)
      return enrichedNext
    }

    throw new Error('No fue posible actualizar la OT.')
  }

  if (!currentOt) {
    throw new Error('No se encontró la Orden de Trabajo.')
  }

  const estadoAnterior = currentOt.estado
  const finalSolucion =
    payload.solucion_definitiva !== undefined
      ? String(payload.solucion_definitiva || '').trim()
      : String(currentOt.solucion_definitiva || '').trim()

  if (newStatus === 'Finalizada' && !finalSolucion) {
    throw new Error('No es posible finalizar la OT sin ingresar una solución definitiva.')
  }

  const updateFields = {
    estado: newStatus,
    updated_at: nowIso
  }

  if (newStatus === 'En curso') {
    // Regla 3 y 6: Asignar fecha_inicio si es NULL, conservar si ya existía; limpiar fecha_finalizacion
    updateFields.fecha_inicio = currentOt.fecha_inicio || nowIso
    updateFields.fecha_finalizacion = null
  } else if (newStatus === 'Finalizada') {
    // Regla 4 y 5
    updateFields.fecha_inicio = currentOt.fecha_inicio || nowIso
    updateFields.fecha_finalizacion = nowIso
    updateFields.solucion_definitiva = finalSolucion
    if (payload.trabajo_pendiente !== undefined) {
      updateFields.trabajo_pendiente = String(payload.trabajo_pendiente || '').trim() || null
    }
    if (payload.tecnico !== undefined && String(payload.tecnico).trim()) {
      updateFields.tecnico = String(payload.tecnico).trim()
    }
  } else if (newStatus === 'Pendiente') {
    // Regla 7: En curso -> Pendiente conserva fecha_inicio intacta
    updateFields.fecha_finalizacion = null
  }

  if (payload.condicion_linea !== undefined) {
    updateFields.condicion_linea = payload.condicion_linea
  }
  if (payload.tiempo_detencion_minutos !== undefined) {
    updateFields.tiempo_detencion_minutos =
      payload.tiempo_detencion_minutos !== null && payload.tiempo_detencion_minutos !== ''
        ? Math.max(0, parseInt(payload.tiempo_detencion_minutos, 10) || 0)
        : null
  }
  if (payload.utilizo_repuestos !== undefined) {
    updateFields.utilizo_repuestos = Boolean(payload.utilizo_repuestos)
  }
  if (payload.fecha_hora_inicio_trabajo !== undefined) {
    updateFields.fecha_hora_inicio_trabajo = payload.fecha_hora_inicio_trabajo
  }
  if (payload.fecha_hora_fin_trabajo !== undefined) {
    updateFields.fecha_hora_fin_trabajo = payload.fecha_hora_fin_trabajo
  }

  const { data: updatedOt, error: updateErr } = await supabase
    .from('orden_trabajo')
    .update(updateFields)
    .eq('id', otId)
    .select(`
      *,
      equipo:equipo_id (
        id,
        codigo,
        nombre,
        area,
        ubicacion
      )
    `)
    .single()

  if (updateErr) {
    throw new Error(updateErr.message || 'No fue posible actualizar la OT.')
  }

  // Regla 16: Insertar registro en orden_trabajo_estado_historial
  if (estadoAnterior !== newStatus || payload.comentario) {
    try {
      await supabase.from('orden_trabajo_estado_historial').insert([
        {
          ot_id: otId,
          estado_anterior: estadoAnterior,
          estado_nuevo: newStatus,
          fecha_hora: nowIso,
          usuario_id: session?.user?.id || null,
          usuario_nombre: updatedOt.tecnico || usuarioNombre,
          comentario:
            payload.comentario ||
            (newStatus === 'Finalizada'
              ? `Finalizada: ${finalSolucion}`
              : `${estadoAnterior} → ${newStatus}`)
        }
      ])
    } catch {
      // No fallar si el historial ya fue registrado por trigger
    }
  }

  const enriched = enrichOrdenTrabajo(updatedOt, equiposList)
  broadcastOtSyncEvent('UPDATE', enriched)
  return enriched
}

/**
 * 4. Actualizar datos complementarios de la Ficha de OT (técnico, solución, trabajo pendiente, prioridad, etc.)
 * Si incluye cambio de estado, delega obligatoriamente en changeOtStatus.
 */
export const updateOrdenTrabajoDetails = async (
  otId,
  updates = {},
  session = null,
  equiposList = []
) => {
  if (!otId) throw new Error('ID de OT requerido.')

  const nowIso = new Date().toISOString()
  const cleanUpdates = { updated_at: nowIso }

  if (updates.trabajo !== undefined) cleanUpdates.trabajo = String(updates.trabajo).trim()
  if (updates.tecnico !== undefined) cleanUpdates.tecnico = parseTecnicos(updates.tecnico).join(' / ') || null
  if (updates.prioridad !== undefined) cleanUpdates.prioridad = updates.prioridad
  if (updates.ubicacion !== undefined) cleanUpdates.ubicacion = String(updates.ubicacion).trim() || null
  if (updates.area !== undefined) cleanUpdates.area = String(updates.area).trim() || null
  if (updates.equipo_id !== undefined) cleanUpdates.equipo_id = updates.equipo_id || null
  if (updates.solucion_definitiva !== undefined) {
    cleanUpdates.solucion_definitiva = String(updates.solucion_definitiva).trim() || null
  }
  if (updates.trabajo_pendiente !== undefined) {
    cleanUpdates.trabajo_pendiente = String(updates.trabajo_pendiente).trim() || null
  }
  if (updates.tipo_intervencion !== undefined) cleanUpdates.tipo_intervencion = updates.tipo_intervencion
  if (updates.es_falla !== undefined) cleanUpdates.es_falla = Boolean(updates.es_falla)
  if (updates.tipo_falla !== undefined) cleanUpdates.tipo_falla = updates.tipo_falla
  if (updates.condicion_linea !== undefined) cleanUpdates.condicion_linea = updates.condicion_linea
  if (updates.tiempo_detencion_minutos !== undefined) {
    cleanUpdates.tiempo_detencion_minutos =
      updates.tiempo_detencion_minutos !== null && updates.tiempo_detencion_minutos !== ''
        ? Math.max(0, parseInt(updates.tiempo_detencion_minutos, 10) || 0)
        : null
  }
  if (updates.utilizo_repuestos !== undefined) cleanUpdates.utilizo_repuestos = Boolean(updates.utilizo_repuestos)
  if (updates.solicitante_nombre !== undefined) cleanUpdates.solicitante_nombre = updates.solicitante_nombre
  if (updates.solicitante_area !== undefined) cleanUpdates.solicitante_area = updates.solicitante_area
  if (updates.fecha_hora_inicio_trabajo !== undefined) cleanUpdates.fecha_hora_inicio_trabajo = updates.fecha_hora_inicio_trabajo
  if (updates.fecha_hora_fin_trabajo !== undefined) cleanUpdates.fecha_hora_fin_trabajo = updates.fecha_hora_fin_trabajo
  if (updates.equipo_solicitado !== undefined) cleanUpdates.equipo_solicitado = updates.equipo_solicitado || null
  if (updates.es_servicio_tercero !== undefined) {
    cleanUpdates.es_servicio_tercero = Boolean(updates.es_servicio_tercero)
    if (cleanUpdates.es_servicio_tercero) {
      cleanUpdates.tiempo_detencion_minutos = null
    }
  }
  if (updates.proveedor_id !== undefined) cleanUpdates.proveedor_id = updates.proveedor_id || null
  if (updates.tercero_nombre !== undefined) cleanUpdates.tercero_nombre = String(updates.tercero_nombre || '').trim() || null
  if (updates.tercero_rut !== undefined) cleanUpdates.tercero_rut = String(updates.tercero_rut || '').trim() || null
  if (updates.tercero_contacto !== undefined) cleanUpdates.tercero_contacto = String(updates.tercero_contacto || '').trim() || null
  if (updates.tercero_tipo_servicio !== undefined) cleanUpdates.tercero_tipo_servicio = String(updates.tercero_tipo_servicio || '').trim() || null
  if (updates.tercero_alcance !== undefined) cleanUpdates.tercero_alcance = String(updates.tercero_alcance || '').trim() || null
  if (updates.tercero_fecha_requerida !== undefined) cleanUpdates.tercero_fecha_requerida = updates.tercero_fecha_requerida || null
  if (updates.tercero_solicitante_empresa !== undefined) {
    cleanUpdates.tercero_solicitante_empresa = String(updates.tercero_solicitante_empresa || '').trim() || null
  }
  if (updates.tercero_solicitante_rut !== undefined) {
    cleanUpdates.tercero_solicitante_rut = String(updates.tercero_solicitante_rut || '').trim() || null
  }
  if (updates.equipos_adicionales !== undefined) {
    cleanUpdates.equipos_adicionales = Array.isArray(updates.equipos_adicionales)
      ? updates.equipos_adicionales
          .filter((e) => e && e.id)
          .map((e) => ({
            id: e.id,
            codigo: e.codigo || '',
            nombre: e.nombre || 'Equipo',
            area: e.area || ''
          }))
      : []
  }

  const { data, error } = await supabase
    .from('orden_trabajo')
    .update(cleanUpdates)
    .eq('id', otId)
    .select(`
      *,
      equipo:equipo_id (
        id,
        codigo,
        nombre,
        area,
        ubicacion
      )
    `)
    .single()

  if (!error && data) {
    // Si viene comentario de auditoría (por ejemplo, cambio de equipo por Administrador), registrarlo
    if (updates.audit_comentario) {
      try {
        await supabase.from('orden_trabajo_estado_historial').insert([
          {
            ot_id: otId,
            estado_anterior: data.estado,
            estado_nuevo: data.estado,
            fecha_hora: nowIso,
            usuario_id: session?.user?.id || null,
            usuario_nombre: session?.user?.email || 'Administrador',
            comentario: updates.audit_comentario
          }
        ])
      } catch (histErr) {
        console.warn('No fue posible registrar auditoría de cambio en OT:', histErr)
      }
    }

    // Si la OT tenía un registro de disponibilidad KPI vinculado y se modificó el equipo, mantenerlo sincronizado
    if (cleanUpdates.equipo_id && data.kpi_registro_id) {
      const matchedNew = Array.isArray(equiposList)
        ? equiposList.find((e) => e.id === cleanUpdates.equipo_id)
        : null
      if (matchedNew) {
        try {
          await supabase
            .from('registro_disponibilidad')
            .update({
              equipo_id: matchedNew.id,
              codigo_equipo: matchedNew.codigo || 'EQ-PLANTA',
              nombre_equipo: matchedNew.nombre,
              area: matchedNew.area || cleanUpdates.area
            })
            .eq('id', data.kpi_registro_id)
        } catch (dispErr) {
          console.warn('Error al sincronizar registro_disponibilidad:', dispErr)
        }
      }
    }
  }

  if (error) {
    if (isFallbackEligibleError(error)) {
      const currentList = getOrSeedLocalOrdenes(equiposList)
      const idx = currentList.findIndex((item) => item.id === otId)
      if (idx === -1) throw new Error('OT no encontrada.')

      const existing = currentList[idx]
      // Regla 5: si ya está Finalizada, no permitir dejar vacía la solución definitiva
      if (
        existing.estado === 'Finalizada' &&
        cleanUpdates.solucion_definitiva !== undefined &&
        !cleanUpdates.solucion_definitiva
      ) {
        throw new Error('Una OT Finalizada debe mantener su solución definitiva.')
      }

      const updated = enrichOrdenTrabajo({ ...existing, ...cleanUpdates }, equiposList)
      const nextList = [...currentList]
      nextList[idx] = updated
      saveLocalOrdenes(nextList)
      broadcastOtSyncEvent('UPDATE', updated)
      return updated
    }
    throw new Error(error.message || 'No fue posible guardar los cambios de la OT.')
  }

  const enriched = enrichOrdenTrabajo(data, equiposList)
  broadcastOtSyncEvent('UPDATE', enriched)
  return enriched
}

/**
 * 5. Consultar historial de auditoría de estados de una OT (public.orden_trabajo_estado_historial)
 */
export const fetchOtHistorialEstados = async (otId) => {
  if (!otId) return []
  try {
    const { data, error } = await supabase
      .from('orden_trabajo_estado_historial')
      .select('*')
      .eq('ot_id', otId)
      .order('fecha_hora', { ascending: false })

    if (error) {
      if (isFallbackEligibleError(error)) {
        return getLocalHistorial()
          .filter((h) => h.ot_id === otId)
          .sort((a, b) => new Date(b.fecha_hora).getTime() - new Date(a.fecha_hora).getTime())
      }
      return []
    }
    return data || []
  } catch {
    return getLocalHistorial()
      .filter((h) => h.ot_id === otId)
      .sort((a, b) => new Date(b.fecha_hora).getTime() - new Date(a.fecha_hora).getTime())
  }
}

/**
 * 6. Suscripción en Tiempo Real a public.orden_trabajo (Regla 10)
 * Escucha INSERT, UPDATE, DELETE en Supabase Realtime + sincronización instantánea entre pestañas/sesiones.
 */
export const subscribeToOrdenesTrabajoRealtime = ({
  onDatabaseChange,
  onChange,
  onStatusChange = () => {}
} = {}) => {
  const handleChangeCallback = onDatabaseChange || onChange || (() => {})
  // Este despliegue no tiene el servicio Realtime de Supabase: se consulta cada 15 s (solo con la pestaña visible) y el
  // callback hace una sincronización silenciosa. Sin WebSocket no hay errores de conexión en consola.
  onStatusChange('SUBSCRIBED')
  // Primero pregunta solo "cuántas hay y cuál fue la última modificación" (unos bytes); la lista completa (~240 KB) se vuelve a bajar solo si eso cambió.
  let marca = null
  const sondeo = setInterval(async () => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
    const { data, count, error } = await supabase
      .from('orden_trabajo')
      .select('updated_at', { count: 'exact' })
      .order('updated_at', { ascending: false })
      .limit(1)
    if (error) return
    const nueva = `${count}|${data?.[0]?.updated_at}`
    if (nueva === marca && !ultimaCargaFallo) return
    marca = nueva
    handleChangeCallback({ source: 'polling', eventType: 'POLL' })
  }, 15000)

  // Canal de sincronización instantánea entre sesiones/pestañas del navegador
  let broadcastChannel = null
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      broadcastChannel = new BroadcastChannel(REALTIME_BROADCAST_CHANNEL)
      broadcastChannel.onmessage = (event) => {
        if (event?.data) {
          handleChangeCallback({
            source: 'broadcast_channel',
            eventType: event.data.type,
            newRecord: event.data.record
          })
        }
      }
    }
  } catch {
    // ignore
  }

  const handleStorageEvent = (e) => {
    if (e.key === LOCAL_OT_STORAGE_KEY || e.key === LOCAL_HISTORIAL_STORAGE_KEY) {
      handleChangeCallback({
        source: 'storage_event',
        eventType: 'STORAGE_SYNC'
      })
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorageEvent)
  }

  return () => {
    clearInterval(sondeo)
    try {
      if (broadcastChannel) broadcastChannel.close()
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorageEvent)
    }
  }
}

/**
 * 7. Cálculo de Métricas del Dashboard conectadas directamente a orden_trabajo.estado (Reglas 17, 18, 19)
 *
 * - Regla 17: COUNT WHERE estado = 'Pendiente' | 'En curso' | 'Finalizada' (sin contadores manuales)
 * - Regla 18: OT Finalizadas del período utiliza estrictamente fecha_finalizacion dentro de dateRange
 * - Regla 19: OT Pendientes actuales y OT En curso actuales muestran el estado operacional actual
 *             independientemente del filtro temporal, respetando filtros estructurales (área, equipo, técnico).
 */
export const calculateOtDashboardMetrics = (
  ordenesList = [],
  dateRange = { start: null, end: null },
  structuralFilters = {}
) => {
  const { area = '', equipoId = '', tecnico = '' } = structuralFilters

  // Filtrar por atributos estructurales (área, equipo, técnico) si están activos
  const structurallyFiltered = (ordenesList || []).filter((ot) => {
    if (area) {
      const otArea = (ot.area || ot.equipo?.area || ot.ubicacion || '').toLowerCase()
      if (!otArea.includes(area.toLowerCase())) return false
    }
    if (equipoId) {
      if (ot.equipo_id !== equipoId) return false
    }
    if (tecnico) {
      const tecs = parseTecnicos(ot.tecnico)
      const match = tecs.some((t) => t.toLowerCase() === tecnico.toLowerCase())
      if (!match && !(ot.tecnico || '').toLowerCase().includes(tecnico.toLowerCase())) {
        return false
      }
    }
    return true
  })

  // Reglas 17 y 19: Indicadores operacionales actuales (independientes del filtro temporal)
  let pendientesActuales = 0
  let enCursoActuales = 0
  let finalizadasTotalesActuales = 0

  // Regla 18: OT Finalizadas del período según fecha_finalizacion
  let finalizadasEnPeriodo = 0
  let reportadasEnPeriodo = 0

  const hasDateFilter = Boolean(dateRange?.start || dateRange?.end)

  structurallyFiltered.forEach((ot) => {
    if (ot.estado === 'Pendiente') pendientesActuales++
    else if (ot.estado === 'En curso') enCursoActuales++
    else if (ot.estado === 'Finalizada') finalizadasTotalesActuales++

    // Conteo histórico de OT cerradas en el período usando exclusivamente fecha_finalizacion (Regla 18)
    if (ot.estado === 'Finalizada' && ot.fecha_finalizacion) {
      const fFin = new Date(ot.fecha_finalizacion)
      if (!isNaN(fFin.getTime())) {
        const afterStart = !dateRange?.start || fFin >= dateRange.start
        const beforeEnd = !dateRange?.end || fFin < dateRange.end
        if (afterStart && beforeEnd) {
          finalizadasEnPeriodo++
        }
      }
    } else if (ot.estado === 'Finalizada' && !hasDateFilter) {
      finalizadasEnPeriodo++
    }

    // Conteo histórico de OT reportadas en el período según fecha_reporte
    if (ot.fecha_reporte) {
      const fRep = new Date(ot.fecha_reporte)
      if (!isNaN(fRep.getTime())) {
        const afterStart = !dateRange?.start || fRep >= dateRange.start
        const beforeEnd = !dateRange?.end || fRep < dateRange.end
        if (afterStart && beforeEnd) {
          reportadasEnPeriodo++
        }
      }
    }
  })

  return {
    pendientesActuales,
    enCursoActuales,
    finalizadasTotalesActuales,
    finalizadasTotales: finalizadasTotalesActuales,
    abiertasActuales: pendientesActuales + enCursoActuales,
    finalizadasEnPeriodo,
    finalizadasPeriodo: finalizadasEnPeriodo,
    reportadasEnPeriodo,
    totalOrdenes: structurallyFiltered.length
  }
}

/**
 * 6. Consultar repuestos consumidos en una Orden de Trabajo (public.orden_trabajo_repuesto)
 */
export const fetchRepuestosDeOt = async (otId) => {
  if (!otId) return []
  try {
    const { data, error } = await supabase
      .from('orden_trabajo_repuesto')
      .select(`
        id,
        ot_id,
        repuesto_id,
        cantidad,
        precio_unitario,
        registrado_por,
        created_at,
        repuesto:repuesto_id (
          id,
          codigo,
          nombre,
          unidad_medida,
          precio_compra
        )
      `)
      .eq('ot_id', otId)
      .order('created_at', { ascending: true })

    if (error) {
      console.warn('Error al consultar repuestos de OT:', error)
      return []
    }
    return data || []
  } catch (err) {
    console.warn('Excepción al consultar repuestos de OT:', err)
    return []
  }
}

/**
 * 7. Registrar consumo de repuesto en una Orden de Trabajo con deducción de stock en inventario
 */
export const consumirRepuestoEnOt = async ({ otId, repuestoId, cantidad, tecnico }) => {
  if (!otId || !repuestoId || !cantidad || Number(cantidad) <= 0) {
    throw new Error('Debe especificar un repuesto válido y una cantidad mayor a 0.')
  }
  const cantNum = Number(cantidad)

  const { data, error } = await supabase.rpc('consumir_repuesto_ot', {
    p_ot_id: otId,
    p_repuesto_id: repuestoId,
    p_cantidad: cantNum,
    p_tecnico: tecnico || 'Técnico'
  })

  if (error) {
    throw new Error(error.message || 'No fue posible registrar el consumo del repuesto.')
  }
  return data
}

/**
 * 8. Eliminar una Orden de Trabajo (Exclusivo Administrador)
 * Limpia registros relacionados y sincroniza en tiempo real
 */
export const eliminarOrdenTrabajo = async (otId) => {
  if (!otId) throw new Error('ID de OT inválido')

  // 1. Intentar primero mediante RPC transaccional
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('eliminar_orden_trabajo', {
      p_ot_id: otId
    })

    if (!rpcError && rpcData && rpcData.ok) {
      // Eliminar de localStorage si existe
      try {
        if (localStorage.getItem(LOCAL_OT_STORAGE_KEY)) saveLocalOrdenes(getOrSeedLocalOrdenes().filter((item) => item.id !== otId))
      } catch {}

      broadcastOtSyncEvent('DELETE', { id: otId })
      return { success: true, otId, codigo: rpcData.codigo_ot }
    }

    if (rpcError) {
      console.warn('RPC eliminar_orden_trabajo falló o no existe, intentando directo:', rpcError.message)
    }
  } catch (errRpc) {
    console.warn('Excepción al invocar RPC eliminar_orden_trabajo:', errRpc)
  }

  // 2. Fallback: eliminación directa en public.orden_trabajo
  try {
    await supabase.from('orden_trabajo_estado_historial').delete().eq('ot_id', otId)
    await supabase.from('orden_trabajo_repuesto').delete().eq('ot_id', otId)
  } catch {}

  const { error } = await supabase
    .from('orden_trabajo')
    .delete()
    .eq('id', otId)

  if (error) {
    throw new Error('Error al eliminar la orden de trabajo: ' + (error.message || 'Error desconocido'))
  }

  // Limpiar respaldo local
  try {
    if (localStorage.getItem(LOCAL_OT_STORAGE_KEY)) saveLocalOrdenes(getOrSeedLocalOrdenes().filter((item) => item.id !== otId))
  } catch {}

  broadcastOtSyncEvent('DELETE', { id: otId })
  return { success: true, otId }
}

/**
 * 9. Emitir o revocar el Timbre VB° de Reparación en una OT de Servicio a Tercero.
 * Exclusivo de la cuenta acarrasco@aguacol.cl (validado por RPC + trigger en PostgreSQL).
 */
export const registrarVbOtTercero = async (
  otId,
  aprobado = true,
  observacion = '',
  equiposList = []
) => {
  if (!otId) throw new Error('ID de OT requerido.')

  const { data, error } = await supabase.rpc('registrar_vb_ot_tercero', {
    p_ot_id: otId,
    p_aprobado: Boolean(aprobado),
    p_observacion: String(observacion || '').trim() || null
  })

  if (error) {
    throw new Error(error.message || 'No fue posible registrar el timbre VB°.')
  }

  const enriched = enrichOrdenTrabajo(data, equiposList)
  broadcastOtSyncEvent('UPDATE', enriched)
  return enriched
}

/**
 * 9b. Emitir o revocar el Timbre de Validación para Envío a Reparación (Tercero).
 * Exclusivo de la cuenta acarrasco@aguacol.cl (validado por RPC + trigger en PostgreSQL).
 */
export const registrarEnvioOtTercero = async (
  otId,
  aprobado = true,
  observacion = '',
  equiposList = []
) => {
  if (!otId) throw new Error('ID de OT requerido.')

  const { data, error } = await supabase.rpc('registrar_envio_ot_tercero', {
    p_ot_id: otId,
    p_aprobado: Boolean(aprobado),
    p_observacion: String(observacion || '').trim() || null
  })

  if (error) {
    throw new Error(error.message || 'No fue posible registrar el timbre de envío a reparación.')
  }

  const enriched = enrichOrdenTrabajo(data, equiposList)
  broadcastOtSyncEvent('UPDATE', enriched)
  return enriched
}

export const MAX_OT_ADJUNTO_BYTES = 10 * 1024 * 1024 // 10 MB por archivo

export const formatBytesLegible = (bytes) => {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(2)} MB`
}

const readFileAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error(`No se pudo leer el archivo "${file.name}".`))
    reader.readAsDataURL(file)
  })

const compressImageDataUrl = (dataUrl, mimeType = 'image/jpeg', maxDim = 1600, quality = 0.84) =>
  new Promise((resolve) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      resolve({ dataUrl, mimeType })
      return
    }
    const img = new Image()
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width || 0
        const h = img.naturalHeight || img.height || 0
        if (!w || !h) {
          resolve({ dataUrl, mimeType })
          return
        }
        const scale = Math.min(1, maxDim / Math.max(w, h))
        const targetW = Math.max(1, Math.round(w * scale))
        const targetH = Math.max(1, Math.round(h * scale))
        const canvas = document.createElement('canvas')
        canvas.width = targetW
        canvas.height = targetH
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve({ dataUrl, mimeType })
          return
        }
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, targetW, targetH)
        ctx.drawImage(img, 0, 0, targetW, targetH)
        // Normalizar a JPEG para compatibilidad total con jsPDF (incluso si el origen era WEBP)
        const outMime = mimeType === 'image/png' && dataUrl.length < 700000 ? 'image/png' : 'image/jpeg'
        const outUrl =
          outMime === 'image/png'
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', quality)
        resolve({ dataUrl: outUrl, mimeType: outMime })
      } catch {
        resolve({ dataUrl, mimeType })
      }
    }
    img.onerror = () => resolve({ dataUrl, mimeType })
    img.src = dataUrl
  })

/**
 * Valida y prepara un File del navegador para guardarse en public.orden_trabajo_adjunto
 * y anexarse posteriormente al documento PDF de la OT.
 */
export const prepareArchivoAdjuntoFile = async (file) => {
  if (!file) throw new Error('Archivo inválido.')
  if (file.size > MAX_OT_ADJUNTO_BYTES) {
    throw new Error(
      `El archivo "${file.name}" supera el límite permitido de ${formatBytesLegible(MAX_OT_ADJUNTO_BYTES)}.`
    )
  }

  let tipoMime = (file.type || '').toLowerCase()
  const lowerName = String(file.name || '').toLowerCase()
  if (!tipoMime) {
    if (lowerName.endsWith('.pdf')) tipoMime = 'application/pdf'
    else if (lowerName.endsWith('.png')) tipoMime = 'image/png'
    else if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) tipoMime = 'image/jpeg'
    else if (lowerName.endsWith('.webp')) tipoMime = 'image/webp'
    else tipoMime = 'application/octet-stream'
  }

  let dataUrl = await readFileAsDataUrl(file)
  let finalBytes = file.size || 0

  if (tipoMime.startsWith('image/')) {
    const compressed = await compressImageDataUrl(dataUrl, tipoMime)
    dataUrl = compressed.dataUrl
    tipoMime = compressed.mimeType
    const b64Part = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl
    finalBytes = Math.round((b64Part.length * 3) / 4)
  }

  return {
    nombre_archivo: file.name || 'archivo',
    tipo_mime: tipoMime,
    tamano_bytes: finalBytes,
    contenido_base64: dataUrl
  }
}

/**
 * 10. Consultar archivos adjuntos de una Orden de Trabajo (public.orden_trabajo_adjunto)
 */
export const fetchAdjuntosDeOt = async (otId, includeContent = true) => {
  if (!otId) return []
  try {
    const cols = includeContent
      ? 'id,ot_id,nombre_archivo,tipo_mime,tamano_bytes,contenido_base64,subido_por,created_at'
      : 'id,ot_id,nombre_archivo,tipo_mime,tamano_bytes,subido_por,created_at'

    const { data, error } = await supabase
      .from('orden_trabajo_adjunto')
      .select(cols)
      .eq('ot_id', otId)
      .order('created_at', { ascending: true })

    if (error) {
      console.warn('Error al consultar adjuntos de OT:', error)
      return []
    }
    return data || []
  } catch (err) {
    console.warn('Excepción al consultar adjuntos de OT:', err)
    return []
  }
}

/**
 * 11. Guardar uno o varios archivos adjuntos preparados en public.orden_trabajo_adjunto
 */
export const uploadAdjuntosDeOt = async (otId, preparedFiles = [], subidoPor = '') => {
  if (!otId || !Array.isArray(preparedFiles) || preparedFiles.length === 0) return []

  const rows = preparedFiles.map((f) => ({
    ot_id: otId,
    nombre_archivo: f.nombre_archivo || 'archivo',
    tipo_mime: f.tipo_mime || 'application/octet-stream',
    tamano_bytes: Math.max(0, Math.round(Number(f.tamano_bytes) || 0)),
    contenido_base64: f.contenido_base64,
    subido_por: subidoPor || null
  }))

  const { data, error } = await supabase
    .from('orden_trabajo_adjunto')
    .insert(rows)
    .select('id,ot_id,nombre_archivo,tipo_mime,tamano_bytes,contenido_base64,subido_por,created_at')

  if (error) {
    throw new Error(error.message || 'No fue posible guardar los archivos adjuntos de la OT.')
  }
  return data || []
}

/**
 * 12. Eliminar un archivo adjunto de una Orden de Trabajo
 */
export const deleteAdjuntoDeOt = async (adjuntoId) => {
  if (!adjuntoId) throw new Error('ID de adjunto requerido.')
  const { error } = await supabase
    .from('orden_trabajo_adjunto')
    .delete()
    .eq('id', adjuntoId)

  if (error) {
    throw new Error(error.message || 'No fue posible eliminar el archivo adjunto.')
  }
  return true
}
