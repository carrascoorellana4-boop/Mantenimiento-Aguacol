import { supabase } from '../lib/supabase'
import {
  UNIDADES_JJV_OFICIALES,
  CODIGOS_JJV_VALIDOS,
  TURNOS_JJV,
  CAUSAS_DETENCION_JJV,
  MESES_ES,
  normalizeIsoDate,
  getIsoWeekKey,
  getIsoWeekDateRange,
  resolvePeriodRange,
  resolverCodigoUnidadJjv,
  normalizarTurnoJjv,
  esDetencionImputable,
  calcularKpisJjv,
  prepararTramosDetencion,
} from '../lib/disponibilidadJjvCalc'

export {
  UNIDADES_JJV_OFICIALES,
  CODIGOS_JJV_VALIDOS,
  TURNOS_JJV,
  CAUSAS_DETENCION_JJV,
  MESES_ES,
  normalizeIsoDate,
  getIsoWeekKey,
  getIsoWeekDateRange,
  resolvePeriodRange,
  resolverCodigoUnidadJjv,
  normalizarTurnoJjv,
  esDetencionImputable,
  calcularKpisJjv,
  prepararTramosDetencion,
}

/**
 * Obtiene el catálogo oficial de las 11 unidades productivas de Producción JJV
 * (JJV Líneas 1..10 + Cloro) desde PostgreSQL.
 */
export async function fetchUnidadesJjv() {
  const { data, error } = await supabase
    .from('kpi_unidad_jjv')
    .select('codigo, nombre, orden, tipo_unidad, equipo_id, ubicacion_tecnica_id, descripcion, activa')
    .eq('activa', true)
    .order('orden', { ascending: true })

  if (error) {
    throw new Error(`No se pudo cargar catálogo de unidades JJV: ${error.message}`)
  }

  return (data && data.length > 0 ? data : UNIDADES_JJV_OFICIALES).filter((u) =>
    CODIGOS_JJV_VALIDOS.has(u.codigo)
  )
}

/**
 * Obtiene el mapeo real de UUIDs de equipos (líneas principales, componentes hijos y activos de Cloro)
 * hacia las 11 unidades KPI de Producción JJV.
 */
export async function fetchMapeoEquiposJjv() {
  const { data, error } = await supabase
    .from('kpi_unidad_jjv_equipo')
    .select('unidad_codigo, equipo_id, es_principal')

  if (error) {
    throw new Error(`No se pudo cargar mapeo de equipos JJV: ${error.message}`)
  }

  return data || []
}

/**
 * Obtiene planificación operacional diaria de Producción JJV (tabla independiente de Plásticos).
 */
export async function fetchPlanificacionJjv() {
  const { data, error } = await supabase
    .from('jjv_planificacion_diaria')
    .select('*')
    .order('fecha', { ascending: false })
    .order('unidad_codigo', { ascending: true })

  if (error) {
    throw new Error(`No se pudo cargar planificación operacional JJV: ${error.message}`)
  }

  return (data || []).filter((p) => CODIGOS_JJV_VALIDOS.has(p.unidad_codigo))
}

/**
 * Obtiene detenciones validadas y omitidas de Producción JJV.
 */
export async function fetchDetencionesJjv() {
  const { data, error } = await supabase
    .from('jjv_detencion_validada')
    .select('*')
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(`No se pudo cargar detenciones validadas JJV: ${error.message}`)
  }

  return (data || []).filter((d) => CODIGOS_JJV_VALIDOS.has(d.unidad_codigo))
}

/**
 * Consulta órdenes de trabajo de Producción JJV y Cloro (SOLO LECTURA — jamás modifica orden_trabajo).
 * Resuelve la línea productiva principal estrictamente mediante los UUID reales mapeados en
 * kpi_unidad_jjv_equipo, equipo_padre_id y ubicacion_tecnica_id de Cloro.
 */
