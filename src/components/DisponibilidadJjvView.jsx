import { useState, useEffect, useMemo, useRef } from 'react'
import Icon from './Icon'
import './DisponibilidadKpi.css'
import './DisponibilidadJjv.css'
import {
  UNIDADES_JJV_OFICIALES,
  TURNOS_JJV,
  CAUSAS_DETENCION_JJV,
  MESES_ES,
  getIsoWeekKey,
  calcularKpisJjv,
  fetchUnidadesJjv,
  fetchMapeoEquiposJjv,
  fetchPlanificacionJjv,
  fetchDetencionesJjv,
  fetchOtsJjvCandidatas,
  guardarPlanificacionJjv,
  guardarLotePlanificacionJjv,
  eliminarPlanificacionJjv,
  guardarDetencionesJjv,
  eliminarDetencionJjv,
  parseExcelPlanificacionJjv,
  descargarPlantillaPlanificacionJjv,
} from '../services/disponibilidadJjvService'

const formatHoras = (val) => {
  const n = Number(val)
  if (!Number.isFinite(n)) return '0 h'
  return `${n.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} h`
}

const formatPct = (val) => {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return 'Sin datos'
  return `${Number(val).toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

const getPctVariant = (val) => {
  if (val === null || val === undefined) return 'sindatos'
  if (val >= 90) return 'optimo'
  if (val >= 80) return 'alerta'
  return 'critico'
}

const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function DisponibilidadJjvView({
  session = null,
  _session = null,
  isAdmin = false,
  equiposList = [],
  onBack,
  onBackToSelector,
}) {
  const currentSession = session || _session
  const usuarioNombre =
    currentSession?.user?.user_metadata?.full_name ||
    currentSession?.user?.email ||
    'Administrador'

  // Datos base (estrictamente tablas JJV)
  const [unidades, setUnidades] = useState(UNIDADES_JJV_OFICIALES)
  const [planificaciones, setPlanificaciones] = useState([])
  const [detenciones, setDetenciones] = useState([])
  const [otsCandidatas, setOtsCandidatas] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadingOts, setLoadingOts] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [activeTab, setActiveTab] = useState('resumen') // 'resumen' | 'planificacion' | 'detenciones'

  // Filtros del dashboard (Año, Mes, Semana, Rango personalizado, Línea específica o Toda el área)
  const currentYear = String(new Date().getFullYear())
  const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0')
  const [modoPeriodo, setModoPeriodo] = useState('todo') // 'todo' | 'anio' | 'mes' | 'semana' | 'rango'
  const [anioFiltro, setAnioFiltro] = useState(currentYear)
  const [mesFiltro, setMesFiltro] = useState(currentMonth)
  const [semanaFiltro, setSemanaFiltro] = useState(() => getIsoWeekKey(todayIso()))
  const [fechaDesde, setFechaDesde] = useState('')
  const [fechaHasta, setFechaHasta] = useState('')
  const [unidadFiltro, setUnidadFiltro] = useState('todas')

  // Formulario Planificación Operacional (Admin)
  const [planForm, setPlanForm] = useState({
    id: null,
    unidad_codigo: 'JJV-L01',
    fecha: todayIso(),
    turno: 'Mañana',
    horas_programadas: '8',
    sin_produccion: false,
    observaciones: '',
  })
  const [planTouched, setPlanTouched] = useState({})
  const [savingPlan, setSavingPlan] = useState(false)

  // Importación Excel Planificación JJV (Admin)
  const [excelPreview, setExcelPreview] = useState(null)
  const [importingExcel, setImportingExcel] = useState(false)
  const excelInputRef = useRef(null)

  // Formulario Detenciones / Validación OT (Admin)
  const [otEnValidacion, setOtEnValidacion] = useState(null)
  const [detFormMeta, setDetFormMeta] = useState({
    causa: CAUSAS_DETENCION_JJV[0],
    impacto_productivo_confirmado: true,
    descripcion: '',
    observaciones: '',
  })
  const [detTramos, setDetTramos] = useState([
    { unidad_codigo: 'JJV-L01', fecha: todayIso(), turno: 'Mañana', duracion_horas: '' },
  ])
  const [savingDet, setSavingDet] = useState(false)
  const [filtroOtEstado, setFiltroOtEstado] = useState('pendientes') // 'pendientes' | 'gestionadas' | 'todas'

  // Carga completa de datos JJV
  const cargarTodo = async () => {
    setLoading(true)
    setErrorMsg('')
    try {
      const [uData, mData, pData, dData] = await Promise.all([
        fetchUnidadesJjv(),
        fetchMapeoEquiposJjv(),
        fetchPlanificacionJjv(),
        fetchDetencionesJjv(),
      ])
      setUnidades(uData)
      setPlanificaciones(pData)
      setDetenciones(dData)

      setLoadingOts(true)
      try {
        const ots = await fetchOtsJjvCandidatas({
          unidades: uData,
          mapeoEquipos: mData,
          equiposList,
          detenciones: dData,
        })
        setOtsCandidatas(ots)
      } catch (otErr) {
        console.warn('No se pudieron cargar OTs JJV:', otErr)
      } finally {
        setLoadingOts(false)
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Error al cargar datos de KPI de Producción JJV.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargarTodo()
  }, [])

  // Años disponibles para selector
  const availableYears = useMemo(() => {
    const set = new Set([2025, 2026, new Date().getFullYear()])
    planificaciones.forEach((p) => p.fecha && set.add(Number(String(p.fecha).slice(0, 4))))
    detenciones.forEach((d) => d.fecha && set.add(Number(String(d.fecha).slice(0, 4))))
    return Array.from(set).filter(Number.isFinite).sort((a, b) => b - a)
  }, [planificaciones, detenciones])

  // Consolidación KPI en tiempo real
  const kpis = useMemo(() => {
    return calcularKpisJjv({
      unidades,
      planificaciones,
      detenciones,
      filtros: {
        modo: modoPeriodo,
        anio: anioFiltro,
        mes: mesFiltro,
        semana: semanaFiltro,
        fechaDesde,
        fechaHasta,
        unidadCodigo: unidadFiltro,
      },
    })
  }, [unidades, planificaciones, detenciones, modoPeriodo, anioFiltro, mesFiltro, semanaFiltro, fechaDesde, fechaHasta, unidadFiltro])

  const unidadNombreByCod = useMemo(() => {
    const m = new Map()
    unidades.forEach((u) => m.set(u.codigo, u.nombre))
    return m
  }, [unidades])

  const maxHorasDetLinea = useMemo(() => {
    return Math.max(1, ...kpis.porUnidad.map((u) => u.horas_detenidas || 0))
  }, [kpis.porUnidad])

  const otsPendientesCount = useMemo(
    () => otsCandidatas.filter((ot) => !ot.ya_validada && !ot.ya_omitida).length,
    [otsCandidatas]
  )

  const otsVisibles = useMemo(() => {
    if (filtroOtEstado === 'pendientes') return otsCandidatas.filter((o) => !o.ya_validada && !o.ya_omitida)
    if (filtroOtEstado === 'gestionadas') return otsCandidatas.filter((o) => o.ya_validada || o.ya_omitida)
    return otsCandidatas
  }, [otsCandidatas, filtroOtEstado])

  // Validación inline del formulario de planificación (on blur / submit)
  const planHorasNum = Number(planForm.horas_programadas)
  const planHorasInvalid =
    !planForm.sin_produccion &&
    (!Number.isFinite(planHorasNum) || planForm.horas_programadas === '' || planHorasNum < 0 || planHorasNum > 24)

  const handleGuardarPlan = async (e) => {
    e.preventDefault()
    if (!isAdmin) return
    setPlanTouched({ fecha: true, horas_programadas: true })
    if (!planForm.fecha || planHorasInvalid) return

    setSavingPlan(true)
    setErrorMsg('')
    setSuccessMsg('')
    try {
      await guardarPlanificacionJjv(planForm, usuarioNombre)
      setSuccessMsg(
        planForm.id
          ? 'Planificación operacional actualizada correctamente.'
          : 'Planificación operacional registrada correctamente.'
      )
      setPlanForm({
        id: null,
        unidad_codigo: planForm.unidad_codigo,
        fecha: planForm.fecha,
        turno: planForm.turno,
        horas_programadas: '8',
        sin_produccion: false,
        observaciones: '',
      })
      setPlanTouched({})
      await cargarTodo()
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo guardar la planificación.')
    } finally {
      setSavingPlan(false)
    }
  }

  const handleEditarPlan = (p) => {
    setPlanForm({
      id: p.id,
      unidad_codigo: p.unidad_codigo,
      fecha: p.fecha,
      turno: p.turno,
      horas_programadas: String(p.horas_programadas ?? 0),
      sin_produccion: Boolean(p.sin_produccion),
      observaciones: p.observaciones || '',
    })
    setPlanTouched({})
    setActiveTab('planificacion')
  }

  const handleEliminarPlan = async (id) => {
    if (!isAdmin) return
    if (!window.confirm('¿Eliminar este registro de planificación operacional JJV?')) return
    setErrorMsg('')
    setSuccessMsg('')
    try {
      await eliminarPlanificacionJjv(id)
      setSuccessMsg('Planificación eliminada.')
      await cargarTodo()
    } catch (err) {
      setErrorMsg(err?.message || 'Error al eliminar planificación.')
    }
  }

  const handleExcelSelect = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setErrorMsg('')
    try {
      const parsed = await parseExcelPlanificacionJjv(file)
      setExcelPreview(parsed)
    } catch (err) {
      setErrorMsg(err?.message || 'Error al leer la planilla Excel.')
    } finally {
      if (excelInputRef.current) excelInputRef.current.value = ''
    }
  }

  const handleConfirmarImportExcel = async () => {
    if (!isAdmin || !excelPreview?.validas?.length) return
    setImportingExcel(true)
    setErrorMsg('')
    setSuccessMsg('')
    try {
      const res = await guardarLotePlanificacionJjv(excelPreview.validas, usuarioNombre)
      setSuccessMsg(`Se importaron ${res.length} registro(s) de planificación operacional JJV.`)
      setExcelPreview(null)
      await cargarTodo()
    } catch (err) {
      setErrorMsg(err?.message || 'Error al importar planificación desde Excel.')
    } finally {
      setImportingExcel(false)
    }
  }

  // Preparar validación de una OT JJV/Cloro (sin modificar orden_trabajo)
  const handleSeleccionarOtParaValidar = (ot) => {
    setOtEnValidacion(ot)
    setDetFormMeta({
      causa: CAUSAS_DETENCION_JJV[0],
      impacto_productivo_confirmado: true,
      descripcion: ot.trabajo || '',
      observaciones: `Imputado desde OT ${ot.codigo_ot || ot.numero_ot || ''}`.trim(),
    })
    setDetTramos([
      {
        unidad_codigo: ot.unidad_codigo_sugerida,
        fecha: ot.fecha_sugerida || todayIso(),
        turno: 'Jornada completa',
        duracion_horas: ot.horas_sugeridas > 0 ? String(ot.horas_sugeridas) : '',
      },
    ])
  }

  const handleOmitirOt = async (ot) => {
    if (!isAdmin) return
    if (!window.confirm(`¿Marcar OT ${ot.codigo_ot || ot.numero_ot} como sin impacto productivo en Producción JJV?`)) return
    setSavingDet(true)
    setErrorMsg('')
    setSuccessMsg('')
    try {
      const dur = ot.horas_sugeridas > 0 ? ot.horas_sugeridas : 0.25
      await guardarDetencionesJjv(
        [
          {
            unidad_codigo: ot.unidad_codigo_sugerida,
            fecha: ot.fecha_sugerida || todayIso(),
            turno: 'Jornada completa',
            duracion_horas: dur,
          },
        ],
        {
          impacto_productivo_confirmado: false,
          estado_validacion: 'Omitida',
          causa: 'Sin impacto productivo',
          orden_trabajo_id: ot.id,
          equipo_afectado_id: ot.equipo_id || null,
          descripcion: ot.trabajo || '',
          observaciones: 'Omitida por administrador: sin detención productiva imputable.',
        },
        usuarioNombre
      )
      setSuccessMsg(`OT ${ot.codigo_ot || ot.numero_ot} marcada como omitida (no reduce disponibilidad).`)
      await cargarTodo()
    } catch (err) {
      setErrorMsg(err?.message || 'Error al omitir la OT.')
    } finally {
      setSavingDet(false)
    }
  }

  const handleAgregarTramo = () => {
    const last = detTramos[detTramos.length - 1] || {
      unidad_codigo: 'JJV-L01',
      fecha: todayIso(),
      turno: 'Mañana',
      duracion_horas: '',
    }
    setDetTramos([...detTramos, { ...last, duracion_horas: '' }])
  }

  const handleActualizarTramo = (idx, field, value) => {
    setDetTramos((prev) => prev.map((t, i) => (i === idx ? { ...t, [field]: value } : t)))
  }

  const handleQuitarTramo = (idx) => {
    setDetTramos((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))
  }

  const handleGuardarDetencion = async (e) => {
    e.preventDefault()
    if (!isAdmin) return
    setSavingDet(true)
    setErrorMsg('')
    setSuccessMsg('')
    try {
      const saved = await guardarDetencionesJjv(
        detTramos,
        {
          ...detFormMeta,
          estado_validacion: detFormMeta.impacto_productivo_confirmado ? 'Validada' : 'Omitida',
          orden_trabajo_id: otEnValidacion?.id || null,
          equipo_afectado_id: otEnValidacion?.equipo_id || null,
        },
        usuarioNombre
      )
      setSuccessMsg(
        `Se registraron ${saved.length} tramo(s) de detención en Producción JJV.`
      )
      setOtEnValidacion(null)
      setDetFormMeta({
        causa: CAUSAS_DETENCION_JJV[0],
        impacto_productivo_confirmado: true,
        descripcion: '',
        observaciones: '',
      })
      setDetTramos([{ unidad_codigo: 'JJV-L01', fecha: todayIso(), turno: 'Mañana', duracion_horas: '' }])
      await cargarTodo()
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo guardar la detención.')
    } finally {
      setSavingDet(false)
    }
  }

  const handleEliminarDetencion = async (id) => {
    if (!isAdmin) return
    if (!window.confirm('¿Eliminar este registro de detención de Producción JJV?')) return
    setErrorMsg('')
    setSuccessMsg('')
    try {
      await eliminarDetencionJjv(id)
      setSuccessMsg('Detención eliminada correctamente.')
      await cargarTodo()
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo eliminar la detención.')
    }
  }

  // Render SVG Evolución Mensual
  const renderEvolucionMensualSvg = () => {
    const data = kpis.evolucionMensual.filter((m) => m.disponibilidad_pct !== null)
    if (data.length === 0) {
      return (
        <div className="jjv-empty">
          Aún no hay meses con planificación operacional cargada para graficar la evolución mensual.
        </div>
      )
    }
    const w = Math.max(360, data.length * 76)
    const h = 210
    const padL = 42
    const padR = 24
    const padT = 22
    const padB = 34
    const innerW = w - padL - padR
    const innerH = h - padT - padB

    const pts = data.map((d, idx) => {
      const x = data.length === 1 ? padL + innerW / 2 : padL + (idx / (data.length - 1)) * innerW
      const y = padT + innerH - (Math.max(0, Math.min(100, d.disponibilidad_pct)) / 100) * innerH
      return { ...d, x, y }
    })

    const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

    return (
      <div className="jjv-svg-wrap">
        <svg
          className="jjv-svg-chart"
          viewBox={`0 0 ${w} ${h}`}
          role="img"
          aria-label="Evolución mensual de disponibilidad porcentual de Producción JJV"
        >
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = padT + innerH - (tick / 100) * innerH
            return (
              <g key={tick}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="rgba(148,163,184,0.16)" strokeDasharray="3,3" />
                <text x={padL - 8} y={y + 4} textAnchor="end" fill="#94a3b8" fontSize="10">
                  {tick}%
                </text>
              </g>
            )
          })}

          {pts.length > 1 && (
            <polyline fill="none" stroke="#34d399" strokeWidth="2.5" points={polyline} />
          )}

          {pts.map((p) => (
            <g key={p.periodo}>
              <circle cx={p.x} cy={p.y} r="5" fill="#10b981" stroke="#0f172a" strokeWidth="2" />
              <text x={p.x} y={p.y - 10} textAnchor="middle" fill="#e2e8f0" fontSize="10.5" fontWeight="700">
                {formatPct(p.disponibilidad_pct)}
              </text>
              <text x={p.x} y={h - 10} textAnchor="middle" fill="#94a3b8" fontSize="10.5">
                {p.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    )
  }

  return (
    <div className="disp-container">
      {/* CABECERA */}
      <header className="disp-header">
        <div className="disp-header-top">
          <div className="disp-title-wrap" style={{ flexWrap: 'wrap' }}>
            {onBackToSelector && (
              <button
                type="button"
                className="disp-btn-secondary"
                onClick={onBackToSelector}
              >
                <Icon n="left" size="1.05em" /> Volver a seleccionar área
              </button>
            )}
            {onBack && (
              <button type="button" className="disp-btn-secondary" onClick={onBack} title="Volver al inicio">
                <Icon n="home" size="1em" /> Inicio
              </button>
            )}
            <h1 className="disp-title">KPI de Disponibilidad — Producción JJV</h1>
          </div>

          <div className="disp-actions-bar">
            <button type="button" className="disp-btn-secondary" onClick={cargarTodo} disabled={loading}>
              <Icon n="refresh" size="1em" /> Actualizar
            </button>
            {isAdmin && (
              <button
                type="button"
                className="jjv-btn-emerald"
                onClick={() => setActiveTab('planificacion')}
              >
                <Icon n="calendar-check" size="1em" /> Gestionar Planificación
              </button>
            )}
          </div>
        </div>

        <p className="disp-subtitle">
          Indicadores independientes para las 10 líneas de Producción JJV y la unidad productiva de Cloro. Sin mezcla de datos con Mantenimiento de Plásticos.
        </p>

        <div className="disp-formula-banner">
          <div className="disp-formula-text" style={{ flexWrap: 'wrap' }}>
            <Icon n="chart" size="1.1em" />
            <span>Fórmula Producción JJV:</span>
            <span className="disp-formula-badge">
              Disponibilidad (%) = [(Horas programadas − Horas detención validadas) / Horas programadas] × 100
            </span>
          </div>
          <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
            Período activo: <strong style={{ color: '#e2e8f0' }}>{kpis.periodoLabel}</strong>
          </span>
        </div>
      </header>

      {/* MENSAJES DE ESTADO */}
      {errorMsg && (
        <div className="notice-banner notice-banner-error" role="alert">
          <Icon n="warn" />
          <span>{errorMsg}</span>
          <button type="button" className="notice-banner-close" onClick={() => setErrorMsg('')}>
            <Icon n="x" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="notice-banner notice-banner-success" role="status">
          <Icon n="check" />
          <span>{successMsg}</span>
          <button type="button" className="notice-banner-close" onClick={() => setSuccessMsg('')}>
            <Icon n="x" />
          </button>
        </div>
      )}

      {/* ADVERTENCIAS DE REVISIÓN (Detenciones > Programadas o sin planificación) */}
      {kpis.advertencias.length > 0 && (
        <div className="jjv-warn-box" role="alert">
          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
            <Icon n="warn" size="1.05em" /> Advertencias de revisión ({kpis.advertencias.length})
          </strong>
          {kpis.advertencias.map((w, idx) => (
            <div key={idx}>• {w.mensaje}</div>
          ))}
        </div>
      )}

      {/* FILTROS (Año, Mes, Semana, Rango personalizado, Línea específica / Toda el área) */}
      <search aria-label="Filtros de período y unidad productiva Producción JJV">
        <div className="jjv-filter-bar">
          <div className="jjv-filter-group">
            <label htmlFor="jjv-modo-periodo">Período</label>
            <select
              id="jjv-modo-periodo"
              className="jjv-select"
              value={modoPeriodo}
              onChange={(e) => setModoPeriodo(e.target.value)}
            >
              <option value="todo">Todo el historial</option>
              <option value="anio">Por año</option>
              <option value="mes">Por mes</option>
              <option value="semana">Por semana</option>
              <option value="rango">Rango personalizado</option>
            </select>
          </div>

          {(modoPeriodo === 'anio' || modoPeriodo === 'mes') && (
            <div className="jjv-filter-group" style={{ minWidth: '115px' }}>
              <label htmlFor="jjv-anio">Año</label>
              <select
                id="jjv-anio"
                className="jjv-select"
                value={anioFiltro}
                onChange={(e) => setAnioFiltro(e.target.value)}
              >
                {availableYears.map((y) => (
                  <option key={y} value={String(y)}>{y}</option>
                ))}
              </select>
            </div>
          )}

          {modoPeriodo === 'mes' && (
            <div className="jjv-filter-group" style={{ minWidth: '140px' }}>
              <label htmlFor="jjv-mes">Mes</label>
              <select
                id="jjv-mes"
                className="jjv-select"
                value={mesFiltro}
                onChange={(e) => setMesFiltro(e.target.value)}
              >
                {MESES_ES.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>
          )}

          {modoPeriodo === 'semana' && (
            <div className="jjv-filter-group" style={{ minWidth: '165px' }}>
              <label htmlFor="jjv-semana">Semana ISO</label>
              <input
                id="jjv-semana"
                type="week"
                className="jjv-input"
                value={semanaFiltro}
                onChange={(e) => setSemanaFiltro(e.target.value)}
              />
            </div>
          )}

          {modoPeriodo === 'rango' && (
            <>
              <div className="jjv-filter-group" style={{ minWidth: '150px' }}>
                <label htmlFor="jjv-desde">Desde</label>
                <input
                  id="jjv-desde"
                  type="date"
                  className="jjv-input"
                  value={fechaDesde}
                  onChange={(e) => setFechaDesde(e.target.value)}
                />
              </div>
              <div className="jjv-filter-group" style={{ minWidth: '150px' }}>
                <label htmlFor="jjv-hasta">Hasta</label>
                <input
                  id="jjv-hasta"
                  type="date"
                  className="jjv-input"
                  value={fechaHasta}
                  onChange={(e) => setFechaHasta(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="jjv-filter-group" style={{ minWidth: '215px' }}>
            <label htmlFor="jjv-unidad-filtro">Unidad productiva</label>
            <select
              id="jjv-unidad-filtro"
              className="jjv-select"
              value={unidadFiltro}
              onChange={(e) => setUnidadFiltro(e.target.value)}
            >
              <option value="todas">Toda el área Producción JJV (11 unidades)</option>
              {unidades.map((u) => (
                <option key={u.codigo} value={u.codigo}>{u.nombre}</option>
              ))}
            </select>
          </div>
        </div>
      </search>

      {/* A. INDICADORES GENERALES (6 tarjetas) */}
      <section className="jjv-kpi-grid" aria-label="Indicadores generales de Producción JJV">
        <div className="disp-kpi-card">
          <div className="disp-kpi-header">
            <span className="disp-kpi-label">Disponibilidad global JJV</span>
            <Icon n="target" size="1.15em" />
          </div>
          <div className="disp-kpi-value" style={{ fontSize: '1.85rem', fontWeight: 800 }}>
            {kpis.disponibilidadGlobal === null ? (
              <span style={{ color: '#94a3b8', fontSize: '1.35rem' }}>Sin datos</span>
            ) : (
              <span className={`jjv-pill jjv-pill-${getPctVariant(kpis.disponibilidadGlobal)}`} style={{ fontSize: '1.35rem', padding: '0.28rem 0.75rem' }}>
                {formatPct(kpis.disponibilidadGlobal)}
              </span>
            )}
          </div>
          <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
            Ponderado por horas programadas válidas
          </span>
        </div>

        <div className="disp-kpi-card">
          <div className="disp-kpi-header">
            <span className="disp-kpi-label">Horas programadas</span>
            <Icon n="calendar" size="1.15em" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: '#f8fafc' }}>
            {formatHoras(kpis.totalHorasProgramadas)}
          </div>
          <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
            Planificación operacional cargada
          </span>
        </div>

        <div className="disp-kpi-card">
          <div className="disp-kpi-header">
            <span className="disp-kpi-label">Detención validada</span>
            <Icon n="stop" size="1.15em" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: kpis.totalHorasDetenidasValidadas > 0 ? '#fca5a5' : '#f8fafc' }}>
            {formatHoras(kpis.totalHorasDetenidasValidadas)}
          </div>
          <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
            Solo eventos con impacto productivo confirmado
          </span>
        </div>

        <div className="disp-kpi-card">
          <div className="disp-kpi-header">
            <span className="disp-kpi-label">Horas operacionales</span>
            <Icon n="play" size="1.15em" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: '#6ee7b7' }}>
            {formatHoras(kpis.totalHorasOperacionales)}
          </div>
          <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
            Programadas − Detenciones validadas
          </span>
        </div>

        <div className="disp-kpi-card">
          <div className="disp-kpi-header">
            <span className="disp-kpi-label">Eventos de detención</span>
            <Icon n="warn" size="1.15em" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: '#f8fafc' }}>
            {kpis.totalEventosDetencion}
          </div>
          <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
            Detenciones validadas en el período
          </span>
        </div>

        <div className="disp-kpi-card">
          <div className="disp-kpi-header">
            <span className="disp-kpi-label">Líneas con información</span>
            <Icon n="list" size="1.15em" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: '#7dd3fc' }}>
            {kpis.lineasConInformacion} / {kpis.totalLineas}
          </div>
          <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
            Unidades con planificación &gt; 0 h
          </span>
        </div>
      </section>

      {/* PESTAÑAS */}
      <nav className="jjv-tabs" aria-label="Secciones de KPI Producción JJV">
        <button
          type="button"
          className={`jjv-tab-btn ${activeTab === 'resumen' ? 'active' : ''}`}
          onClick={() => setActiveTab('resumen')}
        >
          <Icon n="chart" size="1em" /> Resumen y Gráficos
        </button>
        <button
          type="button"
          className={`jjv-tab-btn ${activeTab === 'planificacion' ? 'active' : ''}`}
          onClick={() => setActiveTab('planificacion')}
        >
          <Icon n="calendar-check" size="1em" /> Planificación Operacional ({kpis.planificacionesFiltradas.length})
        </button>
        <button
          type="button"
          className={`jjv-tab-btn ${activeTab === 'detenciones' ? 'active' : ''}`}
          onClick={() => setActiveTab('detenciones')}
        >
          <Icon n="tools" size="1em" /> Detenciones y OTs JJV
          {isAdmin && otsPendientesCount > 0 && (
            <span className="jjv-tab-count">{otsPendientesCount}</span>
          )}
        </button>
      </nav>

      {/* ===================== TAB 1: RESUMEN Y GRÁFICOS ===================== */}
      {activeTab === 'resumen' && (
        <>
          {/* B. TABLA DISPONIBILIDAD POR LÍNEA (11 UNIDADES) */}
          <section className="jjv-panel">
            <div className="jjv-panel-header">
              <div>
                <h2 id="jjv-tabla-unidades-title" className="jjv-panel-title">
                  <Icon n="flask" size="1.1em" /> Disponibilidad por unidad productiva
                </h2>
                <p className="jjv-panel-subtitle">
                  Las unidades sin horas productivas programadas en el período se muestran como «Sin datos» (no se asumen 24 h ni 0% / 100%).
                </p>
              </div>
            </div>

            <div
              className="jjv-table-region"
              tabIndex={0}
              role="region"
              aria-labelledby="jjv-tabla-unidades-title"
            >
              <table className="jjv-table jjv-table-responsive">
                <caption>
                  Unidades productivas de Producción JJV — {kpis.periodoLabel}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Unidad productiva</th>
                    <th scope="col" className="jjv-num">Horas programadas</th>
                    <th scope="col" className="jjv-num">Horas detenidas</th>
                    <th scope="col" className="jjv-num">Horas operacionales</th>
                    <th scope="col" className="jjv-num">Disponibilidad</th>
                  </tr>
                </thead>
                <tbody>
                  {kpis.porUnidad.map((u) => {
                    const variant = getPctVariant(u.disponibilidad_pct)
                    return (
                      <tr key={u.codigo}>
                        <th scope="row">
                          <span>{u.nombre}</span>
                          {u.tipo_unidad === 'agrupacion_logica' && (
                            <span className="jjv-pill jjv-pill-cloro">Galpón Cloro</span>
                          )}
                          <span className="jjv-unit-code">
                            {u.codigo}
                            {u.dias_sin_produccion > 0 ? ` • ${u.dias_sin_produccion} día(s) sin prod.` : ''}
                          </span>
                        </th>
                        <td data-label="Horas programadas" className="jjv-num">
                          {u.sin_datos ? <span style={{ color: '#64748b' }}>—</span> : formatHoras(u.horas_programadas)}
                        </td>
                        <td data-label="Horas detenidas" className="jjv-num" style={{ color: u.horas_detenidas > 0 ? '#fca5a5' : undefined }}>
                          {formatHoras(u.horas_detenidas)}
                        </td>
                        <td data-label="Horas operacionales" className="jjv-num" style={{ color: u.sin_datos ? '#64748b' : '#6ee7b7' }}>
                          {u.sin_datos ? '—' : formatHoras(u.horas_operacionales)}
                        </td>
                        <td data-label="Disponibilidad" className="jjv-num">
                          <span className={`jjv-pill jjv-pill-${variant}`}>
                            {formatPct(u.disponibilidad_pct)}
                          </span>
                          {u.excede_programadas && (
                            <span
                              title="Las detenciones validadas superan las horas programadas en el período o fecha"
                              style={{ marginLeft: '0.4rem', color: '#fbbf24' }}
                            >
                              <Icon n="warn" size="1em" />
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* C. 4 GRÁFICOS */}
          <section className="jjv-charts-grid" aria-label="Gráficos de disponibilidad Producción JJV">
            {/* Gráfico 1: Disponibilidad porcentual por línea */}
            <div className="jjv-panel">
              <h3 className="jjv-panel-title">
                <Icon n="chart" size="1em" /> Disponibilidad porcentual por línea
              </h3>
              <div className="jjv-bar-list">
                {kpis.porUnidad.map((u) => {
                  const variant = getPctVariant(u.disponibilidad_pct)
                  const widthPct = u.disponibilidad_pct === null ? 0 : Math.max(0, Math.min(100, u.disponibilidad_pct))
                  return (
                    <div className="jjv-bar-row" key={u.codigo}>
                      <span className="jjv-bar-label" title={u.nombre}>{u.nombre}</span>
                      <div className="jjv-bar-track">
                        {u.disponibilidad_pct !== null && (
                          <div
                            className={`jjv-bar-fill jjv-bar-fill-${variant}`}
                            style={{ width: `${widthPct}%` }}
                          />
                        )}
                      </div>
                      <span className="jjv-bar-val" style={{ color: u.disponibilidad_pct === null ? '#64748b' : undefined }}>
                        {formatPct(u.disponibilidad_pct)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Gráfico 2: Horas de detención por línea */}
            <div className="jjv-panel">
              <h3 className="jjv-panel-title">
                <Icon n="stop" size="1em" /> Horas de detención validadas por línea
              </h3>
              <div className="jjv-bar-list">
                {kpis.porUnidad.map((u) => {
                  const widthPct = u.horas_detenidas > 0 ? Math.min(100, (u.horas_detenidas / maxHorasDetLinea) * 100) : 0
                  return (
                    <div className="jjv-bar-row" key={u.codigo}>
                      <span className="jjv-bar-label" title={u.nombre}>{u.nombre}</span>
                      <div className="jjv-bar-track">
                        {widthPct > 0 && (
                          <div className="jjv-bar-fill jjv-bar-fill-det" style={{ width: `${widthPct}%` }} />
                        )}
                      </div>
                      <span className="jjv-bar-val" style={{ color: u.horas_detenidas > 0 ? '#fca5a5' : '#64748b' }}>
                        {formatHoras(u.horas_detenidas)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Gráfico 3: Evolución mensual de disponibilidad */}
            <div className="jjv-panel">
              <h3 className="jjv-panel-title">
                <Icon n="calendar" size="1em" /> Evolución mensual de disponibilidad
              </h3>
              {renderEvolucionMensualSvg()}
            </div>

            {/* Gráfico 4: Distribución de detenciones por causa */}
            <div className="jjv-panel">
              <h3 className="jjv-panel-title">
                <Icon n="info" size="1em" /> Distribución de detenciones por causa validada
              </h3>
              {kpis.distribucionCausas.length === 0 ? (
                <div className="jjv-empty">
                  No existen detenciones clasificadas y validadas en el período seleccionado.
                </div>
              ) : (
                <div className="jjv-bar-list">
                  {kpis.distribucionCausas.map((c) => (
                    <div className="jjv-bar-row" key={c.causa} style={{ gridTemplateColumns: '155px 1fr 98px' }}>
                      <span className="jjv-bar-label" title={c.causa}>{c.causa}</span>
                      <div className="jjv-bar-track">
                        <div className="jjv-bar-fill jjv-bar-fill-causa" style={{ width: `${c.porcentaje}%` }} />
                      </div>
                      <span className="jjv-bar-val">
                        {formatHoras(c.horas)} ({c.porcentaje}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </>
      )}

      {/* ===================== TAB 2: PLANIFICACIÓN OPERACIONAL ===================== */}
      {activeTab === 'planificacion' && (
        <>
          {isAdmin && (
            <section className="jjv-panel">
              <div className="jjv-panel-header">
                <div>
                  <h2 className="jjv-panel-title">
                    <Icon n="plus" size="1.05em" />
                    {planForm.id ? 'Editar planificación operacional JJV' : 'Registrar planificación operacional diaria'}
                  </h2>
                  <p className="jjv-panel-subtitle">
                    Cada línea define sus propias horas productivas programadas. Los días sin producción programada no se contabilizan como fallas.
                  </p>
                </div>

                <div className="disp-actions-bar">
                  <button
                    type="button"
                    className="disp-btn-secondary"
                    onClick={descargarPlantillaPlanificacionJjv}
                  >
                    <Icon n="download" size="1em" /> Plantilla Excel JJV
                  </button>
                  <button
                    type="button"
                    className="disp-btn-secondary"
                    onClick={() => excelInputRef.current?.click()}
                  >
                    <Icon n="upload" size="1em" /> Importar Excel
                  </button>
                  <input
                    ref={excelInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleExcelSelect}
                    style={{ display: 'none' }}
                    aria-label="Seleccionar archivo Excel de planificación JJV"
                  />
                </div>
              </div>

              <form onSubmit={handleGuardarPlan} noValidate>
                <div className="jjv-form-grid">
                  <div className="jjv-form-field">
                    <label htmlFor="plan-unidad">Unidad productiva</label>
                    <select
                      id="plan-unidad"
                      className="jjv-select"
                      value={planForm.unidad_codigo}
                      onChange={(e) => setPlanForm((f) => ({ ...f, unidad_codigo: e.target.value }))}
                      required
                    >
                      {unidades.map((u) => (
                        <option key={u.codigo} value={u.codigo}>{u.nombre}</option>
                      ))}
                    </select>
                  </div>

                  <div className="jjv-form-field">
                    <label htmlFor="plan-fecha">Fecha</label>
                    <input
                      id="plan-fecha"
                      type="date"
                      className="jjv-input"
                      value={planForm.fecha}
                      onChange={(e) => setPlanForm((f) => ({ ...f, fecha: e.target.value }))}
                      onBlur={() => setPlanTouched((t) => ({ ...t, fecha: true }))}
                      aria-invalid={planTouched.fecha && !planForm.fecha ? 'true' : undefined}
                      required
                    />
                  </div>

                  <div className="jjv-form-field">
                    <label htmlFor="plan-turno">Turno</label>
                    <select
                      id="plan-turno"
                      className="jjv-select"
                      value={planForm.turno}
                      onChange={(e) => setPlanForm((f) => ({ ...f, turno: e.target.value }))}
                    >
                      {TURNOS_JJV.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>

                  <div className="jjv-form-field">
                    <label htmlFor="plan-horas">Horas programadas</label>
                    <input
                      id="plan-horas"
                      type="number"
                      step="0.25"
                      min="0"
                      max="24"
                      inputMode="decimal"
                      className="jjv-input"
                      value={planForm.sin_produccion ? '0' : planForm.horas_programadas}
                      disabled={planForm.sin_produccion}
                      onChange={(e) => setPlanForm((f) => ({ ...f, horas_programadas: e.target.value }))}
                      onBlur={() => setPlanTouched((t) => ({ ...t, horas_programadas: true }))}
                      aria-invalid={planTouched.horas_programadas && planHorasInvalid ? 'true' : undefined}
                      required={!planForm.sin_produccion}
                    />
                    {planTouched.horas_programadas && planHorasInvalid && (
                      <span className="jjv-field-error">Ingrese un valor entre 0 y 24 horas.</span>
                    )}
                  </div>

                  <div className="jjv-form-field">
                    <label className="jjv-checkbox-row">
                      <input
                        type="checkbox"
                        checked={planForm.sin_produccion}
                        onChange={(e) =>
                          setPlanForm((f) => ({
                            ...f,
                            sin_produccion: e.target.checked,
                            horas_programadas: e.target.checked ? '0' : f.horas_programadas || '8',
                          }))
                        }
                      />
                      <span>Sin producción programada</span>
                    </label>
                  </div>

                  <div className="jjv-form-field" style={{ gridColumn: '1 / -1' }}>
                    <label htmlFor="plan-obs">Observaciones (opcional)</label>
                    <input
                      id="plan-obs"
                      type="text"
                      maxLength={1000}
                      className="jjv-input"
                      placeholder="Ej.: Turno normal, cambio de formato, línea sin pedido..."
                      value={planForm.observaciones}
                      onChange={(e) => setPlanForm((f) => ({ ...f, observaciones: e.target.value }))}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.65rem', marginTop: '1rem', flexWrap: 'wrap' }}>
                  <button type="submit" className="jjv-btn-emerald" disabled={savingPlan}>
                    <Icon n="check" size="1em" />
                    {savingPlan ? 'Guardando...' : planForm.id ? 'Guardar cambios' : 'Registrar planificación'}
                  </button>
                  {planForm.id && (
                    <button
                      type="button"
                      className="disp-btn-secondary"
                      onClick={() =>
                        setPlanForm({
                          id: null,
                          unidad_codigo: 'JJV-L01',
                          fecha: todayIso(),
                          turno: 'Mañana',
                          horas_programadas: '8',
                          sin_produccion: false,
                          observaciones: '',
                        })
                      }
                    >
                      Cancelar edición
                    </button>
                  )}
                </div>
              </form>

              {/* Vista previa importación Excel */}
              {excelPreview && (
                <div className="jjv-warn-box" style={{ background: 'rgba(14,165,233,0.1)', borderColor: 'rgba(56,189,248,0.35)', color: '#e0f2fe' }}>
                  <strong>
                    Vista previa de importación Excel: {excelPreview.validas.length} fila(s) válidas de {excelPreview.totalLeidas}
                    {excelPreview.rechazadas.length > 0 ? ` (${excelPreview.rechazadas.length} rechazadas)` : ''}
                  </strong>
                  {excelPreview.rechazadas.slice(0, 5).map((r, i) => (
                    <div key={i} style={{ color: '#fca5a5' }}>• Fila {r.fila}: {r.motivo}</div>
                  ))}
                  <div style={{ display: 'flex', gap: '0.65rem', marginTop: '0.4rem' }}>
                    <button
                      type="button"
                      className="jjv-btn-emerald"
                      onClick={handleConfirmarImportExcel}
                      disabled={importingExcel || excelPreview.validas.length === 0}
                    >
                      <Icon n="upload" size="1em" />
                      {importingExcel ? 'Importando...' : `Confirmar carga (${excelPreview.validas.length})`}
                    </button>
                    <button type="button" className="disp-btn-secondary" onClick={() => setExcelPreview(null)}>
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Listado de planificación registrada */}
          <section className="jjv-panel">
            <h2 id="jjv-plan-list-title" className="jjv-panel-title">
              <Icon n="calendar" size="1.05em" /> Planificación operacional registrada ({kpis.planificacionesFiltradas.length})
            </h2>
            {kpis.planificacionesFiltradas.length === 0 ? (
              <div className="jjv-empty">
                No hay registros de planificación operacional cargados para el filtro seleccionado.
              </div>
            ) : (
              <div className="jjv-table-region" tabIndex={0} role="region" aria-labelledby="jjv-plan-list-title">
                <table className="jjv-table">
                  <thead>
                    <tr>
                      <th scope="col">Fecha</th>
                      <th scope="col">Unidad</th>
                      <th scope="col">Turno</th>
                      <th scope="col" className="jjv-num">Horas programadas</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Observaciones</th>
                      {isAdmin && <th scope="col">Acciones</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {kpis.planificacionesFiltradas.map((p) => (
                      <tr key={p.id}>
                        <td>{p.fecha}</td>
                        <th scope="row">{unidadNombreByCod.get(p.unidad_codigo) || p.unidad_codigo}</th>
                        <td>{p.turno}</td>
                        <td className="jjv-num">{formatHoras(p.horas_programadas)}</td>
                        <td>
                          {p.sin_produccion ? (
                            <span className="jjv-pill jjv-pill-sindatos">Sin producción</span>
                          ) : (
                            <span className="jjv-pill jjv-pill-optimo">Programada</span>
                          )}
                        </td>
                        <td>{p.observaciones || '—'}</td>
                        {isAdmin && (
                          <td>
                            <div style={{ display: 'flex', gap: '0.4rem' }}>
                              <button type="button" className="jjv-btn-ghost" onClick={() => handleEditarPlan(p)}>
                                <Icon n="edit" size="0.95em" /> Editar
                              </button>
                              <button type="button" className="jjv-btn-danger-ghost" onClick={() => handleEliminarPlan(p.id)}>
                                <Icon n="trash" size="0.95em" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* ===================== TAB 3: DETENCIONES Y OTs JJV ===================== */}
      {activeTab === 'detenciones' && (
        <>
          {/* Panel de OTs finalizadas de Producción JJV / Cloro (solo lectura sobre orden_trabajo) */}
          {isAdmin && (
            <section className="jjv-panel">
              <div className="jjv-panel-header">
                <div>
                  <h2 id="jjv-ots-title" className="jjv-panel-title">
                    <Icon n="list" size="1.05em" /> Órdenes de trabajo de Producción JJV y Cloro
                  </h2>
                  <p className="jjv-panel-subtitle">
                    Resolución estricta por activo real (JJV Líneas 1–10, componentes hijos y Galpón de Cloro). Las OTs originales nunca se modifican.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  {['pendientes', 'gestionadas', 'todas'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`jjv-tab-btn ${filtroOtEstado === st ? 'active' : ''}`}
                      onClick={() => setFiltroOtEstado(st)}
                    >
                      {st === 'pendientes'
                        ? `Pendientes (${otsPendientesCount})`
                        : st === 'gestionadas'
                          ? 'Gestionadas'
                          : `Todas (${otsCandidatas.length})`}
                    </button>
                  ))}
                </div>
              </div>

              {loadingOts ? (
                <div className="jjv-empty">Consultando órdenes de trabajo de Producción JJV...</div>
              ) : otsVisibles.length === 0 ? (
                <div className="jjv-empty">
                  No hay órdenes de trabajo finalizadas con detención pendiente de revisión para Producción JJV o Cloro.
                </div>
              ) : (
                <div className="jjv-table-region" tabIndex={0} role="region" aria-labelledby="jjv-ots-title">
                  <table className="jjv-table">
                    <thead>
                      <tr>
                        <th scope="col">OT</th>
                        <th scope="col">Fecha</th>
                        <th scope="col">Equipo / Componente</th>
                        <th scope="col">Unidad KPI</th>
                        <th scope="col">Trabajo</th>
                        <th scope="col" className="jjv-num">Detención rep.</th>
                        <th scope="col">Estado KPI</th>
                        <th scope="col">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {otsVisibles.map((ot) => (
                        <tr key={ot.id}>
                          <th scope="row">{ot.codigo_ot || `#${ot.numero_ot}`}</th>
                          <td>{ot.fecha_sugerida || '—'}</td>
                          <td>
                            {ot.equipo_display}
                            {ot.es_componente_hijo && (
                              <span className="jjv-unit-code">Componente → {ot.unidad_nombre_sugerida}</span>
                            )}
                          </td>
                          <td>{ot.unidad_nombre_sugerida}</td>
                          <td style={{ maxWidth: '280px' }}>{ot.trabajo || '—'}</td>
                          <td className="jjv-num">
                            {ot.horas_sugeridas > 0 ? formatHoras(ot.horas_sugeridas) : 'Sin tiempo'}
                          </td>
                          <td>
                            {ot.ya_validada ? (
                              <span className="jjv-pill jjv-pill-optimo">Validada</span>
                            ) : ot.ya_omitida ? (
                              <span className="jjv-pill jjv-pill-sindatos">Omitida</span>
                            ) : (
                              <span className="jjv-pill jjv-pill-alerta">Pendiente</span>
                            )}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="jjv-btn-emerald"
                                style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
                                onClick={() => handleSeleccionarOtParaValidar(ot)}
                              >
                                <Icon n="check" size="0.95em" /> Validar
                              </button>
                              {!ot.ya_validada && !ot.ya_omitida && (
                                <button
                                  type="button"
                                  className="jjv-btn-ghost"
                                  onClick={() => handleOmitirOt(ot)}
                                  disabled={savingDet}
                                >
                                  <Icon n="ban" size="0.95em" /> Omitir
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

          {/* Formulario de registro/validación de detenciones (soporta múltiples tramos/días/líneas) */}
          {isAdmin && (
            <section className="jjv-panel">
              <div className="jjv-panel-header">
                <div>
                  <h2 className="jjv-panel-title">
                    <Icon n="shield" size="1.05em" />
                    {otEnValidacion
                      ? `Validar detención desde OT ${otEnValidacion.codigo_ot || otEnValidacion.numero_ot}`
                      : 'Registrar detención validada en Producción JJV'}
                  </h2>
                  <p className="jjv-panel-subtitle">
                    Puede dividir una detención en múltiples tramos cuando cruce varios días/turnos o cuando un equipo compartido afecte varias líneas confirmadas.
                  </p>
                </div>
                {otEnValidacion && (
                  <button type="button" className="disp-btn-secondary" onClick={() => setOtEnValidacion(null)}>
                    Desvincular OT
                  </button>
                )}
              </div>

              <form onSubmit={handleGuardarDetencion}>
                <div className="jjv-form-grid" style={{ marginBottom: '1rem' }}>
                  <div className="jjv-form-field">
                    <label htmlFor="det-causa">Causa clasificada</label>
                    <select
                      id="det-causa"
                      className="jjv-select"
                      value={detFormMeta.causa}
                      onChange={(e) => setDetFormMeta((m) => ({ ...m, causa: e.target.value }))}
                    >
                      {CAUSAS_DETENCION_JJV.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div className="jjv-form-field">
                    <label className="jjv-checkbox-row">
                      <input
                        type="checkbox"
                        checked={detFormMeta.impacto_productivo_confirmado}
                        onChange={(e) =>
                          setDetFormMeta((m) => ({ ...m, impacto_productivo_confirmado: e.target.checked }))
                        }
                      />
                      <span>Impacto productivo confirmado (imputable al KPI)</span>
                    </label>
                  </div>

                  <div className="jjv-form-field" style={{ gridColumn: '1 / -1' }}>
                    <label htmlFor="det-desc">Descripción del evento</label>
                    <input
                      id="det-desc"
                      type="text"
                      maxLength={1000}
                      className="jjv-input"
                      placeholder="Detalle técnico de la detención validada..."
                      value={detFormMeta.descripcion}
                      onChange={(e) => setDetFormMeta((m) => ({ ...m, descripcion: e.target.value }))}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {detTramos.map((tramo, idx) => (
                    <div className="jjv-tramo-card" key={idx}>
                      <div className="jjv-form-field">
                        <label htmlFor={`tramo-unidad-${idx}`}>Unidad afectada #{idx + 1}</label>
                        <select
                          id={`tramo-unidad-${idx}`}
                          className="jjv-select"
                          value={tramo.unidad_codigo}
                          onChange={(e) => handleActualizarTramo(idx, 'unidad_codigo', e.target.value)}
                          required
                        >
                          {unidades.map((u) => (
                            <option key={u.codigo} value={u.codigo}>{u.nombre}</option>
                          ))}
                        </select>
                      </div>

                      <div className="jjv-form-field">
                        <label htmlFor={`tramo-fecha-${idx}`}>Fecha</label>
                        <input
                          id={`tramo-fecha-${idx}`}
                          type="date"
                          className="jjv-input"
                          value={tramo.fecha}
                          onChange={(e) => handleActualizarTramo(idx, 'fecha', e.target.value)}
                          required
                        />
                      </div>

                      <div className="jjv-form-field">
                        <label htmlFor={`tramo-turno-${idx}`}>Turno</label>
                        <select
                          id={`tramo-turno-${idx}`}
                          className="jjv-select"
                          value={tramo.turno}
                          onChange={(e) => handleActualizarTramo(idx, 'turno', e.target.value)}
                        >
                          {TURNOS_JJV.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </div>

                      <div className="jjv-form-field">
                        <label htmlFor={`tramo-horas-${idx}`}>Duración (horas)</label>
                        <input
                          id={`tramo-horas-${idx}`}
                          type="number"
                          step="0.25"
                          min="0.05"
                          max="24"
                          inputMode="decimal"
                          className="jjv-input"
                          placeholder="Ej.: 2"
                          value={tramo.duracion_horas}
                          onChange={(e) => handleActualizarTramo(idx, 'duracion_horas', e.target.value)}
                          required
                        />
                      </div>

                      {detTramos.length > 1 && (
                        <button
                          type="button"
                          className="jjv-btn-danger-ghost"
                          onClick={() => handleQuitarTramo(idx)}
                          style={{ height: '38px', justifyContent: 'center' }}
                        >
                          <Icon n="trash" size="0.95em" /> Quitar
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '0.65rem', marginTop: '1rem', flexWrap: 'wrap' }}>
                  <button type="button" className="disp-btn-secondary" onClick={handleAgregarTramo}>
                    <Icon n="plus" size="1em" /> Dividir en otro día / turno / línea
                  </button>
                  <button type="submit" className="jjv-btn-emerald" disabled={savingDet}>
                    <Icon n="check" size="1em" />
                    {savingDet ? 'Guardando...' : 'Guardar detención'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Historial de detenciones registradas */}
          <section className="jjv-panel">
            <h2 id="jjv-det-hist-title" className="jjv-panel-title">
              <Icon n="clock" size="1.05em" /> Historial de detenciones Producción JJV ({kpis.detencionesFiltradas.length})
            </h2>
            {kpis.detencionesFiltradas.length === 0 ? (
              <div className="jjv-empty">
                No existen detenciones registradas en Producción JJV para el filtro seleccionado.
              </div>
            ) : (
              <div className="jjv-table-region" tabIndex={0} role="region" aria-labelledby="jjv-det-hist-title">
                <table className="jjv-table">
                  <thead>
                    <tr>
                      <th scope="col">Fecha</th>
                      <th scope="col">Unidad</th>
                      <th scope="col">Turno</th>
                      <th scope="col" className="jjv-num">Duración</th>
                      <th scope="col">Causa</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Descripción</th>
                      {isAdmin && <th scope="col">Acciones</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {kpis.detencionesFiltradas.map((d) => {
                      const imputable = d.estado_validacion === 'Validada' && d.impacto_productivo_confirmado
                      return (
                        <tr key={d.id}>
                          <td>{d.fecha}</td>
                          <th scope="row">{unidadNombreByCod.get(d.unidad_codigo) || d.unidad_codigo}</th>
                          <td>{d.turno}</td>
                          <td className="jjv-num">{formatHoras(d.duracion_horas)}</td>
                          <td>{d.causa || '—'}</td>
                          <td>
                            {imputable ? (
                              <span className="jjv-pill jjv-pill-critico">Imputable</span>
                            ) : (
                              <span className="jjv-pill jjv-pill-sindatos">Sin impacto</span>
                            )}
                          </td>
                          <td style={{ maxWidth: '280px' }}>{d.descripcion || d.observaciones || '—'}</td>
                          {isAdmin && (
                            <td>
                              <button
                                type="button"
                                className="jjv-btn-danger-ghost"
                                onClick={() => handleEliminarDetencion(d.id)}
                                title="Eliminar detención"
                              >
                                <Icon n="trash" size="0.95em" />
                              </button>
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
