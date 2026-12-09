/**
 * Motor puro de cálculo, filtrado y validación para el módulo
 * KPI de Disponibilidad — Producción JJV (JJV Líneas 1–10 y Cloro).
 *
 * Reglas obligatorias:
 * 1. Fórmula: Disponibilidad (%) = [(Horas programadas − Horas detención imputables validadas) / Horas programadas] × 100
 * 2. Nunca asumir 24 horas diarias por defecto: si no hay planificación (> 0 h), mostrar "Sin datos" (null).
 * 3. Solo detenciones con estado_validacion === 'Validada' e impacto_productivo_confirmado === true reducen disponibilidad.
 * 4. Las horas operacionales nunca son negativas; si las detenciones superan lo programado se genera advertencia explícita.
 * 5. El KPI global es la razón de sumas (Σ programadas, Σ detenidas) de las unidades con información válida,
 *    NUNCA un promedio simple de porcentajes.
 * 6. Aislamiento estricto: solo procesa las 11 unidades oficiales de Producción JJV.
 */

export const UNIDADES_JJV_OFICIALES = [
  { codigo: 'JJV-L01', nombre: 'JJV Línea 1', orden: 1, tipo_unidad: 'linea_equipo' },
  { codigo: 'JJV-L02', nombre: 'JJV Línea 2', orden: 2, tipo_unidad: 'linea_equipo' },
  { codigo: 'JJV-L03', nombre: 'JJV Línea 3', orden: 3, tipo_unidad: 'linea_equipo' },
  { codigo: 'JJV-L04', nombre: 'JJV Línea 4', orden: 4, tipo_unidad: 'linea_equipo' },
  { codigo: 'JJV-L05', nombre: 'JJV Línea 5', orden: 5, tipo_unidad: 'linea_equipo' },
  { codigo: 'JJV-L06', nombre: 'JJV Línea 6', orden: 6, tipo_unidad: 'linea_equipo' },
  { codigo: 'JJV-L07', nombre: 'JJV Línea 7', orden: 7, tipo_unidad: 'linea_equipo' },
  { codigo: 'JJV-L08', nombre: 'JJV Línea 8', orden: 8, tipo_unidad: 'linea_equipo' },
  { codigo: 'JJV-L09', nombre: 'JJV Línea 9', orden: 9, tipo_unidad: 'linea_equipo' },
  { codigo: 'JJV-L10', nombre: 'JJV Línea 10', orden: 10, tipo_unidad: 'linea_equipo' },
  { codigo: 'JJV-CLORO', nombre: 'Cloro', orden: 11, tipo_unidad: 'agrupacion_logica' },
]

export const CODIGOS_JJV_VALIDOS = new Set(UNIDADES_JJV_OFICIALES.map((u) => u.codigo))

export const TURNOS_JJV = ['Mañana', 'Tarde', 'Noche', 'Jornada completa']

export const CAUSAS_DETENCION_JJV = [
  'Falla mecánica',
  'Falla eléctrica / control',
  'Falla neumática / hidráulica',
  'Falla térmica / sellado',
  'Falta de repuesto',
  'Servicio compartido (aire / energía / agua)',
  'Intervención preventiva planificada',
  'Otra causa validada',
]

export const MESES_ES = [
  { value: '01', label: 'Enero', short: 'Ene' },
  { value: '02', label: 'Febrero', short: 'Feb' },
  { value: '03', label: 'Marzo', short: 'Mar' },
  { value: '04', label: 'Abril', short: 'Abr' },
  { value: '05', label: 'Mayo', short: 'May' },
  { value: '06', label: 'Junio', short: 'Jun' },
  { value: '07', label: 'Julio', short: 'Jul' },
  { value: '08', label: 'Agosto', short: 'Ago' },
  { value: '09', label: 'Septiembre', short: 'Sep' },
  { value: '10', label: 'Octubre', short: 'Oct' },
  { value: '11', label: 'Noviembre', short: 'Nov' },
  { value: '12', label: 'Diciembre', short: 'Dic' },
]

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