export async function fetchOtsJjvCandidatas({ unidades = [], mapeoEquipos = [], equiposList = [], detenciones = [] } = {}) {
  const equipoToUnidad = new Map()
  for (const m of mapeoEquipos) {
    if (m.equipo_id && CODIGOS_JJV_VALIDOS.has(m.unidad_codigo)) {
      equipoToUnidad.set(m.equipo_id, m.unidad_codigo)
    }
  }
  for (const u of unidades) {
    if (u.equipo_id && CODIGOS_JJV_VALIDOS.has(u.codigo)) {
      equipoToUnidad.set(u.equipo_id, u.codigo)
    }
  }

  const cloroUnit = unidades.find((u) => u.codigo === 'JJV-CLORO')
  const cloroUbicacionId = cloroUnit?.ubicacion_tecnica_id || null

  // Mapa auxiliar equipo_id -> info desde equiposList para resolver jerarquía de 2+ niveles
  const eqById = new Map()
  for (const eq of equiposList || []) {
    if (eq?.id) eqById.set(eq.id, eq)
  }

  const resolverUnidadPorEquipo = (eqObj, equipoId) => {
    const id = equipoId || eqObj?.id
    if (id && equipoToUnidad.has(id)) return equipoToUnidad.get(id)

    let current = eqObj || (id ? eqById.get(id) : null)
    let depth = 0
    while (current && depth < 5) {
      if (current.id && equipoToUnidad.has(current.id)) return equipoToUnidad.get(current.id)
      if (cloroUbicacionId && current.ubicacion_tecnica_id === cloroUbicacionId) return 'JJV-CLORO'
      if (current.equipo_padre_id) {
        if (equipoToUnidad.has(current.equipo_padre_id)) return equipoToUnidad.get(current.equipo_padre_id)
        current = eqById.get(current.equipo_padre_id) || null
      } else {
        break
      }
      depth += 1
    }
    return null
  }

  const { data, error } = await supabase
    .from('orden_trabajo')
    .select(`
      id,
      numero_ot,
      codigo_ot,
      equipo_id,
      equipo_solicitado,
      ubicacion,
      area,
      trabajo,
      tecnico,
      estado,
      es_servicio_tercero,
      condicion_linea,
      tiempo_detencion_minutos,
      fecha_reporte,
      fecha_hora_inicio_trabajo,
      fecha_hora_fin_trabajo,
      solicitante_nombre,
      solicitante_area,
      equipo:equipo_id (
        id,
        codigo,
        nombre,
        area,
        equipo_padre_id,
        ubicacion_tecnica_id
      )
    `)
    .ilike('estado', 'finalizada')
    .order('id', { ascending: false })
    .limit(500)

  if (error) {
    throw new Error(`No se pudieron consultar OTs de Producción JJV: ${error.message}`)
  }

  // Indexar detenciones ya registradas por orden_trabajo_id
  const detPorOt = new Map()
  for (const d of detenciones || []) {
    if (!d.orden_trabajo_id) continue
    if (!detPorOt.has(d.orden_trabajo_id)) detPorOt.set(d.orden_trabajo_id, [])
    detPorOt.get(d.orden_trabajo_id).push(d)
  }

  const unidadNombreByCod = new Map(
    (unidades.length ? unidades : UNIDADES_JJV_OFICIALES).map((u) => [u.codigo, u.nombre])
  )

  return (data || [])
    .map((ot) => {
      if (ot.es_servicio_tercero) return null // Las OT de Servicio a Tercero no suman tiempo
      const unidadCodigo = resolverUnidadPorEquipo(ot.equipo, ot.equipo_id)
      if (!unidadCodigo) return null // Aislamiento estricto: ignora Plásticos y otros activos no JJV/Cloro

      const condicion = String(ot.condicion_linea || '').trim().toLowerCase()
      const indicaLineaDetenida = condicion === 'línea detenida' || condicion === 'linea detenida'
      const minutos = Number(ot.tiempo_detencion_minutos) || 0
      const detsAsociadas = detPorOt.get(ot.id) || []
      const yaValidada = detsAsociadas.some((d) => d.estado_validacion === 'Validada')
      const yaOmitida = !yaValidada && detsAsociadas.some((d) => d.estado_validacion === 'Omitida')

      // Mostrar OTs de JJV/Cloro con tiempo de detención o línea detenida (o ya gestionadas)
      if (!indicaLineaDetenida && minutos <= 0 && detsAsociadas.length === 0) return null

      const fechaBase = normalizeIsoDate(
        ot.fecha_hora_inicio_trabajo || ot.fecha_reporte || ot.fecha_hora_fin_trabajo || new Date().toISOString().slice(0, 10)
      )

      return {
        ...ot,
        unidad_codigo_sugerida: unidadCodigo,
        unidad_nombre_sugerida: unidadNombreByCod.get(unidadCodigo) || unidadCodigo,
        equipo_display: ot.equipo?.nombre || ot.equipo_solicitado || 'Equipo JJV',
        equipo_codigo_display: ot.equipo?.codigo || '',
        es_componente_hijo: Boolean(ot.equipo?.equipo_padre_id),
        indica_linea_detenida: indicaLineaDetenida,
        minutos_reportados: minutos,
        horas_sugeridas: minutos > 0 ? Number((minutos / 60).toFixed(2)) : 0,
        fecha_sugerida: fechaBase,
        detenciones_asociadas: detsAsociadas,
        ya_validada: yaValidada,
        ya_omitida: yaOmitida,
      }
    })
    .filter(Boolean)
}

/**
 * Crea o actualiza una planificación diaria/turno para una unidad JJV (Exclusivo Administrador).
 */
export async function guardarPlanificacionJjv(payload, usuarioNombre = '') {
  const unidad_codigo = resolverCodigoUnidadJjv(payload.unidad_codigo)
  if (!unidad_codigo) throw new Error('Unidad productiva JJV no válida.')

  const fecha = normalizeIsoDate(payload.fecha)
  if (!fecha) throw new Error('Debe seleccionar una fecha válida.')

  const turno = TURNOS_JJV.includes(payload.turno) ? payload.turno : normalizarTurnoJjv(payload.turno)
  const sin_produccion = Boolean(payload.sin_produccion)
  const horas_programadas = sin_produccion ? 0 : Number(payload.horas_programadas)

  if (!sin_produccion && (!Number.isFinite(horas_programadas) || horas_programadas < 0 || horas_programadas > 24)) {
    throw new Error('Las horas programadas deben estar entre 0 y 24.')
  }

  const record = {
    unidad_codigo,
    fecha,
    turno,
    horas_programadas: Number(horas_programadas.toFixed(2)),
    sin_produccion,
    observaciones: String(payload.observaciones || '').trim().slice(0, 1000) || null,
    origen: payload.origen === 'Excel' ? 'Excel' : 'Manual',
    registrado_por_nombre: usuarioNombre || null,
    updated_at: new Date().toISOString(),
  }

  if (payload.id) {
    const { data, error } = await supabase
      .from('jjv_planificacion_diaria')
      .update(record)
      .eq('id', payload.id)
      .select()
      .single()
    if (error) throw new Error(error.message)
    return data
  }

  const { data, error } = await supabase
    .from('jjv_planificacion_diaria')
    .upsert([record], { onConflict: 'unidad_codigo,fecha,turno' })
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}

/**
 * Guarda en lote planificación operacional importada desde Excel (idempotente por unidad+fecha+turno).
 */
export async function guardarLotePlanificacionJjv(filas = [], usuarioNombre = '') {
  if (!Array.isArray(filas) || filas.length === 0) {
    throw new Error('No hay filas válidas para importar.')
  }

  // Deduplicar dentro del mismo lote por (unidad_codigo, fecha, turno)
  const dedupMap = new Map()
  for (const f of filas) {
    const key = `${f.unidad_codigo}|${f.fecha}|${f.turno}`
    dedupMap.set(key, {
      unidad_codigo: f.unidad_codigo,
      fecha: f.fecha,
      turno: f.turno,
      horas_programadas: f.sin_produccion ? 0 : Number(Number(f.horas_programadas).toFixed(2)),
      sin_produccion: Boolean(f.sin_produccion),
      observaciones: String(f.observaciones || '').trim().slice(0, 1000) || null,
      origen: 'Excel',
      registrado_por_nombre: usuarioNombre || null,
      updated_at: new Date().toISOString(),
    })
  }

  const payload = Array.from(dedupMap.values())
  const { data, error } = await supabase
    .from('jjv_planificacion_diaria')
    .upsert(payload, { onConflict: 'unidad_codigo,fecha,turno' })
    .select()

  if (error) throw new Error(`Error importando planificación JJV: ${error.message}`)
  return data || []
}

/**
 * Elimina un registro de planificación operacional JJV (Exclusivo Administrador).
 */
export async function eliminarPlanificacionJjv(id) {
  const { error } = await supabase.from('jjv_planificacion_diaria').delete().eq('id', id)
  if (error) throw new Error(`No se pudo eliminar planificación: ${error.message}`)
}

/**
 * Registra o actualiza una detención validada (u omitida) en Producción JJV.
 * Permite guardar 1 o varios tramos (cruces de día/turno o equipos compartidos que afectan varias líneas).
 */
export async function guardarDetencionesJjv(tramos = [], metadatosComunes = {}, usuarioNombre = '') {
  const { tramos: preparados, errores } = prepararTramosDetencion(tramos, metadatosComunes)
  if (errores.length > 0) {
    throw new Error(errores.join(' '))
  }
  if (preparados.length === 0) {
    throw new Error('Debe ingresar al menos un tramo de detención válido.')
  }

  const rows = preparados.map((t) => ({
    ...t,
    validado_por_nombre: usuarioNombre || null,
    updated_at: new Date().toISOString(),
  }))

  const { data, error } = await supabase
    .from('jjv_detencion_validada')
    .insert(rows)
    .select()

  if (error) {
    if (error.code === '23505') {
      throw new Error('Esta orden de trabajo ya tiene una detención registrada para esa misma unidad, fecha y turno (evitando doble descuento).')
    }
    throw new Error(`No se pudo guardar la detención: ${error.message}`)
  }

  return data || []
}

/**
 * Elimina una detención validada de Producción JJV (Exclusivo Administrador).
 */