/**
 * Normaliza una fecha ISO YYYY-MM-DD (sin desfases de zona horaria).
 */
export function normalizeIsoDate(val) {
  if (!val) return ''
  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getFullYear()
    const m = String(val.getMonth() + 1).padStart(2, '0')
    const d = String(val.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  const s = String(val).trim()
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`
  }
  return ''
}

/**
 * Calcula clave ISO de semana (YYYY-Www) desde YYYY-MM-DD en UTC puro.
 */
export function getIsoWeekKey(fechaIso) {
  const norm = normalizeIsoDate(fechaIso)
  if (!norm) return ''
  const [y, m, d] = norm.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  const dayNum = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil((((date - yearStart) / 86400000) + 1) / 7)
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

/**
 * Devuelve rango lunes–domingo (YYYY-MM-DD) de una semana ISO YYYY-Www.
 */
export function getIsoWeekDateRange(isoWeekKey) {
  const m = String(isoWeekKey || '').match(/^(\d{4})-W(\d{2})$/)
  if (!m) return { desde: '', hasta: '' }
  const year = Number(m[1])
  const week = Number(m[2])
  const jan4 = new Date(Date.UTC(year, 0, 4))
  const dayOfWeek = jan4.getUTCDay() || 7
  const mondayW1 = new Date(jan4)
  mondayW1.setUTCDate(jan4.getUTCDate() - (dayOfWeek - 1))
  const mondayTarget = new Date(mondayW1)
  mondayTarget.setUTCDate(mondayW1.getUTCDate() + (week - 1) * 7)
  const sundayTarget = new Date(mondayTarget)
  sundayTarget.setUTCDate(mondayTarget.getUTCDate() + 6)
  const fmt = (dt) =>
    `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
  return { desde: fmt(mondayTarget), hasta: fmt(sundayTarget) }
}

/**
 * Calcula fechaDesde y fechaHasta efectivas a partir de los filtros del dashboard JJV.
 */
export function resolvePeriodRange(filtros = {}) {
  const modo = filtros.modo || 'todo'

  if (modo === 'anio' && filtros.anio && filtros.anio !== 'todos') {
    const y = String(filtros.anio).trim()
    return { fechaDesde: `${y}-01-01`, fechaHasta: `${y}-12-31`, label: `Año ${y}` }
  }

  if (modo === 'mes' && filtros.anio && filtros.mes) {
    const y = Number(filtros.anio)
    const m = Number(filtros.mes)
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
    const mStr = String(m).padStart(2, '0')
    const mesObj = MESES_ES.find((x) => x.value === mStr)
    return {
      fechaDesde: `${y}-${mStr}-01`,
      fechaHasta: `${y}-${mStr}-${String(lastDay).padStart(2, '0')}`,
      label: `${mesObj ? mesObj.label : mStr} ${y}`,
    }
  }

  if (modo === 'semana' && filtros.semana) {
    const { desde, hasta } = getIsoWeekDateRange(filtros.semana)
    return {
      fechaDesde: desde,
      fechaHasta: hasta,
      label: desde && hasta ? `Semana ${filtros.semana} (${desde} a ${hasta})` : `Semana ${filtros.semana}`,
    }
  }

  if (modo === 'rango') {
    const d = normalizeIsoDate(filtros.fechaDesde)
    const h = normalizeIsoDate(filtros.fechaHasta)
    return {
      fechaDesde: d,
      fechaHasta: h,
      label: d && h ? `${d} al ${h}` : d ? `Desde ${d}` : h ? `Hasta ${h}` : 'Rango personalizado',
    }
  }

  return { fechaDesde: '', fechaHasta: '', label: 'Todo el historial' }
}

/**
 * Normaliza un nombre o código libre (p.ej. de Excel) al código oficial JJV-L01..JJV-L10 o JJV-CLORO.
 */
export function resolverCodigoUnidadJjv(texto) {
  if (!texto) return null
  const raw = String(texto).trim().toUpperCase()
  if (CODIGOS_JJV_VALIDOS.has(raw)) return raw

  const norm = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()

  if (norm === 'CLORO' || norm === 'GALPON CLORO' || norm === 'GALPON DE CLORO' || norm === 'LINEA CLORO' || norm === 'JJV CLORO') {
    return 'JJV-CLORO'
  }

  const m = norm.match(/(?:JJV\s*)?(?:LINEA|L)\s*0?(\d{1,2})\b/)
  if (m) {
    const num = parseInt(m[1], 10)
    if (num >= 1 && num <= 10) {
      return `JJV-L${String(num).padStart(2, '0')}`
    }
  }

  return null
}

/**
 * Normaliza turno válido de Producción JJV.
 */
export function normalizarTurnoJjv(texto) {
  const norm = String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
  if (!norm || norm.includes('completa') || norm.includes('dia') || norm === 'total') return 'Jornada completa'
  if (norm.includes('manana') || norm === 't1' || norm === 'turno 1' || norm === 'a') return 'Mañana'
  if (norm.includes('tarde') || norm === 't2' || norm === 'turno 2' || norm === 'b') return 'Tarde'
  if (norm.includes('noche') || norm === 't3' || norm === 'turno 3' || norm === 'c') return 'Noche'
  return 'Jornada completa'
}

/**
 * Verifica si una fecha YYYY-MM-DD cae dentro del rango [fechaDesde, fechaHasta].
 */
function inDateRange(fechaIso, fechaDesde, fechaHasta) {
  if (!fechaIso) return false
  if (fechaDesde && fechaIso < fechaDesde) return false
  if (fechaHasta && fechaIso > fechaHasta) return false
  return true
}

/**
 * Determina si una detención debe descontarse de la disponibilidad.
 * Solo detenciones con estado_validacion === 'Validada' e impacto_productivo_confirmado === true.
 */
export function esDetencionImputable(detencion) {
  if (!detencion) return false
  return detencion.estado_validacion === 'Validada' && detencion.impacto_productivo_confirmado === true
}

/**
 * Motor principal de consolidación de KPIs de Disponibilidad para Producción JJV.
 */
export function calcularKpisJjv({
  unidades = UNIDADES_JJV_OFICIALES,
  planificaciones = [],
  detenciones = [],
  filtros = {},
} = {}) {
  const catalogoBase = (Array.isArray(unidades) && unidades.length > 0 ? unidades : UNIDADES_JJV_OFICIALES)
    .filter((u) => CODIGOS_JJV_VALIDOS.has(u.codigo))
    .slice()
    .sort((a, b) => (Number(a.orden) || 99) - (Number(b.orden) || 99))

  const unidadFiltro = filtros.unidadCodigo && filtros.unidadCodigo !== 'todas' ? filtros.unidadCodigo : 'todas'
  const unidadesObjetivo =
    unidadFiltro === 'todas'
      ? catalogoBase
      : catalogoBase.filter((u) => u.codigo === unidadFiltro)

  const codigosObjetivo = new Set(unidadesObjetivo.map((u) => u.codigo))
  const { fechaDesde, fechaHasta, label: periodoLabel } = resolvePeriodRange(filtros)

  // Filtrado estricto por área JJV, unidad objetivo y fechas
  const planFiltrada = (Array.isArray(planificaciones) ? planificaciones : []).filter((p) => {
    if (!p || !codigosObjetivo.has(p.unidad_codigo)) return false
    const f = normalizeIsoDate(p.fecha)
    return inDateRange(f, fechaDesde, fechaHasta)
  })

  const detFiltrada = (Array.isArray(detenciones) ? detenciones : []).filter((d) => {
    if (!d || !codigosObjetivo.has(d.unidad_codigo)) return false
    const f = normalizeIsoDate(d.fecha)
    return inDateRange(f, fechaDesde, fechaHasta)
  })

  // Acumuladores por unidad
  const unitAccMap = new Map()
  for (const u of unidadesObjetivo) {
    unitAccMap.set(u.codigo, {
      codigo: u.codigo,
      nombre: u.nombre,
      orden: u.orden,
      tipo_unidad: u.tipo_unidad,
      equipo_id: u.equipo_id || null,
      ubicacion_tecnica_id: u.ubicacion_tecnica_id || null,
      horas_programadas: 0,
      horas_detenidas: 0,
      horas_operacionales: 0,
      disponibilidad_pct: null, // null => "Sin datos"
      sin_datos: true,
      excede_programadas: false,
      eventos_detencion: 0,
      eventos_no_imputables: 0,
      registros_planificacion: 0,
      dias_sin_produccion: new Set(),
      por_fecha_prog: new Map(),
      por_fecha_det: new Map(),
    })
  }

  for (const p of planFiltrada) {
    const acc = unitAccMap.get(p.unidad_codigo)
    if (!acc) continue
    const fecha = normalizeIsoDate(p.fecha)
    const sinProd = Boolean(p.sin_produccion)
    const horas = sinProd ? 0 : Math.max(0, Number(p.horas_programadas) || 0)

    acc.registros_planificacion += 1
    if (sinProd) {
      acc.dias_sin_produccion.add(fecha)
    } else {
      acc.horas_programadas = round2(acc.horas_programadas + horas)
      acc.por_fecha_prog.set(fecha, round2((acc.por_fecha_prog.get(fecha) || 0) + horas))
    }
  }

  const causasMap = new Map()

  for (const d of detFiltrada) {
    const acc = unitAccMap.get(d.unidad_codigo)
    if (!acc) continue

    if (!esDetencionImputable(d)) {
      acc.eventos_no_imputables += 1
      continue
    }

    const fecha = normalizeIsoDate(d.fecha)
    const horas = Math.max(0, Number(d.duracion_horas) || 0)
    if (horas <= 0) continue

    acc.horas_detenidas = round2(acc.horas_detenidas + horas)
    acc.eventos_detencion += 1
    acc.por_fecha_det.set(fecha, round2((acc.por_fecha_det.get(fecha) || 0) + horas))

    const causaKey = String(d.causa || '').trim()
    if (causaKey) {
      if (!causasMap.has(causaKey)) {
        causasMap.set(causaKey, { causa: causaKey, horas: 0, eventos: 0 })
      }
      const cItem = causasMap.get(causaKey)
      cItem.horas = round2(cItem.horas + horas)
      cItem.eventos += 1
    }
  }

  const advertencias = []
  let totalProgramadasGlobal = 0
  let totalDetenidasGlobalValidas = 0
  let totalDetenidasTodas = 0
  let totalEventosGlobal = 0
  let lineasConInformacion = 0

  const porUnidad = unidadesObjetivo.map((u) => {
    const acc = unitAccMap.get(u.codigo)
    const hProg = round2(acc.horas_programadas)
    const hDet = round2(acc.horas_detenidas)
    totalDetenidasTodas = round2(totalDetenidasTodas + hDet)
    totalEventosGlobal += acc.eventos_detencion

    // Verificar excesos puntuales por día (detención > horas programadas en esa fecha)
    let fechasConExceso = []
    for (const [fKey, fDet] of acc.por_fecha_det.entries()) {
      const fProg = acc.por_fecha_prog.get(fKey) || 0
      if (fDet > fProg) {
        fechasConExceso.push({ fecha: fKey, horas_detenidas: fDet, horas_programadas: fProg })
      }
    }

    const tieneDatos = hProg > 0
    let hOper = 0
    let dispPct = null
    let excede = false

    if (tieneDatos) {
      lineasConInformacion += 1
      excede = hDet > hProg || fechasConExceso.length > 0
      hOper = Math.max(0, round2(hProg - hDet))
      dispPct = round2((hOper / hProg) * 100)

      totalProgramadasGlobal = round2(totalProgramadasGlobal + hProg)
      totalDetenidasGlobalValidas = round2(totalDetenidasGlobalValidas + hDet)

      if (hDet > hProg) {
        advertencias.push({
          tipo: 'exceso_total',
          unidad_codigo: u.codigo,
          unidad_nombre: u.nombre,
          mensaje: `${u.nombre}: las horas de detención validadas (${hDet} h) superan las horas programadas (${hProg} h). Se limitó las horas operacionales a 0 h para revisión.`,
        })
      } else if (fechasConExceso.length > 0) {
        advertencias.push({
          tipo: 'exceso_diario',
          unidad_codigo: u.codigo,
          unidad_nombre: u.nombre,
          mensaje: `${u.nombre}: existen ${fechasConExceso.length} fecha(s) donde las detenciones superan la programación diaria (${fechasConExceso.map((x) => x.fecha).join(', ')}). Revisar planificación o imputación.`,
        })
      }
    } else {
      if (hDet > 0) {
        excede = true
        advertencias.push({
          tipo: 'detencion_sin_planificacion',
          unidad_codigo: u.codigo,
          unidad_nombre: u.nombre,
          mensaje: `${u.nombre}: registra ${hDet} h de detención validada sin horas productivas programadas en el período. Cargue su planificación para calcular disponibilidad.`,
        })
      }
    }

    return {
      codigo: u.codigo,
      nombre: u.nombre,
      orden: u.orden,
      tipo_unidad: u.tipo_unidad,
      equipo_id: u.equipo_id || null,
      ubicacion_tecnica_id: u.ubicacion_tecnica_id || null,
      horas_programadas: hProg,
      horas_detenidas: hDet,
      horas_operacionales: hOper,
      disponibilidad_pct: dispPct, // null => "Sin datos"
      sin_datos: !tieneDatos,
      excede_programadas: excede,
      fechas_con_exceso: fechasConExceso,
      eventos_detencion: acc.eventos_detencion,
      eventos_no_imputables: acc.eventos_no_imputables,
      registros_planificacion: acc.registros_planificacion,
      dias_sin_produccion: acc.dias_sin_produccion.size,
    }
  })

  // KPI Global ponderado (suma de horas de líneas con información válida, NUNCA promedio simple)
  const totalOperacionalesGlobal =
    totalProgramadasGlobal > 0 ? Math.max(0, round2(totalProgramadasGlobal - totalDetenidasGlobalValidas)) : 0
  const disponibilidadGlobal =
    totalProgramadasGlobal > 0 ? round2((totalOperacionalesGlobal / totalProgramadasGlobal) * 100) : null

  // Evolución mensual (agrupando por YYYY-MM sobre el conjunto filtrado o año seleccionado)
  const mesMap = new Map()
  const addMonth = (ym) => {
    if (!ym) return null
    if (!mesMap.has(ym)) {
      const [y, m] = ym.split('-')
      const mObj = MESES_ES.find((x) => x.value === m)
      mesMap.set(ym, {
        periodo: ym,
        label: mObj ? `${mObj.short} ${y}` : ym,
        horas_programadas: 0,
        horas_detenidas: 0,
      })
    }
    return mesMap.get(ym)
  }

  for (const p of planFiltrada) {
    if (p.sin_produccion) continue
    const f = normalizeIsoDate(p.fecha)
    if (!f) continue
    const item = addMonth(f.slice(0, 7))
    if (item) item.horas_programadas = round2(item.horas_programadas + Math.max(0, Number(p.horas_programadas) || 0))
  }

  for (const d of detFiltrada) {
    if (!esDetencionImputable(d)) continue
    const f = normalizeIsoDate(d.fecha)
    if (!f) continue
    const item = addMonth(f.slice(0, 7))
    if (item) item.horas_detenidas = round2(item.horas_detenidas + Math.max(0, Number(d.duracion_horas) || 0))
  }

  const evolucionMensual = Array.from(mesMap.values())
    .sort((a, b) => (a.periodo > b.periodo ? 1 : -1))
    .map((m) => {
      const tiene = m.horas_programadas > 0
      const hOp = tiene ? Math.max(0, round2(m.horas_programadas - m.horas_detenidas)) : 0
      return {
        ...m,
        horas_operacionales: hOp,
        disponibilidad_pct: tiene ? round2((hOp / m.horas_programadas) * 100) : null,
      }
    })

  // Distribución de detenciones por causa
  const totalHorasCausas = Array.from(causasMap.values()).reduce((s, x) => s + x.horas, 0)
  const distribucionCausas = Array.from(causasMap.values())
    .sort((a, b) => b.horas - a.horas)
    .map((c) => ({
      ...c,
      porcentaje: totalHorasCausas > 0 ? round2((c.horas / totalHorasCausas) * 100) : 0,
    }))

  return {
    periodoLabel,
    fechaDesde,
    fechaHasta,
    disponibilidadGlobal,
    totalHorasProgramadas: totalProgramadasGlobal,
    totalHorasDetenidasValidadas: totalDetenidasTodas,
    totalHorasDetenidasEnLineasConPlan: totalDetenidasGlobalValidas,
    totalHorasOperacionales: totalOperacionalesGlobal,
    totalEventosDetencion: totalEventosGlobal,
    lineasConInformacion,
    totalLineas: unidadesObjetivo.length,
    porUnidad,
    evolucionMensual,
    distribucionCausas,
    advertencias,
    planificacionesFiltradas: planFiltrada,
    detencionesFiltradas: detFiltrada,
  }
}

/**
 * Valida y prepara tramos diarios/por turno cuando una detención cruza varios días, turnos o líneas afectadas.
 */
export function prepararTramosDetencion(tramos = [], metadatosComunes = {}) {
  const resultado = []
  const errores = []

  for (let i = 0; i < tramos.length; i++) {
    const t = tramos[i]
    const codigo = resolverCodigoUnidadJjv(t.unidad_codigo)
    const fecha = normalizeIsoDate(t.fecha)
    const turno = TURNOS_JJV.includes(t.turno) ? t.turno : normalizarTurnoJjv(t.turno)
    const horas = round2(Number(t.duracion_horas))

    if (!codigo) {
      errores.push(`Tramo #${i + 1}: unidad productiva JJV inválida.`)
      continue
    }
    if (!fecha) {
      errores.push(`Tramo #${i + 1}: fecha inválida.`)
      continue
    }
    if (!Number.isFinite(horas) || horas <= 0 || horas > 24) {
      errores.push(`Tramo #${i + 1}: duración debe ser mayor a 0 y hasta 24 horas.`)
      continue
    }

    resultado.push({
      unidad_codigo: codigo,
      fecha,
      turno,
      duracion_horas: horas,
      impacto_productivo_confirmado: metadatosComunes.impacto_productivo_confirmado !== false,
      estado_validacion: metadatosComunes.estado_validacion || 'Validada',
      causa: String(t.causa || metadatosComunes.causa || 'Falla mecánica').trim(),
      orden_trabajo_id: metadatosComunes.orden_trabajo_id || null,
      equipo_afectado_id: metadatosComunes.equipo_afectado_id || null,
      descripcion: String(t.descripcion || metadatosComunes.descripcion || '').trim().slice(0, 1000),
      observaciones: String(t.observaciones || metadatosComunes.observaciones || '').trim().slice(0, 1000),
    })
  }

  return { tramos: resultado, errores }
}