export async function eliminarDetencionJjv(id) {
  const { error } = await supabase.from('jjv_detencion_validada').delete().eq('id', id)
  if (error) throw new Error(`No se pudo eliminar la detención: ${error.message}`)
}

/**
 * Parsea un archivo Excel (.xlsx/.xls/.csv) de planificación operacional para Producción JJV.
 * Columnas aceptadas: Fecha, Unidad/Línea, Turno, Horas programadas, Sin producción, Observaciones.
 */
export async function parseExcelPlanificacionJjv(file) {
  const XLSX = await import('xlsx')
  const buffer = await file.arrayBuffer()
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false })
  const sheetName = wb.SheetNames[0]
  if (!sheetName) throw new Error('El archivo Excel no contiene hojas.')
  const ws = wb.Sheets[sheetName]
  const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '' })

  const validas = []
  const rechazadas = []

  const pickField = (row, patterns) => {
    for (const [k, v] of Object.entries(row)) {
      const kn = String(k)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
      if (patterns.some((p) => kn.includes(p))) return v
    }
    return ''
  }

  const parseExcelDateValue = (val) => {
    if (typeof val === 'number' && val > 20000) {
      const dt = new Date(Math.round((val - 25569) * 86400) * 1000)
      return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
    }
    return normalizeIsoDate(val)
  }

  rawRows.forEach((row, idx) => {
    const filaNum = idx + 2
    const fechaRaw = pickField(row, ['fecha'])
    const unidadRaw = pickField(row, ['unidad', 'linea', 'equipo'])
    const turnoRaw = pickField(row, ['turno'])
    const horasRaw = pickField(row, ['horas', 'programad'])
    const sinProdRaw = pickField(row, ['sin prod', 'sin_prod', 'detenid', 'parada'])
    const obsRaw = pickField(row, ['observ', 'nota', 'coment'])

    const fecha = parseExcelDateValue(fechaRaw)
    const unidad_codigo = resolverCodigoUnidadJjv(unidadRaw)
    const turno = normalizarTurnoJjv(turnoRaw)
    const sinProdStr = String(sinProdRaw || '').trim().toLowerCase()
    const sin_produccion =
      sinProdStr === 'si' ||
      sinProdStr === 'sí' ||
      sinProdStr === 'true' ||
      sinProdStr === '1' ||
      sinProdStr === 'x'
    const horasNum = sin_produccion ? 0 : Number(String(horasRaw).replace(',', '.'))

    if (!fecha) {
      rechazadas.push({ fila: filaNum, motivo: `Fecha inválida (${fechaRaw || 'vacía'})` })
      return
    }
    if (!unidad_codigo) {
      rechazadas.push({ fila: filaNum, motivo: `Unidad no reconocida en Producción JJV (${unidadRaw || 'vacía'})` })
      return
    }
    if (!sin_produccion && (!Number.isFinite(horasNum) || horasNum < 0 || horasNum > 24)) {
      rechazadas.push({ fila: filaNum, motivo: `Horas programadas inválidas (${horasRaw})` })
      return
    }

    const uObj = UNIDADES_JJV_OFICIALES.find((u) => u.codigo === unidad_codigo)
    validas.push({
      unidad_codigo,
      unidad_nombre: uObj ? uObj.nombre : unidad_codigo,
      fecha,
      turno,
      horas_programadas: sin_produccion ? 0 : Number(horasNum.toFixed(2)),
      sin_produccion,
      observaciones: String(obsRaw || '').trim(),
    })
  })

  return { validas, rechazadas, totalLeidas: rawRows.length }
}

/**
 * Descarga plantilla Excel oficial para cargar planificación operacional de Producción JJV.
 */
export async function descargarPlantillaPlanificacionJjv() {
  const XLSX = await import('xlsx')
  const ejemplo = [
    {
      Fecha: '2026-12-10',
      'Unidad productiva': 'JJV Línea 1',
      Turno: 'Mañana',
      'Horas programadas': 8,
      'Sin producción': 'No',
      Observaciones: 'Turno productivo normal',
    },
    {
      Fecha: '2026-12-10',
      'Unidad productiva': 'JJV Línea 2',
      Turno: 'Jornada completa',
      'Horas programadas': 0,
      'Sin producción': 'Sí',
      Observaciones: 'Día sin producción programada',
    },
    {
      Fecha: '2026-12-10',
      'Unidad productiva': 'Cloro',
      Turno: 'Mañana',
      'Horas programadas': 8,
      'Sin producción': 'No',
      Observaciones: 'Envasado programado Galpón de Cloro',
    },
  ]

  const ws = XLSX.utils.json_to_sheet(ejemplo)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Planificacion_JJV')
  XLSX.writeFile(wb, 'Plantilla_Planificacion_Produccion_JJV.xlsx')
}
