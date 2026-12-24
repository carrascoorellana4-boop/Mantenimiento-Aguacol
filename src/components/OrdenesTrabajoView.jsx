import Icon from './Icon'
import Select from './Select'
import { useState, useEffect, useMemo, useRef } from 'react'
import { TECNICOS_BASE } from '../config/tecnicos'
import { parseTecnicos, formatTecnicos } from '../lib/tecnicos'
import { getUserAllowedArea, isOtInAllowedArea, isAreaMatching, getUserRole, getUserDisplayInfo, canEmitirVbTercero } from '../lib/authRoles'
import { openOtDocumentoTercero, exportOtTerceroPdf, isAdjuntoPdf, isAdjuntoImagen } from '../lib/otDocumentoTercero'
import {
  ESTADOS_OT,
  ORIGENES_OT,
  PRIORIDADES_OT,
  TIPOS_SERVICIO_TERCERO,
  EMPRESA_PLASTICOS_AGUACOL,
  isAreaPlasticosText,
  formatCodigoOt,
  resolveOtEquipoDisplay,
  getOtEquiposList,
  fetchProveedoresActivos,
  createOrdenTrabajo,
  changeOtStatus,
  updateOrdenTrabajoDetails,
  fetchOtHistorialEstados,
  formatDuracionTrabajo,
  formatMinutosLegible,
  fetchRepuestosDeOt,
  consumirRepuestoEnOt,
  eliminarOrdenTrabajo,
  registrarVbOtTercero,
  registrarEnvioOtTercero,
  prepareArchivoAdjuntoFile,
  fetchAdjuntosDeOt,
  uploadAdjuntosDeOt,
  deleteAdjuntoDeOt,
  formatBytesLegible
} from '../services/ordenesTrabajoService'

const formatFechaHoraCL = (val) => {
  if (!val) return '—'
  try {
    const d = new Date(val)
    if (isNaN(d.getTime())) return String(val)
    const day = String(d.getDate()).padStart(2, '0')
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const year = d.getFullYear()
    const hours = String(d.getHours()).padStart(2, '0')
    const mins = String(d.getMinutes()).padStart(2, '0')
    return `${day}/${month}/${year} ${hours}:${mins}`
  } catch {
    return String(val)
  }
}

const ESTADO_META = {
  'Pendiente': {
    label: 'Pendiente',
    upperLabel: 'PENDIENTE',
    colTitle: 'PENDIENTES',
    shortTitle: 'Pendientes',
    emptyText: 'No hay órdenes pendientes',
    badgeClass: 'ot-badge-pendiente',
    columnClass: 'ot-col-pendiente',
    cardClass: 'ot-card-pendiente'
  },
  'En curso': {
    label: 'En curso',
    upperLabel: 'EN CURSO',
    colTitle: 'EN CURSO',
    shortTitle: 'En curso',
    emptyText: 'No hay órdenes en curso',
    badgeClass: 'ot-badge-encurso',
    columnClass: 'ot-col-encurso',
    cardClass: 'ot-card-encurso'
  },
  'Finalizada': {
    label: 'Finalizada',
    upperLabel: 'FINALIZADA',
    colTitle: 'FINALIZADAS',
    shortTitle: 'Finalizadas',
    emptyText: 'No hay órdenes finalizadas',
    badgeClass: 'ot-badge-finalizada',
    columnClass: 'ot-col-finalizada',
    cardClass: 'ot-card-finalizada'
  }
}

export default function OrdenesTrabajoView({
  ordenesList = [],
  setOrdenesList = () => { },
  equiposList = [],
  repuestosList = [],
  onInventarioChange = () => { },
  session = null,
  isAdmin = false,
  storageMode = 'supabase',
  realtimeStatus = 'connected',
  initialLoading = false,
  backgroundRefreshing = false,
  onRefresh = () => { },
  onNavigateToDashboard = () => { }
}) {
  const userRole = getUserRole(session?.user)
  const isUserAdmin = isAdmin || userRole === 'admin' || session?.user?.role === 'mant_admin'
  const isTecnico = userRole === 'tecnico' || userRole === 'tecnico_ot_equipos'
  // Administradores y técnicos de mantención pueden cambiar estado y gestionar OTs
  const canEditOtStatus = isUserAdmin || isTecnico
  const canCreateOt = isUserAdmin
  const canStampVb = canEmitirVbTercero(session?.user)
  const readOnly = !canEditOtStatus
  // Pestaña activa en vista móvil
  const [mobileActiveTab, setMobileActiveTab] = useState('Pendiente')
  const touchStartXRef = useRef(null)

  // Estado de eliminación de OT
  const [deletingOtId, setDeletingOtId] = useState(null)

  // Estado local de actualización por tarjeta individual (evita usar spinner global)
  const [updatingOtId, setUpdatingOtId] = useState(null)

  // Filtros del tablero Kanban
  const [searchQuery, setSearchQuery] = useState('')
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false)
  const [expandidas, setExpandidas] = useState({})
  const toggleExpandida = (id) => setExpandidas((m) => ({ ...m, [id]: !m[id] }))
  const [filterArea, setFilterArea] = useState('')
  const [filterEquipoId, setFilterEquipoId] = useState('')
  const [filterTecnico, setFilterTecnico] = useState('')
  const [filterOrigen, setFilterOrigen] = useState('')
  const [filterServicioTercero, setFilterServicioTercero] = useState('') // '' | 'tercero' | 'interno'
  const [proveedoresList, setProveedoresList] = useState([])

  useEffect(() => {
    let active = true
    fetchProveedoresActivos().then((list) => {
      if (active) setProveedoresList(list || [])
    })
    return () => { active = false }
  }, [])

  // Estado de Drag & Drop
  const [draggedOtId, setDraggedOtId] = useState(null)
  const [dragOverColumn, setDragOverColumn] = useState(null)

  // Notificaciones visuales breves (Toast)
  const [toastMessage, setToastMessage] = useState(null)
  const toastTimerRef = useRef(null)

  const showToast = (text, type = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToastMessage({ text, type })
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null)
    }, 4000)
  }

  // Ficha Individual de OT seleccionada (leída directamente desde ordenesList)
  const [selectedOtId, setSelectedOtId] = useState(null)
  const selectedOt = useMemo(
    () => ordenesList.find((o) => o.id === selectedOtId) || null,
    [ordenesList, selectedOtId]
  )

  // Desde el aviso push, abrir directamente la ficha individual de la OT.
  useEffect(() => {
    const otId = new URLSearchParams(window.location.search).get('ot')
    if (!otId || !ordenesList.some((o) => o.id === otId)) return
    setSelectedOtId(otId)
    window.history.replaceState({}, '', window.location.pathname)
  }, [ordenesList])

  // Campos editables dentro de la Ficha Individual
  const [fichaSolucion, setFichaSolucion] = useState('')
  const [fichaTrabajoPendiente, setFichaTrabajoPendiente] = useState('')
  const [fichaTecnico, setFichaTecnico] = useState('')
  const [fichaTrabajo, setFichaTrabajo] = useState('')
  const [fichaPrioridad, setFichaPrioridad] = useState('Media')
  const [fichaEquipoId, setFichaEquipoId] = useState('')
  const [fichaEquiposAdicionales, setFichaEquiposAdicionales] = useState([])
  const [fichaAddEquipoId, setFichaAddEquipoId] = useState('')
  const [fichaEsServicioTercero, setFichaEsServicioTercero] = useState(false)
  const [fichaProveedorId, setFichaProveedorId] = useState('')
  const [fichaTerceroNombre, setFichaTerceroNombre] = useState('')
  const [fichaTerceroRut, setFichaTerceroRut] = useState('')
  const [fichaTerceroContacto, setFichaTerceroContacto] = useState('')
  const [fichaTerceroTipoServicio, setFichaTerceroTipoServicio] = useState(TIPOS_SERVICIO_TERCERO[0])
  const [fichaTerceroAlcance, setFichaTerceroAlcance] = useState('')
  const [fichaSolicitanteEmpresa, setFichaSolicitanteEmpresa] = useState(EMPRESA_PLASTICOS_AGUACOL.razon_social)
  const [fichaSolicitanteRut, setFichaSolicitanteRut] = useState(EMPRESA_PLASTICOS_AGUACOL.rut)
  const [fichaVbObs, setFichaVbObs] = useState('')
  const [vbSubmitting, setVbSubmitting] = useState(false)
  const [fichaEnvioObs, setFichaEnvioObs] = useState('')
  const [envioSubmitting, setEnvioSubmitting] = useState(false)
  const [pdfExportingId, setPdfExportingId] = useState(null)
  const [fichaAdjuntosList, setFichaAdjuntosList] = useState([])
  const [loadingAdjuntos, setLoadingAdjuntos] = useState(false)
  const [fichaAdjuntoUploading, setFichaAdjuntoUploading] = useState(false)
  const [deletingAdjuntoId, setDeletingAdjuntoId] = useState(null)
  const [fichaValidationError, setFichaValidationError] = useState('')
  const [fichaSaving, setFichaSaving] = useState(false)
  const [fichaPendingFinalizarMode, setFichaPendingFinalizarMode] = useState(false)
  const [fichaHistorial, setFichaHistorial] = useState([])
  const [loadingHistorial, setLoadingHistorial] = useState(false)
  const fichaSolucionInputRef = useRef(null)

  // Modal de Código QR Planta
  const [isQrPlantModalOpen, setIsQrPlantModalOpen] = useState(false)

  // Estado de repuestos consumidos en la OT seleccionada
  const [fichaRepuestosList, setFichaRepuestosList] = useState([])
  const [loadingRepuestos, setLoadingRepuestos] = useState(false)
  const [fichaCondicionLinea, setFichaCondicionLinea] = useState('')
  const [fichaUtilizoRepuestos, setFichaUtilizoRepuestos] = useState('no')
  const [fichaTiempoHoras, setFichaTiempoHoras] = useState('')
  const [fichaTiempoMinutos, setFichaTiempoMinutos] = useState('')
  const [repuestoSearchQuery, setRepuestoSearchQuery] = useState('')
  const [selectedRepuestoId, setSelectedRepuestoId] = useState('')
  const [consumoCantidad, setConsumoCantidad] = useState('')
  const [consumoError, setConsumoError] = useState('')
  const [consumoSubmitting, setConsumoSubmitting] = useState(false)

  // Condición de línea, tiempo detenido y repuestos en Modal Finalizar
  const [finalizarCondicionLinea, setFinalizarCondicionLinea] = useState('')
  const [finalizarUtilizoRepuestos, setFinalizarUtilizoRepuestos] = useState('no')
  const [finalizarTiempoHoras, setFinalizarTiempoHoras] = useState('')
  const [finalizarTiempoMinutos, setFinalizarTiempoMinutos] = useState('')


  // Sincronizar campos del formulario de la Ficha cuando cambia la OT seleccionada o sus datos
  useEffect(() => {
    if (selectedOt) {
      setFichaSolucion(selectedOt.solucion_definitiva || '')
      setFichaTrabajoPendiente(selectedOt.trabajo_pendiente || '')
      setFichaTecnico(parseTecnicos(selectedOt.tecnico).join(' / '))
      setFichaTrabajo(selectedOt.trabajo || '')
      setFichaPrioridad(selectedOt.prioridad || 'Media')
      setFichaEquipoId(selectedOt.equipo_id || '')
      setFichaEquiposAdicionales(Array.isArray(selectedOt.equipos_adicionales) ? selectedOt.equipos_adicionales : [])
      setFichaAddEquipoId('')
      setFichaEsServicioTercero(Boolean(selectedOt.es_servicio_tercero))
      setFichaProveedorId(selectedOt.proveedor_id || '')
      setFichaTerceroNombre(selectedOt.tercero_nombre || '')
      setFichaTerceroRut(selectedOt.tercero_rut || '')
      setFichaTerceroContacto(selectedOt.tercero_contacto || '')
      setFichaTerceroTipoServicio(selectedOt.tercero_tipo_servicio || TIPOS_SERVICIO_TERCERO[0])
      setFichaTerceroAlcance(selectedOt.tercero_alcance || '')
      setFichaSolicitanteEmpresa(
        selectedOt.tercero_solicitante_empresa ||
          (isAreaPlasticosText(`${selectedOt.area || ''} ${selectedOt.ubicacion || ''}`)
            ? EMPRESA_PLASTICOS_AGUACOL.razon_social
            : '')
      )
      setFichaSolicitanteRut(
        selectedOt.tercero_solicitante_rut ||
          (isAreaPlasticosText(`${selectedOt.area || ''} ${selectedOt.ubicacion || ''}`)
            ? EMPRESA_PLASTICOS_AGUACOL.rut
            : '')
      )
      setFichaVbObs(selectedOt.tercero_vb_observacion || '')
      setFichaEnvioObs(selectedOt.tercero_envio_observacion || '')
      setFichaCondicionLinea(selectedOt.condicion_linea || '')
      setFichaUtilizoRepuestos(selectedOt.utilizo_repuestos ? 'si' : 'no')
      if (selectedOt.tiempo_detencion_minutos !== undefined && selectedOt.tiempo_detencion_minutos !== null) {
        const tot = Number(selectedOt.tiempo_detencion_minutos) || 0
        setFichaTiempoHoras(tot >= 60 ? String(Math.floor(tot / 60)) : '')
        setFichaTiempoMinutos(tot > 0 ? String(tot % 60) : '')
      } else {
        setFichaTiempoHoras('')
        setFichaTiempoMinutos('')
      }
      setRepuestoSearchQuery('')
      setSelectedRepuestoId('')
      setConsumoCantidad('')
      setConsumoError('')
      setFichaValidationError('')
      setFichaPendingFinalizarMode(false)

      setLoadingHistorial(true)
      fetchOtHistorialEstados(selectedOt.id)
        .then((hist) => setFichaHistorial(hist || []))
        .finally(() => setLoadingHistorial(false))

      setLoadingRepuestos(true)
      fetchRepuestosDeOt(selectedOt.id)
        .then((reps) => {
          setFichaRepuestosList(reps || [])
          if (reps && reps.length > 0) {
            setFichaUtilizoRepuestos('si')
          }
        })
        .finally(() => setLoadingRepuestos(false))

      setLoadingAdjuntos(true)
      fetchAdjuntosDeOt(selectedOt.id, true)
        .then((adjs) => setFichaAdjuntosList(adjs || []))
        .finally(() => setLoadingAdjuntos(false))
    } else {
      setFichaHistorial([])
      setFichaAdjuntosList([])
    }
  }, [selectedOt?.id, selectedOt?.estado, selectedOt?.updated_at])


  // Modal de Cierre / Finalizar OT
  const [finalizarModalOt, setFinalizarModalOt] = useState(null)
  const [finalizarSolucion, setFinalizarSolucion] = useState('')
  const [finalizarTrabajoPendiente, setFinalizarTrabajoPendiente] = useState('')
  const [finalizarTecnico, setFinalizarTecnico] = useState('')
  const [finalizarError, setFinalizarError] = useState('')
  const [finalizarSubmitting, setFinalizarSubmitting] = useState(false)

  // Modal de Confirmación para Reabrir (Finalizada -> En curso) o Devolver a Pendiente (En curso -> Pendiente)
  const [confirmTransitionModal, setConfirmTransitionModal] = useState(null)

  // Modal para Crear Nueva OT
  const [isNuevaOtModalOpen, setIsNuevaOtModalOpen] = useState(false)
  const INITIAL_NUEVA_OT_FORM = {
    equipo_id: '',
    equipos_adicionales: [],
    ubicacion: '',
    trabajo: '',
    tecnico: 'Maximiliano Badilla',
    origen: 'Manual',
    prioridad: 'Media',
    tipo_intervencion: 'Correctiva',
    es_falla: true,
    tipo_falla: 'Mecánica',
    condicion_linea: 'Línea produciendo',
    tiempo_detencion_horas: '',
    tiempo_detencion_minutos: '',
    es_servicio_tercero: false,
    proveedor_id: '',
    tercero_nombre: '',
    tercero_rut: '',
    tercero_contacto: '',
    tercero_tipo_servicio: TIPOS_SERVICIO_TERCERO[0],
    tercero_alcance: '',
    tercero_solicitante_empresa: EMPRESA_PLASTICOS_AGUACOL.razon_social,
    tercero_solicitante_rut: EMPRESA_PLASTICOS_AGUACOL.rut
  }
  const [nuevaOtForm, setNuevaOtForm] = useState(INITIAL_NUEVA_OT_FORM)
  const [nuevaOtExtraEquipoId, setNuevaOtExtraEquipoId] = useState('')
  const [nuevaOtAdjuntos, setNuevaOtAdjuntos] = useState([])
  const [nuevaOtAdjuntosLoading, setNuevaOtAdjuntosLoading] = useState(false)
  const [nuevaOtError, setNuevaOtError] = useState('')
  const [nuevaOtSubmitting, setNuevaOtSubmitting] = useState(false)

  // Área asignada al usuario según rol o metadatos
  const userAllowedArea = useMemo(() => {
    return getUserAllowedArea(session?.user)
  }, [session?.user])

  // Asegurar carga automática si la lista de órdenes llega vacía al montar o refrescar
  useEffect(() => {
    if (!ordenesList || ordenesList.length === 0) {
      onRefresh()
    }
  }, [ordenesList?.length, onRefresh])

  const hasUserSelectedAreaRef = useRef(false)

  // Inicializar filtro de área según área sugerida o asignada al usuario respetando selecciones manuales
  useEffect(() => {
    if (!hasUserSelectedAreaRef.current && userAllowedArea && userAllowedArea.toLowerCase() !== 'mantenimiento') {
      setFilterArea(userAllowedArea)
    }
  }, [userAllowedArea])

  const handleClearAllFilters = () => {
    hasUserSelectedAreaRef.current = true
    setSearchQuery('')
    setFilterArea('')
    setFilterEquipoId('')
    setFilterTecnico('')
    setFilterOrigen('')
    setFilterServicioTercero('')
  }

  // Catálogo dinámico de áreas disponibles para filtrado
  const areasCatalogo = useMemo(() => {
    const set = new Set()
    set.add('Plásticos')
    set.add('Plásticos / Extrusión')
    set.add('Plásticos / Inyección')
    set.add('Soplado')
    set.add('Producción / JJV')
    set.add('Bodega Tradicional')
    set.add('Servicios Generales')

    if (Array.isArray(equiposList)) {
      equiposList.forEach((eq) => {
        if (eq.area) set.add(eq.area.trim())
      })
    }
    if (Array.isArray(ordenesList)) {
      ordenesList.forEach((ot) => {
        if (ot.area) set.add(ot.area.trim())
        if (ot.solicitante_area) set.add(ot.solicitante_area.trim())
      })
    }
    return Array.from(set).filter(Boolean).sort((a, b) => a.localeCompare(b, 'es'))
  }, [equiposList, ordenesList])

  // Lista de equipos visibles acotados por área seleccionada en el filtro
  const equiposVisibles = useMemo(() => {
    if (!filterArea) return equiposList
    return equiposList.filter(
      (eq) => isAreaMatching(eq.area, filterArea) || isAreaMatching(eq.nombre, filterArea)
    )
  }, [equiposList, filterArea])

  // Agrupación de equipos por área para selectores estructurados
  const groupedEquipos = useMemo(() => {
    const groups = {}
    const list = Array.isArray(equiposList) ? equiposList : []
    list.forEach((eq) => {
      const areaKey = eq.area || 'General / Otros'
      if (!groups[areaKey]) groups[areaKey] = []
      groups[areaKey].push(eq)
    })
    Object.keys(groups).sort((a, b) => a.localeCompare(b, 'es')).forEach((k) => {
      groups[k].sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'))
    })
    return groups
  }, [equiposList])

  // Catálogo de técnicos oficiales disponibles
  const tecnicosCatalogo = useMemo(() => {
    return TECNICOS_BASE.map((t) => t.nombre).sort((a, b) => a.localeCompare(b, 'es'))
  }, [])

  // Filtrado de OTs en el tablero Kanban
  const filteredOrdenes = useMemo(() => {
    return ordenesList.filter((ot) => {
      if (filterArea && !isOtInAllowedArea(ot, filterArea, equiposList)) return false
      if (filterEquipoId) {
        const allEqs = getOtEquiposList(ot, equiposList)
        const matchEq = ot.equipo_id === filterEquipoId || allEqs.some((e) => e.id === filterEquipoId)
        if (!matchEq) return false
      }
      if (filterOrigen && ot.origen !== filterOrigen) return false
      if (filterServicioTercero === 'tercero' && !ot.es_servicio_tercero) return false
      if (filterServicioTercero === 'interno' && ot.es_servicio_tercero) return false
      if (filterTecnico) {
        const tecs = parseTecnicos(ot.tecnico)
        const matchTec =
          tecs.some((t) => t.toLowerCase() === filterTecnico.toLowerCase()) ||
          (ot.tecnico || '').toLowerCase().includes(filterTecnico.toLowerCase())
        if (!matchTec) return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const { equipoNombre, ubicacionDisplay } = resolveOtEquipoDisplay(ot, equiposList)
        const extraEqNames = getOtEquiposList(ot, equiposList).map((e) => (e.nombre || '').toLowerCase()).join(' ')
        const cod = formatCodigoOt(ot).toLowerCase()
        const trab = (ot.trabajo || '').toLowerCase()
        const tec = (ot.tecnico || '').toLowerCase()
        const sol = (ot.solucion_definitiva || '').toLowerCase()
        const terc = `${ot.tercero_nombre || ''} ${ot.tercero_tipo_servicio || ''} ${ot.tercero_rut || ''}`.toLowerCase()
        if (
          !cod.includes(q) &&
          !equipoNombre.toLowerCase().includes(q) &&
          !extraEqNames.includes(q) &&
          !ubicacionDisplay.toLowerCase().includes(q) &&
          !trab.includes(q) &&
          !tec.includes(q) &&
          !sol.includes(q) &&
          !terc.includes(q)
        ) {
          return false
        }
      }
      return true
    })
  }, [ordenesList, filterArea, filterEquipoId, filterOrigen, filterServicioTercero, filterTecnico, searchQuery, equiposList])

  // Agrupación directa por estado
  const columnsMap = useMemo(() => {
    const pendientes = []
    const enCurso = []
    const finalizadas = []

    filteredOrdenes.forEach((ot) => {
      if (ot.estado === 'Pendiente') pendientes.push(ot)
      else if (ot.estado === 'En curso') enCurso.push(ot)
      else if (ot.estado === 'Finalizada') finalizadas.push(ot)
    })

    return {
      'Pendiente': pendientes,
      'En curso': enCurso,
      'Finalizada': finalizadas
    }
  }, [filteredOrdenes])

  // Indicadores KPI superiores calculados en vivo según el alcance de área
  const liveCounts = useMemo(() => {
    const now = new Date()
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0)
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0)

    let pendientes = 0
    let enCurso = 0
    let finalizadasTotal = 0
    let finalizadasMesActual = 0

    // Si hay un área filtrada, calcular sobre dicha área; de lo contrario, sobre toda la planta
    const baseList = filterArea
      ? ordenesList.filter((ot) => isOtInAllowedArea(ot, filterArea, equiposList))
      : ordenesList

    baseList.forEach((ot) => {
      if (ot.estado === 'Pendiente') pendientes++
      else if (ot.estado === 'En curso') enCurso++
      else if (ot.estado === 'Finalizada') {
        finalizadasTotal++
        if (ot.fecha_finalizacion) {
          const fFin = new Date(ot.fecha_finalizacion)
          if (fFin >= startOfMonth && fFin < endOfMonth) {
            finalizadasMesActual++
          }
        }
      }
    })

    return { pendientes, enCurso, finalizadasTotal, finalizadasMesActual }
  }, [ordenesList, filterArea, equiposList])

  // Ejecución de cambio de estado con Optimistic UI y reversión automática ante error
  const executeStatusChangeWithOptimisticUi = async (ot, newStatus, extraPayload = {}) => {
    if (!ot) return false
    const codigo = formatCodigoOt(ot)

    if (newStatus === 'Finalizada') {
      const candidateSol =
        extraPayload.solucion_definitiva !== undefined
          ? String(extraPayload.solucion_definitiva || '').trim()
          : String(ot.solucion_definitiva || '').trim()

      if (!candidateSol) {
        showToast('No es posible finalizar una OT sin registrar la solución definitiva.', 'error')
        return false
      }
    }

    const previousListSnapshot = [...ordenesList]
    const nowIso = new Date().toISOString()

    const optimisticRecord = {
      ...ot,
      estado: newStatus,
      updated_at: nowIso
    }

    if (newStatus === 'En curso') {
      optimisticRecord.fecha_inicio = ot.fecha_inicio || nowIso
      optimisticRecord.fecha_hora_inicio_trabajo = ot.fecha_hora_inicio_trabajo || ot.fecha_inicio || nowIso
      optimisticRecord.fecha_finalizacion = null
      optimisticRecord.fecha_hora_fin_trabajo = null
    } else if (newStatus === 'Finalizada') {
      optimisticRecord.fecha_inicio = ot.fecha_inicio || nowIso
      optimisticRecord.fecha_hora_inicio_trabajo = ot.fecha_hora_inicio_trabajo || ot.fecha_inicio || nowIso
      optimisticRecord.fecha_finalizacion = nowIso
      optimisticRecord.fecha_hora_fin_trabajo = nowIso
      if (extraPayload.condicion_linea !== undefined) {
        optimisticRecord.condicion_linea = extraPayload.condicion_linea
      }
      if (extraPayload.utilizo_repuestos !== undefined) {
        optimisticRecord.utilizo_repuestos = Boolean(extraPayload.utilizo_repuestos)
      }
      if (extraPayload.solucion_definitiva !== undefined) {
        optimisticRecord.solucion_definitiva = String(extraPayload.solucion_definitiva).trim()
      }
      if (extraPayload.trabajo_pendiente !== undefined) {
        optimisticRecord.trabajo_pendiente = String(extraPayload.trabajo_pendiente).trim() || null
      }
      if (extraPayload.tecnico !== undefined && String(extraPayload.tecnico).trim()) {
        optimisticRecord.tecnico = String(extraPayload.tecnico).trim()
      }
    } else if (newStatus === 'Pendiente') {
      optimisticRecord.fecha_finalizacion = null
    }

    setOrdenesList((prev) =>
      prev.map((item) => (item.id === ot.id ? optimisticRecord : item))
    )
    setUpdatingOtId(ot.id)

    try {
      const updatedRecord = await changeOtStatus(
        ot.id,
        newStatus,
        extraPayload,
        session,
        equiposList
      )

      setOrdenesList((prev) =>
        prev.map((item) => (item.id === ot.id ? updatedRecord : item))
      )

      if (selectedOtId === ot.id) {
        fetchOtHistorialEstados(ot.id).then((hist) => setFichaHistorial(hist || []))
      }

      if (newStatus === 'En curso' && ot.estado === 'Pendiente') {
        showToast(`${codigo} iniciada`, 'success')
      } else if (newStatus === 'Finalizada') {
        showToast(`${codigo} finalizada correctamente`, 'success')
      } else if (newStatus === 'En curso' && ot.estado === 'Finalizada') {
        showToast(`${codigo} reabierta y en curso`, 'info')
      } else if (newStatus === 'Pendiente') {
        showToast(`${codigo} devuelta a Pendiente`, 'info')
      }

      return true
    } catch (err) {
      setOrdenesList(previousListSnapshot)
      const isSolucionErr = err.message && err.message.toLowerCase().includes('solución definitiva')
      showToast(
        isSolucionErr ? err.message : 'No fue posible actualizar la OT.',
        'error'
      )
      return false
    } finally {
      setUpdatingOtId((prev) => (prev === ot.id ? null : prev))
    }
  }

  // Punto de entrada unificado para cualquier solicitud de cambio de estado
  const handleInitiateStatusChange = (ot, targetStatus, source = 'kanban') => {
    if (readOnly) return
    if (!ot || !targetStatus) return
    if (ot.estado === targetStatus) return

    // Pendiente -> En curso
    if (ot.estado === 'Pendiente' && targetStatus === 'En curso') {
      const tec = parseTecnicos(ot.tecnico).join(' / ')
      const ejecutorTercero = ot.es_servicio_tercero && (ot.tercero_nombre || '').trim()
      if (!tec && !ejecutorTercero) {
        showToast('Debe asignar un mecánico antes de iniciar el trabajo.', 'error')
        setSelectedOtId(ot.id)
        return
      }
      executeStatusChangeWithOptimisticUi(ot, 'En curso', {
        fecha_hora_inicio_trabajo: new Date().toISOString(),
        comentario: tec
          ? `Trabajo iniciado por ${tec}`
          : `Servicio externo iniciado con tercero: ${ejecutorTercero}`
      })
      showToast(`Trabajo iniciado en ${formatCodigoOt(ot)}. Se registró automáticamente la hora de inicio.`, 'success')
      return
    }

    // Hacia Finalizada
    if (targetStatus === 'Finalizada') {
      if (source === 'ficha') {
        const trimmedSol = (fichaSolucion || '').trim()
        if (!trimmedSol) {
          setFichaPendingFinalizarMode(true)
          setFichaValidationError(
            'Debe ingresar la Solución definitiva para poder finalizar la OT.'
          )
          setTimeout(() => {
            fichaSolucionInputRef.current?.focus()
          }, 50)
          return
        }
      }

      setFinalizarModalOt(ot)
      setFinalizarSolucion(
        source === 'ficha' && fichaSolucion.trim()
          ? fichaSolucion
          : ot.solucion_definitiva || ''
      )
      setFinalizarTrabajoPendiente(
        source === 'ficha' ? fichaTrabajoPendiente : ot.trabajo_pendiente || ''
      )
      setFinalizarTecnico(
        source === 'ficha' && fichaTecnico.trim() ? fichaTecnico : parseTecnicos(ot.tecnico).join(' / ')
      )
      const condL = source === 'ficha' && fichaCondicionLinea ? fichaCondicionLinea : ot.condicion_linea || ''
      setFinalizarCondicionLinea(condL)
      setFinalizarUtilizoRepuestos(
        source === 'ficha' ? fichaUtilizoRepuestos : (ot.utilizo_repuestos ? 'si' : 'no')
      )

      if (ot.es_servicio_tercero) {
        setFinalizarTiempoHoras('')
        setFinalizarTiempoMinutos('')
      } else if (source === 'ficha' && (fichaTiempoHoras || fichaTiempoMinutos)) {
        setFinalizarTiempoHoras(fichaTiempoHoras)
        setFinalizarTiempoMinutos(fichaTiempoMinutos)
      } else if (ot.tiempo_detencion_minutos > 0) {
        setFinalizarTiempoHoras(String(Math.floor(ot.tiempo_detencion_minutos / 60) || ''))
        setFinalizarTiempoMinutos(String(ot.tiempo_detencion_minutos % 60 || ''))
      } else if (condL === 'Línea detenida' && (ot.fecha_hora_inicio_trabajo || ot.fecha_inicio)) {
        const elMins = Math.max(0, Math.round((Date.now() - new Date(ot.fecha_hora_inicio_trabajo || ot.fecha_inicio).getTime()) / 60000))
        setFinalizarTiempoHoras(elMins >= 60 ? String(Math.floor(elMins / 60)) : '')
        setFinalizarTiempoMinutos(elMins > 0 ? String(elMins % 60) : '')
      } else {
        setFinalizarTiempoHoras('')
        setFinalizarTiempoMinutos('')
      }
      setFinalizarError('')
      return
    }

    // Finalizada -> En curso (Reabrir)
    if (ot.estado === 'Finalizada' && targetStatus === 'En curso') {
      setConfirmTransitionModal({
        ot,
        targetStatus: 'En curso',
        title: `¿Desea reabrir la ${formatCodigoOt(ot)}?`,
        description:
          'La orden volverá al estado "En curso" y se conservarán la solución definitiva y el trabajo pendiente registrados previamente como parte del historial.',
        confirmLabel: 'Sí, reabrir OT',
        comentario: 'Reapertura de OT para revisión adicional',
        submitting: false
      })
      return
    }

    // En curso -> Pendiente
    if (targetStatus === 'Pendiente') {
      setConfirmTransitionModal({
        ot,
        targetStatus: 'Pendiente',
        title: `¿Desea mover la ${formatCodigoOt(ot)} a Pendiente?`,
        description:
          'El estado cambiará a "Pendiente" conservando el registro de la fecha en que fue iniciada.',
        confirmLabel: 'Confirmar paso a Pendiente',
        comentario: 'OT devuelta a estado Pendiente',
        submitting: false
      })
    }
  }

  // Confirmar cierre desde el Modal Finalizar OT
  const handleConfirmFinalizarModal = async (e) => {
    e.preventDefault()
    if (!finalizarModalOt || finalizarSubmitting) return

    const esTerceroFinalizar = Boolean(finalizarModalOt.es_servicio_tercero)
    const trimmedTecnico = (finalizarTecnico || '').trim()
    if (!esTerceroFinalizar && parseTecnicos(trimmedTecnico).length === 0) {
      setFinalizarError('Debe indicar el mecánico asignado antes de finalizar.')
      return
    }

    if (!esTerceroFinalizar && !finalizarCondicionLinea) {
      setFinalizarError('Debe seleccionar obligatoriamente la condición de la línea (Línea detenida o Línea produciendo).')
      return
    }

    const trimmedSolucion = (finalizarSolucion || '').trim()
    if (!trimmedSolucion) {
      setFinalizarError('La Solución definitiva es obligatoria para poder finalizar la OT.')
      return
    }

    let totalMinutosDetencion = null
    if (!esTerceroFinalizar && finalizarCondicionLinea === 'Línea detenida') {
      const h = parseInt(finalizarTiempoHoras, 10) || 0
      const m = parseInt(finalizarTiempoMinutos, 10) || 0
      totalMinutosDetencion = Math.max(0, h * 60 + m)
    }

    setFinalizarError('')
    setFinalizarSubmitting(true)
    const targetOt = finalizarModalOt
    setFinalizarModalOt(null)

    const nowIso = new Date().toISOString()
    await executeStatusChangeWithOptimisticUi(targetOt, 'Finalizada', {
      solucion_definitiva: trimmedSolucion,
      trabajo_pendiente: (finalizarTrabajoPendiente || '').trim() || null,
      tecnico: trimmedTecnico || (esTerceroFinalizar ? (targetOt.tercero_nombre || 'Servicio a Tercero') : ''),
      condicion_linea: esTerceroFinalizar ? null : finalizarCondicionLinea,
      tiempo_detencion_minutos: esTerceroFinalizar ? null : totalMinutosDetencion,
      utilizo_repuestos: finalizarUtilizoRepuestos === 'si',
      fecha_hora_fin_trabajo: nowIso,
      comentario: esTerceroFinalizar
        ? `OT de Servicio a Tercero finalizada (no suma tiempo). Solución: ${trimmedSolucion}`
        : `OT finalizada. Condición: ${finalizarCondicionLinea}${totalMinutosDetencion > 0 ? ` (${formatMinutosLegible(totalMinutosDetencion)} detenida)` : ''}. Solución: ${trimmedSolucion}`
    })

    const durText = esTerceroFinalizar
      ? 'Servicio a Tercero (no suma tiempo)'
      : totalMinutosDetencion > 0
        ? `Tiempo línea detenida: ${formatMinutosLegible(totalMinutosDetencion)}`
        : `Duración registrada: ${formatDuracionTrabajo(targetOt.fecha_hora_inicio_trabajo || targetOt.fecha_inicio, nowIso)}`
    showToast(`OT ${formatCodigoOt(targetOt)} finalizada. ${durText}`, 'success')

    setFinalizarSubmitting(false)
  }

  // Confirmar Reabrir OT o volver a Pendiente
  const handleConfirmTransitionModalSubmit = async () => {
    if (!confirmTransitionModal || confirmTransitionModal.submitting) return
    const { ot, targetStatus, comentario } = confirmTransitionModal
    setConfirmTransitionModal((prev) => ({ ...prev, submitting: true }))
    setConfirmTransitionModal(null)

    await executeStatusChangeWithOptimisticUi(ot, targetStatus, {
      comentario: comentario || `${ot.estado} → ${targetStatus}`
    })
  }

  // Eliminar OT (Exclusivo Administrador)
  const handleEliminarOt = async (ot) => {
    if (!ot?.id || deletingOtId) return
    const cod = formatCodigoOt(ot)
    const eqName = resolveOtEquipoDisplay(ot, equiposList).nombre || 'Sin equipo'
    const trab = ot.trabajo || 'Sin descripción'

    const confirmacion = window.confirm(
      `¿Confirmas la eliminación permanente de la ${cod}?\n\n` +
      `• Equipo: ${eqName}\n` +
      `• Trabajo: ${trab}\n\n` +
      `Esta acción no se puede deshacer y borrará la orden de trabajo, su historial y registros asociados.`
    )
    if (!confirmacion) return

    setDeletingOtId(ot.id)
    try {
      await eliminarOrdenTrabajo(ot.id)
      setOrdenesList((prev) => prev.filter((item) => item.id !== ot.id))
      if (selectedOtId === ot.id) {
        setSelectedOtId(null)
      }
      showToast(`Orden de trabajo ${cod} eliminada exitosamente.`, 'success')
    } catch (err) {
      console.error('Error al eliminar OT:', err)
      showToast(`No fue posible eliminar la OT: ${err?.message || err}`, 'error')
    } finally {
      setDeletingOtId(null)
    }
  }

  // Consumir repuesto desde la Ficha de la OT
  const handleConsumirRepuestoFicha = async (e) => {
    e.preventDefault()
    if (!selectedOt || consumoSubmitting) return

    if (!selectedRepuestoId) {
      setConsumoError('Debe buscar y seleccionar un repuesto del inventario.')
      return
    }

    const matchedRep = repuestosList.find((r) => r.id === selectedRepuestoId || r.codigo === selectedRepuestoId)
    if (!matchedRep) {
      setConsumoError('El repuesto seleccionado no es válido.')
      return
    }

    const cantNum = Number(consumoCantidad)
    if (isNaN(cantNum) || cantNum <= 0) {
      setConsumoError('Ingrese una cantidad mayor a 0.')
      return
    }

    const stockDisp = Number(matchedRep.stock_actual ?? matchedRep.stock ?? 0)
    if (cantNum > stockDisp) {
      setConsumoError(`Stock insuficiente. Stock actual disponible: ${stockDisp} ${matchedRep.unidad_medida || 'UND'}.`)
      return
    }

    setConsumoSubmitting(true)
    setConsumoError('')

    try {
      await consumirRepuestoEnOt({
        otId: selectedOt.id,
        repuestoId: matchedRep.id,
        cantidad: cantNum,
        tecnico: fichaTecnico || selectedOt.tecnico
      })

      showToast(`Se registró el consumo de ${cantNum} ${matchedRep.unidad_medida || 'UND'} de ${matchedRep.nombre || matchedRep.repuesto}.`, 'success')
      setConsumoCantidad('')
      setSelectedRepuestoId('')
      setRepuestoSearchQuery('')
      setFichaUtilizoRepuestos('si')

      // Recargar repuestos de la OT e inventario global
      const updatedReps = await fetchRepuestosDeOt(selectedOt.id)
      setFichaRepuestosList(updatedReps || [])
      if (typeof onInventarioChange === 'function') {
        onInventarioChange()
      }
    } catch (err) {
      setConsumoError(err.message || 'Error al registrar consumo del repuesto.')
    } finally {
      setConsumoSubmitting(false)
    }
  }

  // Exportar documento oficial en archivo PDF directo (.pdf) incluyendo archivos adjuntos
  const handleExportPdfOt = async (otObj, adjuntosOverride = null) => {
    if (!otObj || pdfExportingId) return
    setPdfExportingId(otObj.id || 'export')
    try {
      const filename = await exportOtTerceroPdf(
        otObj,
        equiposList,
        getUserDisplayInfo(session?.user)?.name,
        adjuntosOverride
      )
      if (filename) {
        showToast(`PDF descargado: ${filename}`, 'success')
      }
    } catch (err) {
      showToast(err.message || 'No fue posible exportar el PDF.', 'error')
    } finally {
      setPdfExportingId(null)
    }
  }

  // Seleccionar archivos adjuntos al crear una nueva OT de tercero
  const handleNuevaOtAdjuntosChange = async (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return
    setNuevaOtError('')
    setNuevaOtAdjuntosLoading(true)
    try {
      const prepared = []
      for (const f of files) {
        const item = await prepareArchivoAdjuntoFile(f)
        prepared.push({
          ...item,
          localKey: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
        })
      }
      setNuevaOtAdjuntos((prev) => [...prev, ...prepared])
    } catch (err) {
      setNuevaOtError(err.message || 'No fue posible procesar los archivos seleccionados.')
    } finally {
      setNuevaOtAdjuntosLoading(false)
    }
  }

  // Subir nuevos archivos adjuntos desde la Ficha de una OT existente
  const handleFichaUploadAdjuntos = async (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!selectedOt || files.length === 0 || fichaAdjuntoUploading) return
    setFichaValidationError('')
    setFichaAdjuntoUploading(true)
    try {
      const prepared = []
      for (const f of files) {
        prepared.push(await prepareArchivoAdjuntoFile(f))
      }
      const uploader = getUserDisplayInfo(session?.user)?.name || session?.user?.email || 'Mantenimiento'
      const inserted = await uploadAdjuntosDeOt(selectedOt.id, prepared, uploader)
      setFichaAdjuntosList((prev) => [...prev, ...(inserted || [])])
      showToast(
        inserted.length === 1
          ? `Archivo "${inserted[0].nombre_archivo}" adjuntado a ${formatCodigoOt(selectedOt)}`
          : `${inserted.length} archivos adjuntados a ${formatCodigoOt(selectedOt)}`,
        'success'
      )
    } catch (err) {
      setFichaValidationError(err.message || 'No fue posible adjuntar los archivos.')
    } finally {
      setFichaAdjuntoUploading(false)
    }
  }

  // Eliminar un adjunto desde la Ficha
  const handleFichaDeleteAdjunto = async (adj) => {
    if (!adj?.id || deletingAdjuntoId) return
    const ok = window.confirm(`¿Eliminar el archivo adjunto "${adj.nombre_archivo}"?`)
    if (!ok) return
    setDeletingAdjuntoId(adj.id)
    try {
      await deleteAdjuntoDeOt(adj.id)
      setFichaAdjuntosList((prev) => prev.filter((x) => x.id !== adj.id))
      showToast(`Adjunto "${adj.nombre_archivo}" eliminado.`, 'info')
    } catch (err) {
      setFichaValidationError(err.message || 'No fue posible eliminar el adjunto.')
    } finally {
      setDeletingAdjuntoId(null)
    }
  }

  // Descargar archivo adjunto original
  const handleDownloadAdjunto = (adj) => {
    if (!adj?.contenido_base64) return
    const link = document.createElement('a')
    link.href = adj.contenido_base64
    link.download = adj.nombre_archivo || 'adjunto'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // Estampar o revocar Timbre de Validación de Envío a Reparación (exclusivo acarrasco@aguacol.cl)
  const handleToggleEnvioTercero = async (aprobado) => {
    if (!selectedOt || !canStampVb || envioSubmitting) return
    if (!selectedOt.es_servicio_tercero) {
      setFichaValidationError('Guarde primero los cambios de la OT como "Servicio a Tercero" antes de estampar el timbre de envío.')
      return
    }
    if (!aprobado) {
      const confirmed = window.confirm(
        `¿Desea revocar el timbre de validación de envío a reparación de la ${formatCodigoOt(selectedOt)}?`
      )
      if (!confirmed) return
    }

    setFichaValidationError('')
    setEnvioSubmitting(true)
    try {
      const updated = await registrarEnvioOtTercero(
        selectedOt.id,
        aprobado,
        aprobado ? fichaEnvioObs : '',
        equiposList
      )
      setOrdenesList((prev) =>
        prev.map((item) => (item.id === selectedOt.id ? updated : item))
      )
      fetchOtHistorialEstados(selectedOt.id).then((hist) => setFichaHistorial(hist || []))
      showToast(
        aprobado
          ? `Timbre de envío a reparación estampado en ${formatCodigoOt(updated)} (${updated.tercero_envio_codigo || 'Autorizado'})`
          : `Timbre de envío revocado en ${formatCodigoOt(updated)}`,
        aprobado ? 'success' : 'info'
      )
    } catch (err) {
      setFichaValidationError(err.message || 'No fue posible actualizar el timbre de envío a reparación.')
    } finally {
      setEnvioSubmitting(false)
    }
  }

  // Estampar o revocar Timbre VB° de Reparación (exclusivo acarrasco@aguacol.cl)
  const handleToggleVbTercero = async (aprobado) => {
    if (!selectedOt || !canStampVb || vbSubmitting) return
    if (!selectedOt.es_servicio_tercero) {
      setFichaValidationError('Guarde primero los cambios de la OT como "Servicio a Tercero" antes de estampar el timbre VB°.')
      return
    }
    if (!aprobado) {
      const confirmed = window.confirm(
        `¿Desea revocar el timbre VB° de la ${formatCodigoOt(selectedOt)}?`
      )
      if (!confirmed) return
    }

    setFichaValidationError('')
    setVbSubmitting(true)
    try {
      const updated = await registrarVbOtTercero(
        selectedOt.id,
        aprobado,
        aprobado ? fichaVbObs : '',
        equiposList
      )
      setOrdenesList((prev) =>
        prev.map((item) => (item.id === selectedOt.id ? updated : item))
      )
      fetchOtHistorialEstados(selectedOt.id).then((hist) => setFichaHistorial(hist || []))
      showToast(
        aprobado
          ? `Timbre VB° estampado en ${formatCodigoOt(updated)} (${updated.tercero_vb_codigo || 'Aprobado'})`
          : `Timbre VB° revocado en ${formatCodigoOt(updated)}`,
        aprobado ? 'success' : 'info'
      )
    } catch (err) {
      setFichaValidationError(err.message || 'No fue posible actualizar el timbre VB°.')
    } finally {
      setVbSubmitting(false)
    }
  }

  // Guardar datos o finalizar desde la Ficha Individual
  const handleSaveFichaChanges = async (e, forceFinalizar = false) => {
    if (readOnly) { if (e && e.preventDefault) e.preventDefault(); return }
    if (e) e.preventDefault()
    if (!selectedOt || fichaSaving) return

    setFichaValidationError('')

    const shouldFinalize = forceFinalizar || fichaPendingFinalizarMode
    if (shouldFinalize || selectedOt.estado === 'Finalizada') {
      if (!(fichaSolucion || '').trim()) {
        setFichaValidationError(
          'No es posible finalizar ni guardar una OT Finalizada con la Solución definitiva vacía.'
        )
        fichaSolucionInputRef.current?.focus()
        return
      }
    }

    setFichaSaving(true)
    try {
      const hasEquipoChanged = isUserAdmin && fichaEquipoId && fichaEquipoId !== selectedOt.equipo_id
      const targetEq = hasEquipoChanged ? equiposList.find((eq) => eq.id === fichaEquipoId) : null

      if (shouldFinalize && selectedOt.estado !== 'Finalizada') {
        const trimmedTec = (fichaTecnico || '').trim()
        const isTerceroValid = (fichaEsServicioTercero || selectedOt.es_servicio_tercero) && Boolean((fichaTerceroNombre || selectedOt.tercero_nombre || '').trim())
        if (parseTecnicos(trimmedTec).length === 0 && !isTerceroValid) {
          setFichaValidationError('Debe asignar un mecánico o empresa tercero antes de finalizar el trabajo.')
          return
        }
        if (!fichaEsServicioTercero && !fichaCondicionLinea) {
          setFichaValidationError('Debe seleccionar obligatoriamente la condición de la línea (Línea detenida o Línea produciendo).')
          return
        }
        if (fichaUtilizoRepuestos === 'si' && fichaRepuestosList.length === 0) {
          setFichaValidationError('Indicó que se utilizaron repuestos. Debe registrar al menos un repuesto consumido a continuación.')
          return
        }
        let totalFichaMinutos = null
        if (!fichaEsServicioTercero && fichaCondicionLinea === 'Línea detenida') {
          const h = parseInt(fichaTiempoHoras, 10) || 0
          const m = parseInt(fichaTiempoMinutos, 10) || 0
          totalFichaMinutos = Math.max(0, h * 60 + m)
        }

        // Si el administrador modificó el equipo, persistir el cambio
        if (hasEquipoChanged && targetEq) {
          const prevNombre = resolveOtEquipoDisplay(selectedOt, equiposList).equipoNombre
          await updateOrdenTrabajoDetails(
            selectedOt.id,
            {
              equipo_id: targetEq.id,
              area: targetEq.area || selectedOt.area,
              ubicacion: targetEq.ubicacion || targetEq.area || selectedOt.ubicacion,
              equipo_solicitado: targetEq.nombre,
              audit_comentario: `Equipo modificado por Administrador: ${prevNombre} → ${targetEq.nombre}`
            },
            session,
            equiposList
          )
        }

        const nowFinIso = new Date().toISOString()
        const ok = await executeStatusChangeWithOptimisticUi(selectedOt, 'Finalizada', {
          solucion_definitiva: fichaSolucion.trim(),
          trabajo_pendiente: (fichaTrabajoPendiente || '').trim() || null,
          tecnico: trimmedTec,
          condicion_linea: fichaEsServicioTercero ? null : fichaCondicionLinea,
          tiempo_detencion_minutos: fichaEsServicioTercero ? null : totalFichaMinutos,
          utilizo_repuestos: fichaUtilizoRepuestos === 'si',
          fecha_hora_fin_trabajo: nowFinIso,
          comentario: fichaEsServicioTercero
            ? `Finalizada desde Ficha (Servicio a Tercero — no suma tiempo). Solución: ${fichaSolucion.trim()}`
            : `Finalizada desde Ficha. Condición: ${fichaCondicionLinea}${totalFichaMinutos > 0 ? ` (${formatMinutosLegible(totalFichaMinutos)} detenida)` : ''}. Solución: ${fichaSolucion.trim()}`
        })
        if (ok) {
          setFichaPendingFinalizarMode(false)
          const dur = fichaEsServicioTercero
            ? 'Servicio a Tercero (no suma tiempo)'
            : totalFichaMinutos > 0
              ? `Tiempo línea detenida: ${formatMinutosLegible(totalFichaMinutos)}`
              : `Duración total: ${formatDuracionTrabajo(selectedOt.fecha_hora_inicio_trabajo || selectedOt.fecha_inicio, nowFinIso)}`
          showToast(`OT ${formatCodigoOt(selectedOt)} finalizada. ${dur}`, 'success')
        }
      } else {
        let totalFichaMinutos = null
        if (!fichaEsServicioTercero && fichaCondicionLinea === 'Línea detenida') {
          const h = parseInt(fichaTiempoHoras, 10) || 0
          const m = parseInt(fichaTiempoMinutos, 10) || 0
          totalFichaMinutos = Math.max(0, h * 60 + m)
        }
        if (fichaEsServicioTercero && !(fichaTerceroNombre || '').trim()) {
          setFichaValidationError('Debe indicar el nombre o razón social del tercero / proveedor externo.')
          return
        }
        const updatesPayload = {
          trabajo: fichaTrabajo,
          tecnico: fichaTecnico,
          prioridad: fichaPrioridad,
          solucion_definitiva: fichaSolucion,
          trabajo_pendiente: fichaTrabajoPendiente,
          condicion_linea: fichaCondicionLinea || null,
          tiempo_detencion_minutos: totalFichaMinutos,
          utilizo_repuestos: fichaUtilizoRepuestos === 'si'
        }

        if (isUserAdmin) {
          updatesPayload.equipos_adicionales = (fichaEquiposAdicionales || []).filter(
            (x) => x && x.id && x.id !== (fichaEquipoId || selectedOt.equipo_id)
          )
          updatesPayload.es_servicio_tercero = Boolean(fichaEsServicioTercero)
          updatesPayload.proveedor_id = fichaEsServicioTercero ? (fichaProveedorId || null) : null
          updatesPayload.tercero_nombre = fichaEsServicioTercero ? (fichaTerceroNombre || '').trim() || null : null
          updatesPayload.tercero_rut = fichaEsServicioTercero ? (fichaTerceroRut || '').trim() || null : null
          updatesPayload.tercero_contacto = fichaEsServicioTercero ? (fichaTerceroContacto || '').trim() || null : null
          updatesPayload.tercero_tipo_servicio = fichaEsServicioTercero ? (fichaTerceroTipoServicio || null) : null
          updatesPayload.tercero_alcance = fichaEsServicioTercero ? (fichaTerceroAlcance || '').trim() || null : null
          updatesPayload.tercero_solicitante_empresa = fichaEsServicioTercero
            ? (fichaSolicitanteEmpresa || '').trim() || null
            : null
          updatesPayload.tercero_solicitante_rut = fichaEsServicioTercero
            ? (fichaSolicitanteRut || '').trim() || null
            : null
        }

        if (hasEquipoChanged && targetEq) {
          const prevNombre = resolveOtEquipoDisplay(selectedOt, equiposList).equipoNombre
          updatesPayload.equipo_id = targetEq.id
          updatesPayload.area = targetEq.area || selectedOt.area
          updatesPayload.ubicacion = targetEq.ubicacion || targetEq.area || selectedOt.ubicacion
          updatesPayload.equipo_solicitado = targetEq.nombre
          updatesPayload.audit_comentario = `Equipo modificado por Administrador: ${prevNombre} → ${targetEq.nombre}`
        }

        const updated = await updateOrdenTrabajoDetails(
          selectedOt.id,
          updatesPayload,
          session,
          equiposList
        )
        setOrdenesList((prev) =>
          prev.map((item) => (item.id === selectedOt.id ? updated : item))
        )
        if (hasEquipoChanged) {
          fetchOtHistorialEstados(selectedOt.id).then((hist) => setFichaHistorial(hist || []))
          showToast(`Cambios guardados en ${formatCodigoOt(selectedOt)}. Equipo reasignado a: ${targetEq?.nombre || 'Nuevo equipo'}`, 'success')
        } else {
          showToast(`Cambios guardados en ${formatCodigoOt(selectedOt)}`, 'success')
        }
      }
    } catch (err) {
      setFichaValidationError(err.message || 'No fue posible actualizar la OT.')
    } finally {
      setFichaSaving(false)
    }
  }

  // Crear nueva OT
  const handleCreateNuevaOtSubmit = async (e) => {
    e.preventDefault()
    if (nuevaOtSubmitting) return

    if (!nuevaOtForm.trabajo.trim()) {
      setNuevaOtError('Debe ingresar la descripción del trabajo o problema.')
      return
    }
    if (nuevaOtForm.es_servicio_tercero && !(nuevaOtForm.tercero_nombre || '').trim()) {
      setNuevaOtError('Debe ingresar el nombre o razón social del tercero / contratista.')
      return
    }

    setNuevaOtError('')
    setNuevaOtSubmitting(true)

    try {
      let totalMinutos = null
      if (nuevaOtForm.condicion_linea === 'Línea detenida') {
        const h = parseInt(nuevaOtForm.tiempo_detencion_horas, 10) || 0
        const m = parseInt(nuevaOtForm.tiempo_detencion_minutos, 10) || 0
        totalMinutos = Math.max(0, h * 60 + m)
      }
      const userDisp = getUserDisplayInfo(session?.user)
      const solicitanteDefault = userDisp?.name || session?.user?.email || 'Mantenimiento AGUACOL'
      const created = await createOrdenTrabajo(
        {
          ...nuevaOtForm,
          solicitante_nombre: nuevaOtForm.es_servicio_tercero ? solicitanteDefault : undefined,
          solicitante_area: nuevaOtForm.es_servicio_tercero ? 'Mantenimiento' : undefined,
          tiempo_detencion_minutos: totalMinutos
        },
        equiposList,
        session
      )
      let adjuntosSubidos = 0
      if (nuevaOtAdjuntos.length > 0 && created?.id) {
        try {
          const uploaded = await uploadAdjuntosDeOt(created.id, nuevaOtAdjuntos, solicitanteDefault)
          adjuntosSubidos = uploaded.length
        } catch (adjErr) {
          console.warn('Error al subir adjuntos de OT nueva:', adjErr)
          showToast(
            `${formatCodigoOt(created)} creada, pero falló la subida de adjuntos: ${adjErr.message}`,
            'error'
          )
        }
      }
      setOrdenesList((prev) => {
        if (prev.some((x) => x.id === created.id)) return prev
        return [created, ...prev]
      })
      setIsNuevaOtModalOpen(false)
      setNuevaOtForm(INITIAL_NUEVA_OT_FORM)
      setNuevaOtExtraEquipoId('')
      setNuevaOtAdjuntos([])
      setMobileActiveTab('Pendiente')
      if (created.es_servicio_tercero) {
        setSelectedOtId(created.id)
        showToast(
          `${formatCodigoOt(created)} creada para tercero${adjuntosSubidos > 0 ? ` con ${adjuntosSubidos} adjunto(s)` : ''}. Lista para exportar PDF.`,
          'success'
        )
      } else {
        showToast(`${formatCodigoOt(created)} creada en Pendientes`, 'success')
      }
    } catch (err) {
      setNuevaOtError(err.message || 'Error al crear la Orden de Trabajo.')
    } finally {
      setNuevaOtSubmitting(false)
    }
  }

  // Manejadores de Drag & Drop
  const handleDragStart = (e, ot) => {
    if (readOnly) { e.preventDefault(); return }
    setDraggedOtId(ot.id)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', ot.id)
  }

  const handleDragOverColumn = (e, estadoCol) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (dragOverColumn !== estadoCol) {
      setDragOverColumn(estadoCol)
    }
  }

  const handleDropOnColumn = (e, targetEstado) => {
    e.preventDefault()
    const droppedId = e.dataTransfer.getData('text/plain') || draggedOtId
    setDragOverColumn(null)
    setDraggedOtId(null)

    if (!droppedId) return
    const ot = ordenesList.find((item) => item.id === droppedId)
    if (!ot || ot.estado === targetEstado) return

    setMobileActiveTab(targetEstado)
    handleInitiateStatusChange(ot, targetEstado, 'drag')
  }

  const handleDragEnd = () => {
    setDraggedOtId(null)
    setDragOverColumn(null)
  }

  // Soporte táctil de swipe horizontal entre pestañas en móvil
  const handleTouchStartBoard = (e) => {
    if (e.touches && e.touches.length === 1) {
      touchStartXRef.current = e.touches[0].clientX
    }
  }

  const handleTouchEndBoard = (e) => {
    if (touchStartXRef.current === null || !e.changedTouches || e.changedTouches.length === 0) {
      return
    }
    const deltaX = e.changedTouches[0].clientX - touchStartXRef.current
    touchStartXRef.current = null
    if (Math.abs(deltaX) < 70) return

    const currentIndex = ESTADOS_OT.indexOf(mobileActiveTab)
    if (deltaX < -70 && currentIndex < ESTADOS_OT.length - 1) {
      setMobileActiveTab(ESTADOS_OT[currentIndex + 1])
    } else if (deltaX > 70 && currentIndex > 0) {
      setMobileActiveTab(ESTADOS_OT[currentIndex - 1])
    }
  }

  // Helper para agregar/quitar técnico en selector rápido del modal
  const toggleTecnicoInString = (currentStr, tecNombre) => {
    const list = parseTecnicos(currentStr)
    const exists = list.some((t) => t.toLowerCase() === tecNombre.toLowerCase())
    if (exists) {
      const next = list.filter((t) => t.toLowerCase() !== tecNombre.toLowerCase())
      return next.join(' / ')
    }
    return [...list, tecNombre].join(' / ')
  }

  // Renderizado de cada Tarjeta OT (Estética limpia tipo Fracttal)
  const renderOtCard = (ot) => {
    const codigo = formatCodigoOt(ot)
    const { equipoNombre, ubicacionDisplay } = resolveOtEquipoDisplay(ot, equiposList)
    const meta = ESTADO_META[ot.estado] || ESTADO_META['Pendiente']
    const isDragging = draggedOtId === ot.id
    const isUpdatingCard = updatingOtId === ot.id
    const origenLabel = ot.origen || 'Manual'
    const expandida = Boolean(expandidas[ot.id])

    return (
      <article
        key={ot.id}
        data-testid={`ot-card-${codigo}`}
        data-ot-id={ot.id}
        data-ot-estado={ot.estado}
        className={`ot-kanban-card ${meta.cardClass} ${isDragging ? 'is-dragging' : ''} ${isUpdatingCard ? 'is-updating-card' : ''
          } ${expandida ? 'ot-card-abierta' : 'ot-card-compacta'}`}
        draggable={!isUpdatingCard && !readOnly}
        onDragStart={(e) => handleDragStart(e, ot)}
        onDragEnd={handleDragEnd}
        onClick={() => toggleExpandida(ot.id)}
        role="button"
        tabIndex={0}
        aria-expanded={expandida}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            toggleExpandida(ot.id)
          }
        }}
      >
        {/* Cabecera: Número OT + Badge de Estado */}
        <div className="ot-card-header-row">
          <span className="ot-card-number">{codigo}</span>
          <span className="ot-card-header-right">
            <span className={`ot-status-badge ${meta.badgeClass}`}>
              {isUpdatingCard ? 'Actualizando...' : meta.label}
            </span>
            <Icon n="down" size="1.1em" className={`ot-card-chev ${expandida ? 'abierta' : ''}`} />
          </span>
        </div>

        {/* Resumen siempre visible: lo justo para ubicar la OT de un vistazo */}
        {(() => {
          const allEqs = getOtEquiposList(ot, equiposList)
          const extraCount = allEqs.length > 1 ? allEqs.length - 1 : 0
          return (
            <h4 className="ot-card-equipo">
              {equipoNombre}
              {extraCount > 0 && (
                <span className="ot-card-multi-eq-badge" title={allEqs.map((e) => e.nombre).join(', ')}>
                  +{extraCount} {extraCount === 1 ? 'equipo' : 'equipos'}
                </span>
              )}
            </h4>
          )
        })()}
        {ot.es_servicio_tercero && (
          <div className="ot-card-tercero-strip">
            <Icon n="doc" size="0.95em" />
            <span>
              <strong>Servicio a Tercero:</strong> {ot.tercero_nombre || 'Proveedor externo'}
            </span>
            {ot.tercero_envio_aprobado && (
              <span className="ot-card-envio-chip" title={`Envío validado por ${ot.tercero_envio_usuario_nombre || 'Álvaro Carrasco'}`}>
                <Icon n="check" size="0.85em" /> Envío
              </span>
            )}
            {ot.tercero_vb_aprobado && (
              <span className="ot-card-vb-chip" title={`VB° aprobado por ${ot.tercero_vb_usuario_nombre || 'Álvaro Carrasco'}`}>
                <Icon n="check" size="0.85em" /> V°B°
              </span>
            )}
          </div>
        )}
        <p className="ot-card-trabajo">{ot.trabajo}</p>
        <div className="ot-card-resumen">
          <span className="ot-card-tecnico-name">
            {ot.tecnico ? formatTecnicos(ot.tecnico) : ot.es_servicio_tercero ? `Tercero: ${ot.tercero_nombre || 'Externo'}` : formatTecnicos(ot.tecnico)}
          </span>
          <span className="ot-card-date">{formatFechaHoraCL(ot.fecha_reporte)}</span>
          {ot.condicion_linea === 'Línea detenida' && (
            <span className="ot-condicion-badge detenida"><Icon n="stop" size="1em" /> Detenida</span>
          )}
        </div>

        {expandida && (
          <div className="ot-card-detalle">
            <span className="ot-card-ubicacion">{ubicacionDisplay}</span>
            {/* Solicitante si proviene de Solicitud QR */}
            {ot.solicitante_nombre && (
              <div className="ot-card-solicitante-row">
                <span><Icon n="user" size="1em" /> Solicitante:</span>
                <strong className="ot-card-solicitante-name">
                  {ot.solicitante_nombre} ({ot.solicitante_area || ot.area || 'Planta'})
                </strong>
              </div>
            )}

            {/* Condición de línea si está definida */}
            {ot.condicion_linea && ot.condicion_linea !== 'Línea detenida' && (
              <div>
                <span
                  className={`ot-condicion-badge ${ot.condicion_linea === 'Línea detenida' ? 'detenida' : 'produciendo'
                    }`}
                >
                  {ot.condicion_linea === 'Línea detenida' ? <><Icon n="stop" size="1em" /> Línea detenida</> : <><Icon n="zap" size="1em" /> Línea produciendo</>}
                </span>
              </div>
            )}

            {/* Tiempo detenido / Duración de trabajo (las OT de servicio a terceros no suman tiempo) */}
            {!ot.es_servicio_tercero && (
              ot.tiempo_detencion_minutos > 0 ? (
                <div>
                  <span className="ot-card-duracion-badge ot-badge-detencion">
                    <Icon n="stop" size="1em" /> Detenida: {formatMinutosLegible(ot.tiempo_detencion_minutos)}
                  </span>
                </div>
              ) : (
                ot.estado === 'Finalizada' &&
                (ot.fecha_hora_inicio_trabajo || ot.fecha_inicio) &&
                (ot.fecha_hora_fin_trabajo || ot.fecha_finalizacion) && (
                  <div>
                    <span className="ot-card-duracion-badge">
                      <Icon n="timer" size="1em" /> {formatDuracionTrabajo(
                        ot.fecha_hora_inicio_trabajo || ot.fecha_inicio,
                        ot.fecha_hora_fin_trabajo || ot.fecha_finalizacion
                      )}
                    </span>
                  </div>
                )
              )
            )}

            {/* Indicador de repuestos utilizados */}
            {ot.utilizo_repuestos && (
              <div style={{ fontSize: '0.74rem', color: '#38bdf8', fontWeight: 600 }}>
                <Icon n="gear" size="1em" /> Con repuestos de inventario
              </div>
            )}

            {/* Solución resumida si está finalizada */}
            {ot.estado === 'Finalizada' && ot.solucion_definitiva && (
              <div className="ot-card-solucion-box">
                <strong>Solución:</strong> {ot.solucion_definitiva}
              </div>
            )}

            <div className="ot-card-meta-footer">
              <span
                className={`ot-card-origin-badge origin-${origenLabel
                  .toLowerCase()
                  .normalize('NFD')
                  .replace(/[̀-ͯ]/g, '')}`}
              >
                {origenLabel}
              </span>
            </div>

            {/* Acciones de la tarjeta */}
            <div
              className="ot-card-actions-row"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              {canEditOtStatus && ot.estado === 'Pendiente' && (
                <button
                  type="button"
                  className="ot-card-btn ot-card-btn-iniciar"
                  data-testid={`btn-iniciar-${codigo}`}
                  disabled={isUpdatingCard}
                  onClick={() => handleInitiateStatusChange(ot, 'En curso', 'button')}
                >
                  {isUpdatingCard ? 'Actualizando...' : 'Iniciar'}
                </button>
              )}

              {canEditOtStatus && ot.estado === 'En curso' && (
                <button
                  type="button"
                  className="ot-card-btn ot-card-btn-finalizar"
                  data-testid={`btn-finalizar-${codigo}`}
                  disabled={isUpdatingCard}
                  onClick={() => handleInitiateStatusChange(ot, 'Finalizada', 'button')}
                >
                  {isUpdatingCard ? 'Actualizando...' : 'Finalizar'}
                </button>
              )}

              {canEditOtStatus && ot.estado === 'Finalizada' && (
                <button
                  type="button"
                  className="ot-card-btn ot-card-btn-reabrir"
                  data-testid={`btn-reabrir-${codigo}`}
                  disabled={isUpdatingCard}
                  onClick={() => handleInitiateStatusChange(ot, 'En curso', 'button')}
                >
                  {isUpdatingCard ? 'Actualizando...' : 'Reabrir'}
                </button>
              )}

              {ot.es_servicio_tercero && (
                <button
                  type="button"
                  className="ot-card-btn ot-card-btn-doc"
                  disabled={pdfExportingId === ot.id}
                  onClick={() => handleExportPdfOt(ot)}
                  title="Exportar documento PDF oficial de la OT de servicio a tercero"
                >
                  <Icon n="download" size="0.95em" /> {pdfExportingId === ot.id ? 'Generando...' : 'Exportar PDF'}
                </button>
              )}

              <button
                type="button"
                className="ot-card-btn ot-card-btn-ver"
                data-testid={`btn-ficha-${codigo}`}
                onClick={() => setSelectedOtId(ot.id)}
              >
                {canEditOtStatus ? 'Ver OT' : 'Ver detalle'}
              </button>

              {isUserAdmin && (
                <button
                  type="button"
                  className="ot-card-btn ot-card-btn-eliminar"
                  data-testid={`btn-eliminar-${codigo}`}
                  disabled={deletingOtId === ot.id || isUpdatingCard}
                  onClick={(e) => {
                    e.stopPropagation()
                    handleEliminarOt(ot)
                  }}
                  title={`Eliminar permanentemente ${codigo}`}
                >
                  <Icon n="trash" size="0.9em" />
                  {deletingOtId === ot.id ? '...' : 'Eliminar'}
                </button>
              )}
            </div>
          </div>
        )}
      </article>
    )
  }

  // Renderizado a prueba de fallos para garantizar que ninguna tarjeta dañada rompa el Kanban
  const safeRenderOtCard = (ot) => {
    try {
      return renderOtCard(ot)
    } catch (err) {
      console.error(`Error al renderizar tarjeta OT ${ot?.id}:`, err)
      const cod = formatCodigoOt(ot)
      return (
        <article key={ot?.id || Math.random()} className="ot-kanban-card ot-card-error">
          <div className="ot-card-header-row">
            <span className="ot-card-number">{cod}</span>
            <span className="ot-status-badge ot-badge-pendiente">{ot?.estado || 'Revisar'}</span>
          </div>
          <div className="ot-card-asset-info">
            <h4 className="ot-card-equipo">{ot?.ubicacion || 'Equipo'}</h4>
          </div>
          <p className="ot-card-trabajo">{ot?.trabajo || 'Descripción de trabajo'}</p>
          <div className="ot-card-actions-row">
            <button
              type="button"
              className="ot-card-btn ot-card-btn-ver"
              onClick={() => setSelectedOtId(ot?.id)}
            >
              Ver detalle
            </button>
          </div>
        </article>
      )
    }
  }

  return (
    <div className="ot-module-wrapper">
      {/* 1. CABECERA ESTABLE SIN SPINNER DE PARPADEO (#3 y #5) */}
      <header className="ot-clean-header">
        <div className="ot-clean-header-left">
          <h1 className="ot-clean-title">Órdenes de Trabajo</h1>
          <p className="ot-clean-subtitle">
            Gestión y seguimiento de trabajos de mantenimiento
            {userAllowedArea && userAllowedArea.toLowerCase() !== 'mantenimiento' && (
              <span className="ot-user-area-badge" style={{ marginLeft: '8px', color: '#38bdf8', fontWeight: 600 }}>
                • Área sugerida: {userAllowedArea}
              </span>
            )}
            {backgroundRefreshing && (
              <span style={{ marginLeft: '8px', color: '#94a3b8', fontSize: '0.8rem' }}>
                (Sincronizando...)
              </span>
            )}
          </p>
        </div>

        <div className="ot-clean-header-actions">
          <button
            type="button"
            className="btn-secondary"
            data-testid="btn-qr-planta"
            onClick={() => setIsQrPlantModalOpen(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <Icon n="doc" size="1.1em" /> Código QR Planta
          </button>
          <button
            type="button"
            className="btn-secondary ot-btn-header-dash"
            onClick={onNavigateToDashboard}
          >
            Ver Dashboard
          </button>
          {canCreateOt && (<button
            type="button"
            className="btn-primary ot-btn-header-new"
            data-testid="btn-nueva-ot"
            onClick={() => {
              setNuevaOtError('')
              setIsNuevaOtModalOpen(true)
            }}
          >
            + Nueva OT
          </button>)}
        </div>
      </header>

      {/* NOTIFICACIÓN VISUAL FLOTANTE (Toast) */}
      {toastMessage && (
        <div
          data-testid="ot-toast-banner"
          className={`ot-toast-alert ot-toast-${toastMessage.type}`}
          role="status"
        >
          <span className="ot-toast-text">{toastMessage.text}</span>
          <button
            type="button"
            className="ot-toast-close"
            onClick={() => setToastMessage(null)}
            aria-label="Cerrar aviso"
          >
            <Icon n="x" />
          </button>
        </div>
      )}

      {/* 2. 4 TARJETAS KPI SUPERIORES EN UNA SOLA FILA DESKTOP (#4) */}
      <div className="ot-kpi-cards-grid" data-testid="ot-metrics-strip">
        <div
          className="ot-kpi-card kpi-card-pendiente"
          onClick={() => setMobileActiveTab('Pendiente')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setMobileActiveTab('Pendiente')}
        >
          <span className="ot-kpi-number" data-testid="metric-pendientes-count">
            {liveCounts.pendientes}
          </span>
          <span className="ot-kpi-label">OT Pendientes</span>
        </div>

        <div
          className="ot-kpi-card kpi-card-encurso"
          onClick={() => setMobileActiveTab('En curso')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setMobileActiveTab('En curso')}
        >
          <span className="ot-kpi-number" data-testid="metric-encurso-count">
            {liveCounts.enCurso}
          </span>
          <span className="ot-kpi-label">OT En curso</span>
        </div>

        <div
          className="ot-kpi-card kpi-card-finalizada"
          onClick={() => setMobileActiveTab('Finalizada')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setMobileActiveTab('Finalizada')}
        >
          <span className="ot-kpi-number" data-testid="metric-finalizadas-count">
            {liveCounts.finalizadasTotal}
          </span>
          <span className="ot-kpi-label">Finalizadas</span>
        </div>

        <div className="ot-kpi-card kpi-card-cerradas-mes"
          onClick={() => setMobileActiveTab('Finalizada')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setMobileActiveTab('Finalizada')}
        >
          <span className="ot-kpi-number" data-testid="metric-finalizadas-mes-count">
            {liveCounts.finalizadasMesActual}
          </span>
          <span className="ot-kpi-label">Cerradas mes</span>
        </div>
      </div>

      {/* 3. FILTROS EN UNA SOLA BARRA HORIZONTAL (#5) */}
      <div className={`ot-compact-filters-bar ${filtrosAbiertos ? 'ot-filtros-abiertos' : ''}`}>
        <div className="ot-filter-input-wrap">
          <input
            type="text"
            className="ot-filter-search-input"
            placeholder="Buscar OT..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Buscar OT"
          />
        </div>
        {/* Solo teléfono: los filtros se pliegan para que el tablero se vea de inmediato */}
        <button
          type="button"
          className="ot-filtros-toggle"
          aria-expanded={filtrosAbiertos}
          onClick={() => setFiltrosAbiertos((v) => !v)}
        >
          Filtros{(filterArea || filterEquipoId || filterTecnico || filterOrigen || filterServicioTercero) ? ' (activos)' : ''}
          <Icon n={filtrosAbiertos ? 'x' : 'down'} size="1em" />
        </button>

        <Select
          className="ot-filter-select-item"
          value={filterArea}
          onChange={(e) => {
            hasUserSelectedAreaRef.current = true
            setFilterArea(e.target.value)
            setFilterEquipoId('')
          }}
          aria-label="Área"
        >
          <option value="">Todas las áreas ({ordenesList.length})</option>
          {areasCatalogo.map((ar) => {
            const count = ordenesList.filter((ot) => isOtInAllowedArea(ot, ar, equiposList)).length
            return (
              <option key={ar} value={ar}>
                {ar} {count > 0 ? `(${count})` : '(0)'}
              </option>
            )
          })}
        </Select>

        <Select
          className="ot-filter-select-item"
          value={filterEquipoId}
          onChange={(e) => setFilterEquipoId(e.target.value)}
          aria-label="Equipo"
        >
          <option value="">Equipo</option>
          {equiposVisibles.map((eq) => (
            <option key={eq.id} value={eq.id}>
              {eq.nombre}
            </option>
          ))}
        </Select>

        <Select
          className="ot-filter-select-item"
          value={filterTecnico}
          onChange={(e) => setFilterTecnico(e.target.value)}
          aria-label="Técnico"
        >
          <option value="">Técnico</option>
          {tecnicosCatalogo.map((tec) => (
            <option key={tec} value={tec}>
              {tec}
            </option>
          ))}
        </Select>

        <Select
          className="ot-filter-select-item"
          value={filterOrigen}
          onChange={(e) => setFilterOrigen(e.target.value)}
          aria-label="Origen"
        >
          <option value="">Origen</option>
          {ORIGENES_OT.map((orig) => (
            <option key={orig} value={orig}>
              {orig}
            </option>
          ))}
        </Select>

        <Select
          className="ot-filter-select-item"
          value={filterServicioTercero}
          onChange={(e) => setFilterServicioTercero(e.target.value)}
          aria-label="Tipo de ejecución"
        >
          <option value="">Interna y Terceros</option>
          <option value="tercero">Solo Servicio a Tercero</option>
          <option value="interno">Solo Mantención Interna</option>
        </Select>

        <button
          type="button"
          className="ot-filter-clear-btn"
          onClick={handleClearAllFilters}
          disabled={!searchQuery && !filterArea && !filterEquipoId && !filterTecnico && !filterOrigen && !filterServicioTercero}
        >
          Limpiar
        </button>
      </div>

      {/* 4. PESTAÑAS PARA MÓVIL (#10) */}
      <div className="ot-mobile-tabs-bar" role="tablist" aria-label="Estados de Órdenes de Trabajo">
        {ESTADOS_OT.map((estadoKey) => {
          const meta = ESTADO_META[estadoKey]
          const count = columnsMap[estadoKey]?.length || 0
          const isActive = mobileActiveTab === estadoKey
          const isDragTarget = dragOverColumn === estadoKey
          return (
            <button
              key={estadoKey}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`mobile-tab-${estadoKey}`}
              className={`ot-mobile-tab-btn ${isActive ? 'active' : ''} ${isDragTarget ? 'drag-over' : ''
                } tab-${estadoKey.toLowerCase().replace(/\s+/g, '')}`}
              onClick={() => setMobileActiveTab(estadoKey)}
              onDragOver={(e) => handleDragOverColumn(e, estadoKey)}
              onDrop={(e) => handleDropOnColumn(e, estadoKey)}
            >
              <span className="ot-mobile-tab-title">{meta.shortTitle}</span>
              <span className="ot-mobile-tab-count">{count}</span>
            </button>
          )
        })}
      </div>

      {/* Aviso de error de conexión */}
      {storageMode === 'error' && (
        <div className="alert-error" role="alert" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.8rem' }}>
          <span><Icon n="warn" size="1em" /> Hubo un problema al conectar con el servidor de órdenes de trabajo.</span>
          <button type="button" className="btn-secondary" style={{ fontSize: '0.8rem', padding: '0.3rem 0.75rem', whiteSpace: 'nowrap' }} onClick={onRefresh}>
            Reintentar
          </button>
        </div>
      )}

      {/* Aviso de filtro activo cuando no hay resultados en la selección */}
      {filteredOrdenes.length === 0 && (
        <div
          data-testid="ot-filter-empty-banner"
          style={{
            background: 'rgba(56, 189, 248, 0.08)',
            border: '1px solid rgba(56, 189, 248, 0.25)',
            borderRadius: '10px',
            padding: '0.85rem 1.15rem',
            marginBottom: '1.1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
            fontSize: '0.88rem'
          }}
        >
          <span style={{ color: '#e2e8f0' }}>
            <Icon n="info" size="1em" /> No hay órdenes registradas con los filtros seleccionados
            {filterArea ? ` (Área: ${filterArea})` : ''}.
          </span>
          <button
            type="button"
            className="btn-secondary"
            style={{ fontSize: '0.8rem', padding: '0.35rem 0.85rem', whiteSpace: 'nowrap' }}
            onClick={handleClearAllFilters}
          >
            Ver todas las órdenes de la planta ({ordenesList.length})
          </button>
        </div>
      )}

      {/* 5. CARGA INICIAL ÚNICA O TABLERO KANBAN PRINCIPAL DE 3 COLUMNAS (#2, #6, #9, #12, #15) */}
      {initialLoading && ordenesList.length === 0 ? (
        <div className="ot-initial-loading-box" data-testid="ot-initial-loading">
          <span className="ot-initial-spinner" aria-hidden="true" />
          <p className="ot-initial-loading-text">Cargando órdenes...</p>
        </div>
      ) : (
        <div
          className="ot-kanban-board"
          onTouchStart={handleTouchStartBoard}
          onTouchEnd={handleTouchEndBoard}
        >
          {ESTADOS_OT.map((estadoKey) => {
            const meta = ESTADO_META[estadoKey]
            const cards = columnsMap[estadoKey] || []
            const isMobileVisible = mobileActiveTab === estadoKey
            const isDragTarget = dragOverColumn === estadoKey
            const draggedOtObj = draggedOtId
              ? ordenesList.find((o) => o.id === draggedOtId)
              : null
            const showDropCue =
              isDragTarget && (!draggedOtObj || draggedOtObj.estado !== estadoKey)

            return (
              <div
                key={estadoKey}
                data-testid={`kanban-col-${estadoKey}`}
                data-column-estado={estadoKey}
                className={`ot-kanban-column ${meta.columnClass} ${isMobileVisible ? 'mobile-active-col' : 'mobile-hidden-col'
                  } ${showDropCue ? 'is-drag-over' : ''}`}
                onDragOver={(e) => handleDragOverColumn(e, estadoKey)}
                onDragLeave={() => {
                  if (dragOverColumn === estadoKey) setDragOverColumn(null)
                }}
                onDrop={(e) => handleDropOnColumn(e, estadoKey)}
              >
                <div className="ot-kanban-col-header">
                  <h3 className="ot-kanban-col-title">
                    {meta.colTitle}{' '}
                    <span className="ot-kanban-col-count" data-testid={`col-count-${estadoKey}`}>
                      ({cards.length})
                    </span>
                  </h3>
                </div>

                {showDropCue && (
                  <div className="ot-kanban-drop-indicator">
                    Mover a {meta.label}
                  </div>
                )}

                <div className="ot-kanban-col-body">
                  {cards.length === 0 ? (
                    <div className="ot-kanban-empty-state">
                      <p>{meta.emptyText}</p>
                      {(filterArea || filterEquipoId || filterTecnico || filterOrigen || searchQuery) && (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ marginTop: '0.55rem', fontSize: '0.78rem', padding: '0.3rem 0.65rem' }}
                          onClick={handleClearAllFilters}
                        >
                          Limpiar filtros
                        </button>
                      )}
                    </div>
                  ) : (
                    cards.map((ot) => safeRenderOtCard(ot))
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ==========================================================================
          MODAL 1: FICHA INDIVIDUAL DE ORDEN DE TRABAJO (#14)
         ========================================================================== */}
      {selectedOt && (
        <div
          className="modal-overlay"
          onClick={() => !fichaSaving && setSelectedOtId(null)}
        >
          <div
            className="modal-container modal-wide ot-ficha-modal"
            data-testid="ot-ficha-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const codigo = formatCodigoOt(selectedOt)
              const { equipoNombre, ubicacionDisplay } = resolveOtEquipoDisplay(
                selectedOt,
                equiposList
              )
              const previewEq = isUserAdmin && fichaEquipoId && fichaEquipoId !== selectedOt.equipo_id
                ? equiposList.find((e) => e.id === fichaEquipoId)
                : null
              const titleEquipo = previewEq ? previewEq.nombre : equipoNombre
              const titleUbicacion = previewEq
                ? (previewEq.area || previewEq.ubicacion || ubicacionDisplay)
                : ubicacionDisplay
              const meta = ESTADO_META[selectedOt.estado] || ESTADO_META['Pendiente']

              return (
                <>
                  <div className="modal-header ot-ficha-header">
                    <div>
                      <div className="ot-ficha-badges-row">
                        <span className="ot-ficha-code" data-testid="ficha-codigo-ot">
                          {codigo}
                        </span>
                        <span
                          className={`ot-status-badge ${meta.badgeClass}`}
                          data-testid="ficha-estado-badge"
                        >
                          {meta.label}
                        </span>
                        <span className="ot-ficha-origin-tag">
                          Origen: <strong>{selectedOt.origen || 'Manual'}</strong>
                        </span>
                        {selectedOt.es_servicio_tercero && (
                          <span className="ot-ficha-tercero-badge">
                            <Icon n="doc" size="0.95em" /> Servicio a Tercero
                          </span>
                        )}
                        {selectedOt.es_servicio_tercero && selectedOt.tercero_envio_aprobado && (
                          <span className="ot-ficha-envio-badge" title={`Código envío: ${selectedOt.tercero_envio_codigo || ''}`}>
                            <Icon n="check" size="0.95em" /> Envío a Reparación Validado
                          </span>
                        )}
                        {selectedOt.es_servicio_tercero && selectedOt.tercero_vb_aprobado && (
                          <span className="ot-ficha-vb-badge" title={`Código: ${selectedOt.tercero_vb_codigo || ''}`}>
                            <Icon n="check" size="0.95em" /> V°B° Reparación Aprobado
                          </span>
                        )}
                        {selectedOt.solicitante_nombre && (
                          <span className="ot-ficha-origin-tag" style={{ background: '#e0f2fe', color: '#0369a1' }}>
                            Solicitante: <strong>{selectedOt.solicitante_nombre} ({selectedOt.solicitante_area || selectedOt.area || 'Planta'})</strong>
                          </span>
                        )}
                        {!selectedOt.es_servicio_tercero && (
                          selectedOt.tiempo_detencion_minutos > 0 ? (
                            <span className="ot-card-duracion-badge ot-badge-detencion">
                              <Icon n="stop" size="1em" /> Línea detenida: {formatMinutosLegible(selectedOt.tiempo_detencion_minutos)}
                            </span>
                          ) : (
                            selectedOt.estado === 'Finalizada' &&
                            (selectedOt.fecha_hora_inicio_trabajo || selectedOt.fecha_inicio) &&
                            (selectedOt.fecha_hora_fin_trabajo || selectedOt.fecha_finalizacion) && (
                              <span className="ot-card-duracion-badge">
                                <Icon n="timer" size="1em" /> Duración: {formatDuracionTrabajo(
                                  selectedOt.fecha_hora_inicio_trabajo || selectedOt.fecha_inicio,
                                  selectedOt.fecha_hora_fin_trabajo || selectedOt.fecha_finalizacion
                                )}
                              </span>
                            )
                          )
                        )}
                      </div>
                      <h2 className="modal-title" style={{ marginTop: '0.35rem' }}>
                        {titleEquipo} — <span style={{ fontWeight: 500 }}>{titleUbicacion}</span>
                        {previewEq && (
                          <span style={{ fontSize: '0.75rem', color: '#38bdf8', fontWeight: 600, marginLeft: '0.6rem' }}>
                            (Reasignando)
                          </span>
                        )}
                      </h2>
                    </div>

                    <button
                      type="button"
                      className="modal-close-btn"
                      data-testid="btn-cerrar-ficha"
                      onClick={() => setSelectedOtId(null)}
                    >
                      <Icon n="x" />
                    </button>
                  </div>

                  <div className="modal-body ot-ficha-body">
                    {/* Selector de Estado y acciones rápidas */}
                    <div className="ot-ficha-status-bar">
                      <div className="ot-ficha-status-selector-group">
                        <label
                          htmlFor="ficha-estado-select"
                          className="ot-ficha-status-label"
                        >
                          Estado
                        </label>
                        <Select
                          id="ficha-estado-select"
                          data-testid="ficha-estado-select"
                          className={`form-select ot-ficha-status-select select-${selectedOt.estado
                            .toLowerCase()
                            .replace(/\s+/g, '')}`}
                          value={fichaPendingFinalizarMode ? 'Finalizada' : selectedOt.estado}
                          onChange={(e) => {
                            const nextSt = e.target.value
                            if (nextSt === selectedOt.estado) {
                              setFichaPendingFinalizarMode(false)
                              setFichaValidationError('')
                              return
                            }
                            if (nextSt === 'Finalizada') {
                              if ((fichaSolucion || '').trim()) {
                                executeStatusChangeWithOptimisticUi(selectedOt, 'Finalizada', {
                                  solucion_definitiva: fichaSolucion.trim(),
                                  trabajo_pendiente: (fichaTrabajoPendiente || '').trim() || null,
                                  tecnico: (fichaTecnico || '').trim() || selectedOt.tecnico,
                                  comentario: `Finalizada desde Ficha de OT. Solución: ${fichaSolucion.trim()}`
                                })
                              } else {
                                setFichaPendingFinalizarMode(true)
                                setFichaValidationError(
                                  'Para finalizar la OT es obligatorio ingresar la Solución definitiva a continuación.'
                                )
                                setTimeout(() => {
                                  fichaSolucionInputRef.current?.focus()
                                }, 50)
                              }
                            } else {
                              setFichaPendingFinalizarMode(false)
                              handleInitiateStatusChange(selectedOt, nextSt, 'ficha')
                            }
                          }}
                        >
                          {ESTADOS_OT.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div className="ot-ficha-quick-actions">
                        {selectedOt.estado === 'Pendiente' && (
                          <button
                            type="button"
                            className="ot-card-btn ot-card-btn-iniciar"
                            data-testid="ficha-btn-iniciar"
                            onClick={() =>
                              handleInitiateStatusChange(selectedOt, 'En curso', 'ficha')
                            }
                          >
                            Iniciar OT
                          </button>
                        )}
                        {selectedOt.estado === 'En curso' && (
                          <>
                            <button
                              type="button"
                              className="ot-card-btn ot-card-btn-finalizar"
                              data-testid="ficha-btn-finalizar"
                              onClick={() => {
                                if ((fichaSolucion || '').trim()) {
                                  handleSaveFichaChanges(null, true)
                                } else {
                                  setFichaPendingFinalizarMode(true)
                                  setFichaValidationError(
                                    'No es posible finalizar la OT sin ingresar una solución definitiva.'
                                  )
                                  fichaSolucionInputRef.current?.focus()
                                }
                              }}
                            >
                              Finalizar OT
                            </button>
                            <button
                              type="button"
                              className="ot-card-btn ot-card-btn-ver"
                              onClick={() =>
                                handleInitiateStatusChange(selectedOt, 'Pendiente', 'ficha')
                              }
                            >
                              Mover a Pendiente
                            </button>
                          </>
                        )}
                        {selectedOt.estado === 'Finalizada' && (
                          <button
                            type="button"
                            className="ot-card-btn ot-card-btn-reabrir"
                            data-testid="ficha-btn-reabrir"
                            onClick={() =>
                              handleInitiateStatusChange(selectedOt, 'En curso', 'ficha')
                            }
                          >
                            Reabrir OT
                          </button>
                        )}
                        {(selectedOt.es_servicio_tercero || fichaEsServicioTercero) && (
                          <button
                            type="button"
                            className="ot-card-btn ot-card-btn-doc"
                            disabled={pdfExportingId === selectedOt.id}
                            onClick={() =>
                              handleExportPdfOt({
                                ...selectedOt,
                                equipo_id: fichaEquipoId || selectedOt.equipo_id,
                                equipos_adicionales: fichaEquiposAdicionales,
                                es_servicio_tercero: fichaEsServicioTercero,
                                tercero_nombre: fichaTerceroNombre,
                                tercero_rut: fichaTerceroRut,
                                tercero_contacto: fichaTerceroContacto,
                                tercero_tipo_servicio: fichaTerceroTipoServicio,
                                tercero_alcance: fichaTerceroAlcance,
                                tercero_solicitante_empresa: fichaSolicitanteEmpresa,
                                tercero_solicitante_rut: fichaSolicitanteRut,
                                trabajo: fichaTrabajo,
                                tecnico: fichaTecnico,
                                prioridad: fichaPrioridad,
                                solucion_definitiva: fichaSolucion,
                                trabajo_pendiente: fichaTrabajoPendiente,
                                condicion_linea: fichaCondicionLinea || selectedOt.condicion_linea
                              }, fichaAdjuntosList)
                            }
                            title="Descargar documento oficial en PDF con N° de OT, información, adjuntos y timbre VB°"
                          >
                            <Icon n="download" size="0.95em" />
                            {pdfExportingId === selectedOt.id ? 'Generando PDF...' : 'Exportar PDF'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="ot-card-btn ot-card-btn-ver"
                          onClick={() =>
                            openOtDocumentoTercero(
                              {
                                ...selectedOt,
                                equipo_id: fichaEquipoId || selectedOt.equipo_id,
                                equipos_adicionales: fichaEquiposAdicionales,
                                es_servicio_tercero: fichaEsServicioTercero,
                                tercero_nombre: fichaTerceroNombre,
                                tercero_rut: fichaTerceroRut,
                                tercero_contacto: fichaTerceroContacto,
                                tercero_tipo_servicio: fichaTerceroTipoServicio,
                                tercero_alcance: fichaTerceroAlcance,
                                tercero_solicitante_empresa: fichaSolicitanteEmpresa,
                                tercero_solicitante_rut: fichaSolicitanteRut,
                                trabajo: fichaTrabajo,
                                tecnico: fichaTecnico,
                                prioridad: fichaPrioridad,
                                solucion_definitiva: fichaSolucion,
                                trabajo_pendiente: fichaTrabajoPendiente,
                                condicion_linea: fichaCondicionLinea || selectedOt.condicion_linea
                              },
                              equiposList,
                              getUserDisplayInfo(session?.user)?.name,
                              fichaAdjuntosList
                            )
                          }
                          title="Abrir vista imprimible del documento"
                        >
                          <Icon n="doc" size="0.95em" />
                          Imprimir
                        </button>
                        {isUserAdmin && (
                          <button
                            type="button"
                            className="ot-card-btn ot-card-btn-eliminar"
                            data-testid="ficha-btn-eliminar"
                            disabled={deletingOtId === selectedOt.id}
                            onClick={() => handleEliminarOt(selectedOt)}
                            title="Eliminar esta Orden de Trabajo permanentemente"
                          >
                            <Icon n="trash" size="0.95em" />
                            {deletingOtId === selectedOt.id ? 'Eliminando OT...' : 'Eliminar OT'}
                          </button>
                        )}
                      </div>
                    </div>

                    {fichaValidationError && (
                      <div
                        className="alert-error"
                        data-testid="ficha-validation-error"
                        role="alert"
                        style={{ marginBottom: '0.85rem' }}
                      >
                        <span><Icon n="warn" /></span>
                        <span>{fichaValidationError}</span>
                      </div>
                    )}

                    {/* Fechas de la OT */}
                    <div className="ot-ficha-dates-strip">
                      <div className="ot-ficha-date-item">
                        <span className="ot-date-lbl">Fecha de reporte</span>
                        <strong className="ot-date-val">
                          {formatFechaHoraCL(selectedOt.fecha_reporte)}
                        </strong>
                      </div>
                      <div className="ot-ficha-date-item">
                        <span className="ot-date-lbl">Fecha de inicio</span>
                        <strong
                          className="ot-date-val"
                          data-testid="ficha-fecha-inicio"
                        >
                          {selectedOt.fecha_inicio
                            ? formatFechaHoraCL(selectedOt.fecha_inicio)
                            : 'Sin iniciar'}
                        </strong>
                      </div>
                      <div className="ot-ficha-date-item">
                        <span className="ot-date-lbl">Fecha de finalización</span>
                        <strong
                          className="ot-date-val"
                          data-testid="ficha-fecha-finalizacion"
                        >
                          {selectedOt.fecha_finalizacion
                            ? formatFechaHoraCL(selectedOt.fecha_finalizacion)
                            : 'En atención'}
                        </strong>
                      </div>
                      <div className="ot-ficha-date-item">
                        <span className="ot-date-lbl">
                          {selectedOt.es_servicio_tercero
                            ? 'Cómputo de tiempo'
                            : selectedOt.tiempo_detencion_minutos > 0
                              ? 'Tiempo línea detenida'
                              : 'Duración calculada'}
                        </span>
                        <strong className="ot-date-val">
                          {selectedOt.es_servicio_tercero
                            ? 'No aplica (Servicio a Tercero)'
                            : selectedOt.tiempo_detencion_minutos > 0
                              ? <><Icon n="stop" size="1em" /> {formatMinutosLegible(selectedOt.tiempo_detencion_minutos)}</>
                              : formatDuracionTrabajo(
                                selectedOt.fecha_hora_inicio_trabajo || selectedOt.fecha_inicio,
                                selectedOt.fecha_hora_fin_trabajo || selectedOt.fecha_finalizacion
                              )}
                        </strong>
                      </div>
                    </div>

                    {/* Formulario de detalle de la OT */}
                    <form onSubmit={(e) => handleSaveFichaChanges(e, false)} noValidate>
                      <div className="form-grid">
                        <div className="form-group">
                          <label className="form-label" htmlFor="ficha-equipo-select">
                            Equipo
                            {isUserAdmin && (
                              <span style={{ fontSize: '0.75rem', color: '#38bdf8', fontWeight: 600, marginLeft: '0.5rem' }}>
                                <Icon n="gear" size="1em" /> Modificar equipo (Admin)
                              </span>
                            )}
                          </label>
                          {isUserAdmin ? (
                            <Select
                              id="ficha-equipo-select"
                              data-testid="ficha-equipo-select"
                              className="form-select"
                              value={fichaEquipoId}
                              onChange={(e) => setFichaEquipoId(e.target.value)}
                            >
                              <option value="">-- Seleccionar Equipo --</option>
                              {fichaEquipoId && !equiposList.some((eq) => eq.id === fichaEquipoId) && (
                                <option value={fichaEquipoId}>
                                  {equipoNombre} ({ubicacionDisplay})
                                </option>
                              )}
                              {Object.entries(groupedEquipos).map(([areaName, eqs]) => (
                                <optgroup key={areaName} label={areaName}>
                                  {eqs.map((eq) => (
                                    <option key={eq.id} value={eq.id}>
                                      {eq.nombre} {eq.codigo ? `[${eq.codigo}]` : ''}
                                    </option>
                                  ))}
                                </optgroup>
                              ))}
                            </Select>
                          ) : (
                            <input
                              type="text"
                              className="form-input"
                              value={`${equipoNombre} (${ubicacionDisplay})`}
                              disabled
                            />
                          )}
                        </div>

                        <div className="form-group">
                          <label className="form-label" htmlFor="ficha-prioridad">
                            Prioridad
                          </label>
                          <Select
                            id="ficha-prioridad"
                            className="form-select"
                            value={fichaPrioridad}
                            onChange={(e) => setFichaPrioridad(e.target.value)}
                          >
                            {PRIORIDADES_OT.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </Select>
                        </div>

                        {/* Equipos adicionales asignados a la OT */}
                        {(isUserAdmin || fichaEquiposAdicionales.length > 0) && (
                          <div className="form-group full-width">
                            <label className="form-label" htmlFor="ficha-add-equipo-select">
                              Equipos adicionales asignados ({fichaEquiposAdicionales.length})
                            </label>
                            {fichaEquiposAdicionales.length > 0 && (
                              <div className="ot-multi-equipos-chips">
                                {fichaEquiposAdicionales.map((eq) => (
                                  <span key={eq.id} className="ot-equipo-chip">
                                    <span>{eq.nombre}{eq.area ? ` · ${eq.area}` : ''}</span>
                                    {isUserAdmin && (
                                      <button
                                        type="button"
                                        className="ot-equipo-chip-remove"
                                        aria-label={`Quitar ${eq.nombre}`}
                                        onClick={() =>
                                          setFichaEquiposAdicionales((prev) => prev.filter((x) => x.id !== eq.id))
                                        }
                                      >
                                        ×
                                      </button>
                                    )}
                                  </span>
                                ))}
                              </div>
                            )}
                            {isUserAdmin && (
                              <div className="ot-multi-equipo-add-row">
                                <Select
                                  id="ficha-add-equipo-select"
                                  className="form-select"
                                  value={fichaAddEquipoId}
                                  onChange={(e) => {
                                    const pickedId = e.target.value
                                    setFichaAddEquipoId('')
                                    if (!pickedId || pickedId === fichaEquipoId) return
                                    const eq = equiposList.find((x) => x.id === pickedId)
                                    if (!eq) return
                                    setFichaEquiposAdicionales((prev) =>
                                      prev.some((x) => x.id === eq.id)
                                        ? prev
                                        : [...prev, { id: eq.id, codigo: eq.codigo || '', nombre: eq.nombre, area: eq.area || '' }]
                                    )
                                  }}
                                >
                                  <option value="">+ Agregar otro equipo a esta OT...</option>
                                  {Object.entries(groupedEquipos).map(([areaName, eqs]) => (
                                    <optgroup key={areaName} label={areaName}>
                                      {eqs
                                        .filter((eq) => eq.id !== fichaEquipoId && !fichaEquiposAdicionales.some((x) => x.id === eq.id))
                                        .map((eq) => (
                                          <option key={eq.id} value={eq.id}>
                                            {eq.nombre} {eq.codigo ? `[${eq.codigo}]` : ''}
                                          </option>
                                        ))}
                                    </optgroup>
                                  ))}
                                </Select>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Sección Necesidad de Servicio a Tercero */}
                        {(isUserAdmin || fichaEsServicioTercero) && (
                          <div className="form-group full-width">
                            <div className={`ot-tercero-panel ${fichaEsServicioTercero ? 'is-active' : ''}`}>
                              <div className="ot-tercero-panel-head">
                                <label className="ot-tercero-toggle-label">
                                  {isUserAdmin && (
                                    <input
                                      type="checkbox"
                                      checked={fichaEsServicioTercero}
                                      onChange={(e) => setFichaEsServicioTercero(e.target.checked)}
                                    />
                                  )}
                                  <span>
                                    <Icon n="doc" size="1em" /> Necesidad de Servicio a Tercero (Proveedor Externo)
                                  </span>
                                </label>
                                {fichaEsServicioTercero && (
                                  <button
                                    type="button"
                                    className="ot-card-btn ot-card-btn-doc"
                                    disabled={pdfExportingId === selectedOt.id}
                                    onClick={() =>
                                      handleExportPdfOt({
                                        ...selectedOt,
                                        equipo_id: fichaEquipoId || selectedOt.equipo_id,
                                        equipos_adicionales: fichaEquiposAdicionales,
                                        es_servicio_tercero: true,
                                        tercero_nombre: fichaTerceroNombre,
                                        tercero_rut: fichaTerceroRut,
                                        tercero_contacto: fichaTerceroContacto,
                                        tercero_tipo_servicio: fichaTerceroTipoServicio,
                                        tercero_alcance: fichaTerceroAlcance,
                                        tercero_solicitante_empresa: fichaSolicitanteEmpresa,
                                        tercero_solicitante_rut: fichaSolicitanteRut,
                                        trabajo: fichaTrabajo,
                                        tecnico: fichaTecnico,
                                        prioridad: fichaPrioridad,
                                        solucion_definitiva: fichaSolucion,
                                        trabajo_pendiente: fichaTrabajoPendiente,
                                        condicion_linea: fichaCondicionLinea || selectedOt.condicion_linea
                                      }, fichaAdjuntosList)
                                    }
                                  >
                                    <Icon n="download" size="0.95em" />
                                    {pdfExportingId === selectedOt.id ? 'Generando PDF...' : 'Exportar PDF'}
                                  </button>
                                )}
                              </div>

                              {fichaEsServicioTercero && (
                                <div className="form-grid" style={{ marginTop: '0.75rem' }}>
                                  {isUserAdmin && proveedoresList.length > 0 && (
                                    <div className="form-group full-width">
                                      <label className="form-label" htmlFor="ficha-proveedor-select">
                                        Proveedor registrado (opcional)
                                      </label>
                                      <Select
                                        id="ficha-proveedor-select"
                                        className="form-select"
                                        value={fichaProveedorId}
                                        onChange={(e) => {
                                          const pid = e.target.value
                                          setFichaProveedorId(pid)
                                          const prov = proveedoresList.find((p) => p.id === pid)
                                          if (prov) {
                                            setFichaTerceroNombre(prov.razon_social || '')
                                            setFichaTerceroRut(prov.rut_identificador || '')
                                            const cont = [prov.contacto, prov.telefono, prov.email].filter(Boolean).join(' · ')
                                            if (cont) setFichaTerceroContacto(cont)
                                          }
                                        }}
                                      >
                                        <option value="">-- Seleccionar proveedor o escribir manualmente --</option>
                                        {proveedoresList.map((p) => (
                                          <option key={p.id} value={p.id}>
                                            {p.razon_social} {p.rut_identificador ? `(${p.rut_identificador})` : ''}
                                          </option>
                                        ))}
                                      </Select>
                                    </div>
                                  )}

                                  <div className="form-group full-width">
                                    <label className="form-label" htmlFor="ficha-solicitante-preset">
                                      Empresa / Área Solicitante
                                    </label>
                                    <Select
                                      id="ficha-solicitante-preset"
                                      className="form-select"
                                      disabled={!isUserAdmin}
                                      value={
                                        fichaSolicitanteRut === EMPRESA_PLASTICOS_AGUACOL.rut
                                          ? 'plasticos'
                                          : 'otra'
                                      }
                                      onChange={(e) => {
                                        if (e.target.value === 'plasticos') {
                                          setFichaSolicitanteEmpresa(EMPRESA_PLASTICOS_AGUACOL.razon_social)
                                          setFichaSolicitanteRut(EMPRESA_PLASTICOS_AGUACOL.rut)
                                        } else {
                                          setFichaSolicitanteEmpresa('')
                                          setFichaSolicitanteRut('')
                                        }
                                      }}
                                    >
                                      <option value="plasticos">{EMPRESA_PLASTICOS_AGUACOL.label}</option>
                                      <option value="otra">Otra razón social / Personalizada</option>
                                    </Select>
                                  </div>

                                  <div className="form-group">
                                    <label className="form-label" htmlFor="ficha-solicitante-empresa">
                                      Razón Social Solicitante
                                    </label>
                                    <input
                                      id="ficha-solicitante-empresa"
                                      type="text"
                                      className="form-input"
                                      disabled={!isUserAdmin}
                                      placeholder={EMPRESA_PLASTICOS_AGUACOL.razon_social}
                                      value={fichaSolicitanteEmpresa}
                                      onChange={(e) => setFichaSolicitanteEmpresa(e.target.value)}
                                    />
                                  </div>

                                  <div className="form-group">
                                    <label className="form-label" htmlFor="ficha-solicitante-rut">
                                      RUT Solicitante
                                    </label>
                                    <input
                                      id="ficha-solicitante-rut"
                                      type="text"
                                      className="form-input"
                                      disabled={!isUserAdmin}
                                      placeholder={EMPRESA_PLASTICOS_AGUACOL.rut}
                                      value={fichaSolicitanteRut}
                                      onChange={(e) => setFichaSolicitanteRut(e.target.value)}
                                    />
                                  </div>

                                  <div className="form-group">
                                    <label className="form-label" htmlFor="ficha-tercero-nombre">
                                      Nombre / Razón Social Proveedor <span className="required-mark">*</span>
                                    </label>
                                    <input
                                      id="ficha-tercero-nombre"
                                      type="text"
                                      className="form-input"
                                      disabled={!isUserAdmin}
                                      placeholder="Ej. Maestranza Industrial SpA"
                                      value={fichaTerceroNombre}
                                      onChange={(e) => setFichaTerceroNombre(e.target.value)}
                                    />
                                  </div>

                                  <div className="form-group">
                                    <label className="form-label" htmlFor="ficha-tercero-rut">
                                      RUT Proveedor
                                    </label>
                                    <input
                                      id="ficha-tercero-rut"
                                      type="text"
                                      className="form-input"
                                      disabled={!isUserAdmin}
                                      placeholder="Ej. 76.123.456-7"
                                      value={fichaTerceroRut}
                                      onChange={(e) => setFichaTerceroRut(e.target.value)}
                                    />
                                  </div>

                                  <div className="form-group">
                                    <label className="form-label" htmlFor="ficha-tercero-tipo">
                                      Tipo de servicio
                                    </label>
                                    <Select
                                      id="ficha-tercero-tipo"
                                      className="form-select"
                                      disabled={!isUserAdmin}
                                      value={fichaTerceroTipoServicio}
                                      onChange={(e) => setFichaTerceroTipoServicio(e.target.value)}
                                    >
                                      {TIPOS_SERVICIO_TERCERO.map((ts) => (
                                        <option key={ts} value={ts}>
                                          {ts}
                                        </option>
                                      ))}
                                    </Select>
                                  </div>

                                  <div className="form-group">
                                    <label className="form-label" htmlFor="ficha-tercero-contacto">
                                      Contacto proveedor (Opcional)
                                    </label>
                                    <input
                                      id="ficha-tercero-contacto"
                                      type="text"
                                      className="form-input"
                                      disabled={!isUserAdmin}
                                      placeholder="Ej. +56 9 ... / correo"
                                      value={fichaTerceroContacto}
                                      onChange={(e) => setFichaTerceroContacto(e.target.value)}
                                    />
                                  </div>

                                  <div className="form-group full-width">
                                    <label className="form-label" htmlFor="ficha-tercero-alcance">
                                      Alcance / Condiciones para documento de respaldo
                                    </label>
                                    <textarea
                                      id="ficha-tercero-alcance"
                                      className="form-textarea"
                                      rows={2}
                                      disabled={!isUserAdmin}
                                      placeholder="Condiciones de ingreso a planta, entregables, pruebas requeridas o garantías..."
                                      value={fichaTerceroAlcance}
                                      onChange={(e) => setFichaTerceroAlcance(e.target.value)}
                                    />
                                  </div>

                                  {/* ARCHIVOS ADJUNTOS / ANEXOS INTEGRADOS AL EXPORTAR PDF */}
                                  <div className="form-group full-width">
                                    <div className="ot-adjuntos-panel">
                                      <div className="ot-adjuntos-header">
                                        <div>
                                          <div className="ot-adjuntos-title">
                                            <Icon n="doc" size="1em" /> Archivos adjuntos para el PDF ({fichaAdjuntosList.length})
                                          </div>
                                          <div className="ot-adjuntos-sub">
                                            Las imágenes y documentos PDF adjuntos se anexan automáticamente al exportar el PDF de la OT.
                                          </div>
                                        </div>
                                        {isUserAdmin && (
                                          <label className="ot-adjuntos-upload-btn">
                                            <Icon n="plus" size="0.95em" />
                                            <span>{fichaAdjuntoUploading ? 'Subiendo...' : 'Adjuntar archivo(s)'}</span>
                                            <input
                                              type="file"
                                              multiple
                                              disabled={fichaAdjuntoUploading}
                                              accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"
                                              onChange={handleFichaUploadAdjuntos}
                                              style={{ display: 'none' }}
                                            />
                                          </label>
                                        )}
                                      </div>

                                      {loadingAdjuntos ? (
                                        <p className="ot-adjuntos-empty">Cargando archivos adjuntos...</p>
                                      ) : fichaAdjuntosList.length === 0 ? (
                                        <p className="ot-adjuntos-empty">
                                          Sin archivos adjuntos aún. Puede adjuntar cotizaciones PDF, planos o fotografías.
                                        </p>
                                      ) : (
                                        <ul className="ot-adjuntos-list">
                                          {fichaAdjuntosList.map((adj) => {
                                            const esPdf = isAdjuntoPdf(adj)
                                            const esImg = isAdjuntoImagen(adj)
                                            return (
                                              <li key={adj.id} className="ot-adjunto-item">
                                                <span className={`ot-adjunto-kind ${esPdf ? 'kind-pdf' : esImg ? 'kind-img' : 'kind-doc'}`}>
                                                  {esPdf ? 'PDF' : esImg ? 'IMG' : 'DOC'}
                                                </span>
                                                <div className="ot-adjunto-meta">
                                                  <strong className="ot-adjunto-name" title={adj.nombre_archivo}>
                                                    {adj.nombre_archivo}
                                                  </strong>
                                                  <span className="ot-adjunto-info">
                                                    {formatBytesLegible(adj.tamano_bytes)}
                                                    {esPdf ? ' · Se anexa al PDF' : esImg ? ' · Anexo fotográfico en PDF' : ' · Referencia en PDF'}
                                                  </span>
                                                </div>
                                                <div className="ot-adjunto-actions">
                                                  <button
                                                    type="button"
                                                    className="ot-adjunto-btn"
                                                    onClick={() => handleDownloadAdjunto(adj)}
                                                    title="Descargar archivo original"
                                                  >
                                                    <Icon n="download" size="0.95em" />
                                                  </button>
                                                  {isUserAdmin && (
                                                    <button
                                                      type="button"
                                                      className="ot-adjunto-btn ot-adjunto-btn-del"
                                                      disabled={deletingAdjuntoId === adj.id}
                                                      onClick={() => handleFichaDeleteAdjunto(adj)}
                                                      title="Eliminar archivo adjunto"
                                                    >
                                                      <Icon n="trash" size="0.9em" />
                                                    </button>
                                                  )}
                                                </div>
                                              </li>
                                            )
                                          })}
                                        </ul>
                                      )}
                                    </div>
                                  </div>

                                  {/* TIMBRE 1: VALIDACIÓN DE ENVÍO A REPARACIÓN (EXCLUSIVO ÁLVARO CARRASCO) */}
                                  <div className="form-group full-width">
                                    <div className={`ot-vb-panel ot-envio-panel ${selectedOt.tercero_envio_aprobado ? 'is-approved' : ''}`}>
                                      <div className="ot-vb-panel-header">
                                        <span className="ot-vb-panel-title">
                                          <Icon n="shield" size="1em" /> Timbre 1 · Validación de Envío a Reparación
                                        </span>
                                        {selectedOt.tercero_envio_aprobado ? (
                                          <span className="ot-ficha-envio-badge">
                                            <Icon n="check" size="0.9em" /> Autorizado
                                          </span>
                                        ) : (
                                          <span className="ot-vb-pending-pill">Pendiente autorización envío</span>
                                        )}
                                      </div>

                                      {selectedOt.tercero_envio_aprobado ? (
                                        <div className="ot-vb-approved-layout">
                                          <div className="ot-vb-stamp-visual ot-envio-stamp-visual">
                                            <div className="ot-vb-stamp-main">ENVÍO AUTORIZADO</div>
                                            <div className="ot-vb-stamp-sub">VALIDACIÓN ENVÍO A REPARACIÓN</div>
                                            <div className="ot-vb-stamp-org">AGUACOL · MANTENIMIENTO</div>
                                          </div>
                                          <div className="ot-vb-details">
                                            <div>
                                              <strong>Validado por:</strong> {selectedOt.tercero_envio_usuario_nombre || 'Álvaro Carrasco'}
                                              {selectedOt.tercero_envio_usuario_email ? ` (${selectedOt.tercero_envio_usuario_email})` : ''}
                                            </div>
                                            <div>
                                              <strong>Fecha timbre:</strong> {formatFechaHoraCL(selectedOt.tercero_envio_fecha)}
                                            </div>
                                            {selectedOt.tercero_envio_codigo && (
                                              <div>
                                                <strong>Código verificación:</strong> <code>{selectedOt.tercero_envio_codigo}</code>
                                              </div>
                                            )}
                                            {selectedOt.tercero_envio_observacion && (
                                              <div style={{ marginTop: '0.2rem', fontStyle: 'italic' }}>
                                                <strong>Obs. envío:</strong> {selectedOt.tercero_envio_observacion}
                                              </div>
                                            )}
                                            {canStampVb && (
                                              <div style={{ marginTop: '0.55rem' }}>
                                                <button
                                                  type="button"
                                                  className="ot-card-btn ot-card-btn-eliminar"
                                                  disabled={envioSubmitting}
                                                  onClick={() => handleToggleEnvioTercero(false)}
                                                >
                                                  {envioSubmitting ? 'Procesando...' : 'Revocar Timbre Envío'}
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      ) : canStampVb ? (
                                        <div className="ot-vb-action-box">
                                          <input
                                            type="text"
                                            className="form-input"
                                            placeholder="Observación opcional para el envío a reparación (ej. Se adjunta plano RevA)"
                                            value={fichaEnvioObs}
                                            onChange={(e) => setFichaEnvioObs(e.target.value)}
                                          />
                                          <button
                                            type="button"
                                            className="ot-envio-approve-btn"
                                            disabled={envioSubmitting}
                                            onClick={() => handleToggleEnvioTercero(true)}
                                          >
                                            <Icon n="check" size="1.05em" />
                                            {envioSubmitting ? 'Estampando validación...' : 'Estampar Timbre de Envío a Reparación'}
                                          </button>
                                        </div>
                                      ) : (
                                        <p className="ot-vb-restricted-note">
                                          La validación para envío a reparación solo puede emitirse desde la cuenta titular de Jefatura de Mantenimiento (Álvaro Carrasco).
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {/* TIMBRE 2: V°B° DE RECEPCIÓN / REPARACIÓN CONFORME (EXCLUSIVO ÁLVARO CARRASCO) */}
                                  <div className="form-group full-width">
                                    <div className={`ot-vb-panel ${selectedOt.tercero_vb_aprobado ? 'is-approved' : ''}`}>
                                      <div className="ot-vb-panel-header">
                                        <span className="ot-vb-panel-title">
                                          <Icon n="shield" size="1em" /> Timbre 2 · V°B° Recepción / Reparación Conforme
                                        </span>
                                        {selectedOt.tercero_vb_aprobado ? (
                                          <span className="ot-ficha-vb-badge">
                                            <Icon n="check" size="0.9em" /> Emitido
                                          </span>
                                        ) : (
                                          <span className="ot-vb-pending-pill">Pendiente V°B°</span>
                                        )}
                                      </div>

                                      {selectedOt.tercero_vb_aprobado ? (
                                        <div className="ot-vb-approved-layout">
                                          <div className="ot-vb-stamp-visual">
                                            <div className="ot-vb-stamp-main">V°B° APROBADO</div>
                                            <div className="ot-vb-stamp-sub">REPARACIÓN CONFORME</div>
                                            <div className="ot-vb-stamp-org">AGUACOL · MANTENIMIENTO</div>
                                          </div>
                                          <div className="ot-vb-details">
                                            <div>
                                              <strong>Aprobado por:</strong> {selectedOt.tercero_vb_usuario_nombre || 'Álvaro Carrasco'}
                                              {selectedOt.tercero_vb_usuario_email ? ` (${selectedOt.tercero_vb_usuario_email})` : ''}
                                            </div>
                                            <div>
                                              <strong>Fecha timbre:</strong> {formatFechaHoraCL(selectedOt.tercero_vb_fecha)}
                                            </div>
                                            {selectedOt.tercero_vb_codigo && (
                                              <div>
                                                <strong>Código verificación:</strong> <code>{selectedOt.tercero_vb_codigo}</code>
                                              </div>
                                            )}
                                            {selectedOt.tercero_vb_observacion && (
                                              <div style={{ marginTop: '0.2rem', fontStyle: 'italic' }}>
                                                <strong>Obs. VB°:</strong> {selectedOt.tercero_vb_observacion}
                                              </div>
                                            )}
                                            {canStampVb && (
                                              <div style={{ marginTop: '0.55rem' }}>
                                                <button
                                                  type="button"
                                                  className="ot-card-btn ot-card-btn-eliminar"
                                                  disabled={vbSubmitting}
                                                  onClick={() => handleToggleVbTercero(false)}
                                                >
                                                  {vbSubmitting ? 'Procesando...' : 'Revocar Timbre VB°'}
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      ) : canStampVb ? (
                                        <div className="ot-vb-action-box">
                                          <input
                                            type="text"
                                            className="form-input"
                                            placeholder="Observación opcional del V°B° (ej. Reparación verificada y operativa)"
                                            value={fichaVbObs}
                                            onChange={(e) => setFichaVbObs(e.target.value)}
                                          />
                                          <button
                                            type="button"
                                            className="ot-vb-approve-btn"
                                            disabled={vbSubmitting}
                                            onClick={() => handleToggleVbTercero(true)}
                                          >
                                            <Icon n="check" size="1.05em" />
                                            {vbSubmitting ? 'Estampando VB°...' : 'Estampar Timbre VB° de Reparación'}
                                          </button>
                                        </div>
                                      ) : (
                                        <p className="ot-vb-restricted-note">
                                          El timbre V°B° de conformidad de reparación solo puede emitirse desde la cuenta titular de Jefatura de Mantenimiento (Álvaro Carrasco).
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="form-group full-width">
                          <label className="form-label" htmlFor="ficha-tecnico-input">
                            Técnico(s) asignado(s)
                          </label>
                          <input
                            id="ficha-tecnico-input"
                            data-testid="ficha-tecnico-input"
                            type="text"
                            className="form-input"
                            value={fichaTecnico}
                            onChange={(e) => setFichaTecnico(e.target.value)}
                            placeholder="Ej. Maximiliano Badilla / Leonel Carreño"
                          />
                          <div className="ot-tecnicos-chips-row" style={{ marginTop: '0.4rem' }}>
                            {TECNICOS_BASE.map((t) => {
                              const active = parseTecnicos(fichaTecnico).some(
                                (x) => x.toLowerCase() === t.nombre.toLowerCase()
                              )
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  className={`ot-tec-chip ${active ? 'selected' : ''}`}
                                  onClick={() =>
                                    setFichaTecnico(toggleTecnicoInString(fichaTecnico, t.nombre))
                                  }
                                >
                                  {active ? <Icon n="check" /> : '+ '}
                                  {t.nombre}
                                </button>
                              )
                            })}
                          </div>
                        </div>

                        <div className="form-group full-width">
                          <label className="form-label" htmlFor="ficha-trabajo-input">
                            Trabajo solicitado / Problema reportado
                          </label>
                          <textarea
                            id="ficha-trabajo-input"
                            className="form-textarea"
                            rows={2}
                            value={fichaTrabajo}
                            onChange={(e) => setFichaTrabajo(e.target.value)}
                          />
                        </div>

                        {/* Condición de la línea durante el trabajo */}
                        <div className="form-group full-width">
                          <label className="form-label">
                            Condición de la línea durante el trabajo <span className="required-mark">*</span>
                          </label>
                          <div className="ot-condicion-options-row">
                            <label
                              className={`ot-condicion-opt-card ${fichaCondicionLinea === 'Línea detenida' ? 'selected-detenida' : ''
                                }`}
                            >
                              <input
                                type="radio"
                                name="ficha_condicion_linea"
                                value="Línea detenida"
                                checked={fichaCondicionLinea === 'Línea detenida'}
                                onChange={(e) => setFichaCondicionLinea(e.target.value)}
                              />
                              <div>
                                <div className="ot-condicion-opt-title"><Icon n="stop" size="1em" /> Línea detenida</div>
                                <div className="ot-condicion-opt-subtitle">
                                  La línea estuvo paralizada (suma a indisponibilidad productiva)
                                </div>
                              </div>
                            </label>

                            <label
                              className={`ot-condicion-opt-card ${fichaCondicionLinea === 'Línea produciendo' ? 'selected-produciendo' : ''
                                }`}
                            >
                              <input
                                type="radio"
                                name="ficha_condicion_linea"
                                value="Línea produciendo"
                                checked={fichaCondicionLinea === 'Línea produciendo'}
                                onChange={(e) => setFichaCondicionLinea(e.target.value)}
                              />
                              <div>
                                <div className="ot-condicion-opt-title"><Icon n="zap" size="1em" /> Línea produciendo</div>
                                <div className="ot-condicion-opt-subtitle">
                                  Trabajo en marcha (no genera indisponibilidad productiva)
                                </div>
                              </div>
                            </label>
                          </div>

                          {!fichaEsServicioTercero && fichaCondicionLinea === 'Línea detenida' && (
                            <div className="ot-tiempo-detencion-box">
                              <div className="ot-tiempo-detencion-header">
                                <span className="ot-tiempo-detencion-icon"><Icon n="timer" size="1em" /></span>
                                <div>
                                  <label className="form-label" style={{ marginBottom: 0 }}>
                                    Tiempo que estuvo detenida la línea <span className="required-mark">*</span>
                                  </label>
                                  <span className="ot-tiempo-detencion-sub">
                                    Indique las horas y minutos reales que la línea estuvo parada
                                  </span>
                                </div>
                              </div>
                              <div className="ot-tiempo-inputs-row">
                                <div className="ot-tiempo-input-group">
                                  <input
                                    type="number"
                                    min="0"
                                    max="999"
                                    className="form-input ot-tiempo-input"
                                    placeholder="0"
                                    value={fichaTiempoHoras}
                                    onChange={(e) => setFichaTiempoHoras(e.target.value)}
                                  />
                                  <span className="ot-tiempo-unit">hrs</span>
                                </div>
                                <div className="ot-tiempo-input-group">
                                  <input
                                    type="number"
                                    min="0"
                                    max="59"
                                    className="form-input ot-tiempo-input"
                                    placeholder="0"
                                    value={fichaTiempoMinutos}
                                    onChange={(e) => setFichaTiempoMinutos(e.target.value)}
                                  />
                                  <span className="ot-tiempo-unit">min</span>
                                </div>
                                {(Number(fichaTiempoHoras) > 0 || Number(fichaTiempoMinutos) > 0) && (
                                  <span className="ot-tiempo-total-badge">
                                    Total: {formatMinutosLegible((Number(fichaTiempoHoras) || 0) * 60 + (Number(fichaTiempoMinutos) || 0))} perdidos
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* SECCIÓN DE REPUESTOS (#10) */}
                        <div className="form-group full-width">
                          <div className="ot-repuestos-section">
                            <div className="ot-repuestos-title-row">
                              <h4 className="ot-repuestos-title">
                                <span><Icon n="gear" size="1em" /></span> Control de repuestos de inventario
                              </h4>
                            </div>

                            <div className="ot-repuestos-question-box">
                              <span className="ot-repuestos-q-label">¿Se utilizaron repuestos en este trabajo?</span>
                              <div className="ot-repuestos-q-options">
                                <label className="ot-repuestos-q-opt">
                                  <input
                                    type="radio"
                                    name="ficha_utilizo_repuestos"
                                    value="no"
                                    checked={fichaUtilizoRepuestos === 'no'}
                                    onChange={(e) => setFichaUtilizoRepuestos(e.target.value)}
                                  />
                                  <span>No</span>
                                </label>
                                <label className="ot-repuestos-q-opt">
                                  <input
                                    type="radio"
                                    name="ficha_utilizo_repuestos"
                                    value="si"
                                    checked={fichaUtilizoRepuestos === 'si'}
                                    onChange={(e) => setFichaUtilizoRepuestos(e.target.value)}
                                  />
                                  <span>Sí</span>
                                </label>
                              </div>
                            </div>

                            {fichaUtilizoRepuestos === 'si' && (
                              <div>
                                <div className="ot-repuestos-form-add">
                                  <div>
                                    <label className="form-label" style={{ fontSize: '0.78rem' }}>
                                      Buscar repuesto en catálogo
                                    </label>
                                    <input
                                      type="text"
                                      className="form-input"
                                      placeholder="Buscar por código o nombre..."
                                      value={repuestoSearchQuery}
                                      onChange={(e) => {
                                        setRepuestoSearchQuery(e.target.value)
                                        setSelectedRepuestoId('')
                                        setConsumoError('')
                                      }}
                                    />
                                    {repuestoSearchQuery.trim() && !selectedRepuestoId && (
                                      <div
                                        style={{
                                          maxHeight: '150px',
                                          overflowY: 'auto',
                                          background: 'rgba(15, 23, 42, 0.95)',
                                          border: '1px solid var(--line)',
                                          borderRadius: '6px',
                                          marginTop: '0.25rem',
                                          zIndex: 10
                                        }}
                                      >
                                        {repuestosList
                                          .filter((r) => {
                                            const q = repuestoSearchQuery.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                                            const n = (r.nombre || r.repuesto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                                            const c = (r.codigo || '').toLowerCase()
                                            return n.includes(q) || c.includes(q)
                                          })
                                          .slice(0, 10)
                                          .map((item) => (
                                            <div
                                              key={item.id}
                                              onClick={() => {
                                                setSelectedRepuestoId(item.id)
                                                setRepuestoSearchQuery(`[${item.codigo}] ${item.nombre || item.repuesto}`)
                                              }}
                                              style={{
                                                padding: '0.4rem 0.6rem',
                                                cursor: 'pointer',
                                                borderBottom: '1px solid rgba(255,255,255,0.05)',
                                                fontSize: '0.82rem'
                                              }}
                                            >
                                              <strong>[{item.codigo}]</strong> {item.nombre || item.repuesto}{' '}
                                              <span style={{ color: '#38bdf8' }}>
                                                (Stock: {item.stock_actual ?? item.stock ?? 0} {item.unidad_medida || 'UND'})
                                              </span>
                                            </div>
                                          ))}
                                      </div>
                                    )}
                                  </div>

                                  <div>
                                    <label className="form-label" style={{ fontSize: '0.78rem' }}>
                                      Cantidad
                                    </label>
                                    <input
                                      type="number"
                                      min="1"
                                      step="1"
                                      className="form-input"
                                      placeholder="Ej. 1"
                                      value={consumoCantidad}
                                      onChange={(e) => setConsumoCantidad(e.target.value)}
                                    />
                                  </div>

                                  <div>
                                    <button
                                      type="button"
                                      className="btn-primary"
                                      style={{ padding: '0.65rem 0.9rem', fontSize: '0.85rem' }}
                                      disabled={consumoSubmitting || !selectedRepuestoId || !consumoCantidad}
                                      onClick={handleConsumirRepuestoFicha}
                                    >
                                      {consumoSubmitting ? 'Registrando...' : '+ Consumir'}
                                    </button>
                                  </div>
                                </div>

                                {consumoError && (
                                  <div className="alert-error" style={{ marginBottom: '0.6rem', fontSize: '0.8rem' }}>
                                    <span><Icon n="warn" size="1em" /></span> <span>{consumoError}</span>
                                  </div>
                                )}

                                <div className="ot-repuestos-table-wrap">
                                  {loadingRepuestos ? (
                                    <p className="ot-repuestos-empty">Cargando repuestos consumidos...</p>
                                  ) : fichaRepuestosList.length === 0 ? (
                                    <p className="ot-repuestos-empty">No se han registrado repuestos aún para esta OT.</p>
                                  ) : (
                                    <table className="ot-repuestos-table">
                                      <thead>
                                        <tr>
                                          <th>Código</th>
                                          <th>Repuesto</th>
                                          <th>Cantidad</th>
                                          <th>Precio Compra</th>
                                          <th>Total</th>
                                          <th>Registrado por</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {fichaRepuestosList.map((cr) => {
                                          const repNom = cr.repuesto?.nombre || 'Repuesto'
                                          const repCod = cr.repuesto?.codigo || '—'
                                          const pUnit = Number(cr.precio_unitario || cr.repuesto?.precio_compra || 0)
                                          const cant = Number(cr.cantidad || 0)
                                          return (
                                            <tr key={cr.id}>
                                              <td><code>{repCod}</code></td>
                                              <td>{repNom}</td>
                                              <td><strong>{cant} {cr.repuesto?.unidad_medida || 'UND'}</strong></td>
                                              <td>${pUnit.toLocaleString('es-CL')}</td>
                                              <td>${(cant * pUnit).toLocaleString('es-CL')}</td>
                                              <td>{cr.registrado_por || 'Técnico'}</td>
                                            </tr>
                                          )
                                        })}
                                      </tbody>
                                    </table>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="form-group full-width">
                          <label className="form-label" htmlFor="ficha-solucion-input">
                            Solución definitiva{' '}
                            {(selectedOt.estado === 'Finalizada' || fichaPendingFinalizarMode) && (
                              <span className="required-mark">*</span>
                            )}
                          </label>
                          <textarea
                            id="ficha-solucion-input"
                            ref={fichaSolucionInputRef}
                            data-testid="ficha-solucion-input"
                            className={`form-textarea ${fichaValidationError ? 'input-error' : ''
                              }`}
                            rows={3}
                            placeholder="Describa la reparación o solución definitiva ejecutada sobre el equipo..."
                            value={fichaSolucion}
                            onChange={(e) => {
                              setFichaSolucion(e.target.value)
                              if (fichaValidationError && e.target.value.trim()) {
                                setFichaValidationError('')
                              }
                            }}
                          />
                        </div>

                        <div className="form-group full-width">
                          <label className="form-label" htmlFor="ficha-pendiente-input">
                            Trabajo pendiente (Opcional)
                          </label>
                          <textarea
                            id="ficha-pendiente-input"
                            data-testid="ficha-pendiente-input"
                            className="form-textarea"
                            rows={2}
                            placeholder="Opcional: indique si queda algún seguimiento o tarea pendiente..."
                            value={fichaTrabajoPendiente}
                            onChange={(e) => setFichaTrabajoPendiente(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="ot-ficha-save-row">
                        {fichaPendingFinalizarMode ? (
                          <>
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => {
                                setFichaPendingFinalizarMode(false)
                                setFichaValidationError('')
                              }}
                            >
                              Cancelar cierre
                            </button>
                            <button
                              type="button"
                              data-testid="ficha-confirmar-finalizar-btn"
                              className="btn-primary"
                              disabled={fichaSaving}
                              onClick={(e) => handleSaveFichaChanges(e, true)}
                            >
                              {fichaSaving ? 'Finalizando...' : 'Confirmar y Finalizar OT'}
                            </button>
                          </>
                        ) : (
                          <button
                            type="submit"
                            data-testid="ficha-guardar-btn"
                            className="btn-primary"
                            disabled={fichaSaving}
                          >
                            {fichaSaving ? 'Guardando...' : 'Guardar cambios'}
                          </button>
                        )}
                      </div>
                    </form>

                    {/* Historial de cambios de estado */}
                    <div className="ot-ficha-audit-section">
                      <h3 className="ot-ficha-audit-title">
                        Historial de cambios de estado
                      </h3>
                      {loadingHistorial ? (
                        <p className="ot-audit-empty">Cargando historial...</p>
                      ) : fichaHistorial.length === 0 ? (
                        <p className="ot-audit-empty">
                          Sin cambios de estado registrados previamente.
                        </p>
                      ) : (
                        <div className="ot-audit-timeline" data-testid="ficha-historial-list">
                          {fichaHistorial.map((h) => (
                            <div key={h.id} className="ot-audit-item">
                              <div className="ot-audit-item-top">
                                <span className="ot-audit-date">
                                  {formatFechaHoraCL(h.fecha_hora)}
                                </span>
                                <span className="ot-audit-user">
                                  {h.usuario_nombre || 'Usuario'}
                                </span>
                              </div>
                              <div className="ot-audit-transition">
                                <strong>
                                  {h.estado_anterior ? `${h.estado_anterior} → ` : 'Creación → '}
                                  {h.estado_nuevo}
                                </strong>
                                {h.comentario && (
                                  <span className="ot-audit-comment"> • {h.comentario}</span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )
            })()}
          </div>
        </div>
      )}

      {/* ==========================================================================
          MODAL 2: FINALIZAR OT
         ========================================================================== */}
      {finalizarModalOt && (
        <div
          className="modal-overlay"
          onClick={() => !finalizarSubmitting && setFinalizarModalOt(null)}
        >
          <div
            className="modal-container ot-modal-card"
            data-testid="modal-finalizar-ot"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const codigo = formatCodigoOt(finalizarModalOt)
              const { equipoNombre, ubicacionDisplay } = resolveOtEquipoDisplay(
                finalizarModalOt,
                equiposList
              )

              return (
                <>
                  <div className="modal-header">
                    <div>
                      <h2 className="modal-title">Finalizar {codigo}</h2>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      onClick={() => !finalizarSubmitting && setFinalizarModalOt(null)}
                    >
                      <Icon n="x" />
                    </button>
                  </div>

                  <form onSubmit={handleConfirmFinalizarModal} noValidate>
                    <div className="modal-body">
                      <div className="ot-modal-summary-box">
                        <div className="ot-summary-grid-2">
                          <div>
                            <span className="ot-summary-lbl">OT</span>
                            <strong className="ot-summary-val">{codigo}</strong>
                          </div>
                          <div>
                            <span className="ot-summary-lbl">Equipo</span>
                            <strong className="ot-summary-val">
                              {equipoNombre} ({ubicacionDisplay})
                            </strong>
                          </div>
                        </div>
                        <div>
                          <span className="ot-summary-lbl">Trabajo</span>
                          <p className="ot-summary-trabajo-text">{finalizarModalOt.trabajo}</p>
                        </div>
                      </div>

                      {finalizarError && (
                        <div
                          className="alert-error"
                          data-testid="modal-finalizar-error"
                          role="alert"
                          style={{ marginBottom: '0.85rem' }}
                        >
                          <span><Icon n="warn" /></span>
                          <span>{finalizarError}</span>
                        </div>
                      )}

                      {/* Condición de la línea (no aplica a OT de Servicio a Tercero) */}
                      {finalizarModalOt.es_servicio_tercero ? (
                        <div className="form-group">
                          <div style={{ padding: '0.65rem 0.9rem', borderRadius: '10px', background: 'rgba(14,165,233,0.12)', border: '1px solid rgba(56,189,248,0.32)', color: '#bae6fd', fontSize: '0.84rem' }}>
                            <strong>Servicio a Tercero:</strong> Esta OT no suma tiempo de detención ni duración en indicadores KPI.
                          </div>
                        </div>
                      ) : (
                      <div className="form-group">
                        <label className="form-label">
                          Condición de la línea <span className="required-mark">*</span>
                        </label>
                        <div className="ot-condicion-options-row">
                          <label
                            className={`ot-condicion-opt-card ${finalizarCondicionLinea === 'Línea detenida' ? 'selected-detenida' : ''
                              }`}
                          >
                            <input
                              type="radio"
                              name="finalizar_condicion_linea"
                              value="Línea detenida"
                              checked={finalizarCondicionLinea === 'Línea detenida'}
                              onChange={(e) => setFinalizarCondicionLinea(e.target.value)}
                            />
                            <div>
                              <div className="ot-condicion-opt-title"><Icon n="stop" size="1em" /> Línea detenida</div>
                              <div className="ot-condicion-opt-subtitle">Parada productiva</div>
                            </div>
                          </label>

                          <label
                            className={`ot-condicion-opt-card ${finalizarCondicionLinea === 'Línea produciendo' ? 'selected-produciendo' : ''
                              }`}
                          >
                            <input
                              type="radio"
                              name="finalizar_condicion_linea"
                              value="Línea produciendo"
                              checked={finalizarCondicionLinea === 'Línea produciendo'}
                              onChange={(e) => setFinalizarCondicionLinea(e.target.value)}
                            />
                            <div>
                              <div className="ot-condicion-opt-title"><Icon n="zap" size="1em" /> Línea produciendo</div>
                              <div className="ot-condicion-opt-subtitle">Equipo en marcha</div>
                            </div>
                          </label>
                        </div>

                        {finalizarCondicionLinea === 'Línea detenida' && (
                          <div className="ot-tiempo-detencion-box">
                            <div className="ot-tiempo-detencion-header">
                              <span className="ot-tiempo-detencion-icon"><Icon n="timer" size="1em" /></span>
                              <div>
                                <label className="form-label" style={{ marginBottom: 0 }}>
                                  Tiempo que estuvo detenida la línea <span className="required-mark">*</span>
                                </label>
                                <span className="ot-tiempo-detencion-sub">
                                  Indique las horas y minutos reales que la línea estuvo parada
                                </span>
                              </div>
                            </div>
                            <div className="ot-tiempo-inputs-row">
                              <div className="ot-tiempo-input-group">
                                <input
                                  type="number"
                                  min="0"
                                  max="999"
                                  className="form-input ot-tiempo-input"
                                  placeholder="0"
                                  value={finalizarTiempoHoras}
                                  onChange={(e) => setFinalizarTiempoHoras(e.target.value)}
                                />
                                <span className="ot-tiempo-unit">hrs</span>
                              </div>
                              <div className="ot-tiempo-input-group">
                                <input
                                  type="number"
                                  min="0"
                                  max="59"
                                  className="form-input ot-tiempo-input"
                                  placeholder="0"
                                  value={finalizarTiempoMinutos}
                                  onChange={(e) => setFinalizarTiempoMinutos(e.target.value)}
                                />
                                <span className="ot-tiempo-unit">min</span>
                              </div>
                              {(Number(finalizarTiempoHoras) > 0 || Number(finalizarTiempoMinutos) > 0) && (
                                <span className="ot-tiempo-total-badge">
                                  Total: {formatMinutosLegible((Number(finalizarTiempoHoras) || 0) * 60 + (Number(finalizarTiempoMinutos) || 0))} perdidos
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                      )}

                      {/* Repuestos utilizados */}
                      <div className="form-group">
                        <label className="form-label">¿Se utilizaron repuestos?</label>
                        <div style={{ display: 'flex', gap: '1.25rem', marginTop: '0.25rem' }}>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                            <input
                              type="radio"
                              name="finalizar_repuestos"
                              value="no"
                              checked={finalizarUtilizoRepuestos === 'no'}
                              onChange={(e) => setFinalizarUtilizoRepuestos(e.target.value)}
                            />
                            <span>No</span>
                          </label>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                            <input
                              type="radio"
                              name="finalizar_repuestos"
                              value="si"
                              checked={finalizarUtilizoRepuestos === 'si'}
                              onChange={(e) => setFinalizarUtilizoRepuestos(e.target.value)}
                            />
                            <span>Sí</span>
                          </label>
                        </div>
                      </div>

                      <div className="form-group">
                        <label className="form-label" htmlFor="modal-solucion-definitiva">
                          Solución definitiva <span className="required-mark">*</span>
                        </label>
                        <textarea
                          id="modal-solucion-definitiva"
                          data-testid="modal-solucion-input"
                          className={`form-textarea ${finalizarError ? 'input-error' : ''}`}
                          rows={3}
                          placeholder="Describa la solución definitiva aplicada..."
                          value={finalizarSolucion}
                          onChange={(e) => {
                            setFinalizarSolucion(e.target.value)
                            if (finalizarError && e.target.value.trim()) {
                              setFinalizarError('')
                            }
                          }}
                          autoFocus
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label" htmlFor="modal-trabajo-pendiente">
                          Trabajo pendiente <span style={{ color: 'var(--text-muted)' }}>(Opcional)</span>
                        </label>
                        <textarea
                          id="modal-trabajo-pendiente"
                          data-testid="modal-pendiente-input"
                          className="form-textarea"
                          rows={2}
                          placeholder="Si queda alguna tarea pendiente para próximo mantenimiento, regístrela aquí..."
                          value={finalizarTrabajoPendiente}
                          onChange={(e) => setFinalizarTrabajoPendiente(e.target.value)}
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label" htmlFor="modal-tecnico-input">
                          Técnico(s)
                        </label>
                        <input
                          id="modal-tecnico-input"
                          data-testid="modal-tecnico-input"
                          type="text"
                          className="form-input"
                          value={finalizarTecnico}
                          onChange={(e) => setFinalizarTecnico(e.target.value)}
                          placeholder="Nombre del técnico o técnicos separados por /"
                        />
                        <div className="ot-tecnicos-chips-row" style={{ marginTop: '0.4rem' }}>
                          {TECNICOS_BASE.map((t) => {
                            const active = parseTecnicos(finalizarTecnico).some(
                              (x) => x.toLowerCase() === t.nombre.toLowerCase()
                            )
                            return (
                              <button
                                key={t.id}
                                type="button"
                                className={`ot-tec-chip ${active ? 'selected' : ''}`}
                                onClick={() =>
                                  setFinalizarTecnico(
                                    toggleTecnicoInString(finalizarTecnico, t.nombre)
                                  )
                                }
                              >
                                {active ? <Icon n="check" /> : '+ '}
                                {t.nombre}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="modal-footer">
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => setFinalizarModalOt(null)}
                        disabled={finalizarSubmitting}
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        data-testid="btn-confirmar-finalizar-ot"
                        className="btn-primary"
                        disabled={finalizarSubmitting}
                      >
                        {finalizarSubmitting ? 'Finalizando...' : 'Finalizar OT'}
                      </button>
                    </div>
                  </form>
                </>
              )
            })()}
          </div>
        </div>
      )}

      {/* ==========================================================================
          MODAL 3: CONFIRMACIÓN REABRIR OT O VOLVER A PENDIENTE
         ========================================================================== */}
      {confirmTransitionModal && (
        <div
          className="modal-overlay"
          onClick={() => setConfirmTransitionModal(null)}
        >
          <div
            className="modal-container"
            data-testid="modal-confirm-transition"
            style={{ maxWidth: '500px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 className="modal-title" data-testid="confirm-transition-title">
                {confirmTransitionModal.title}
              </h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setConfirmTransitionModal(null)}
              >
                <Icon n="x" />
              </button>
            </div>
            <div className="modal-body">
              <p className="ot-confirm-detail">
                {confirmTransitionModal.description}
              </p>
              <div className="form-group">
                <label className="form-label" htmlFor="confirm-transition-comment">
                  Motivo / Comentario (Opcional)
                </label>
                <input
                  id="confirm-transition-comment"
                  type="text"
                  className="form-input"
                  value={confirmTransitionModal.comentario}
                  onChange={(e) =>
                    setConfirmTransitionModal((prev) => ({
                      ...prev,
                      comentario: e.target.value
                    }))
                  }
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setConfirmTransitionModal(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                data-testid="btn-confirm-transition-ok"
                className="btn-primary"
                onClick={handleConfirmTransitionModalSubmit}
              >
                {confirmTransitionModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==========================================================================
          MODAL 4: CREAR NUEVA ORDEN DE TRABAJO
         ========================================================================== */}
      {isNuevaOtModalOpen && (
        <div
          className="modal-overlay"
          onClick={() => !nuevaOtSubmitting && setIsNuevaOtModalOpen(false)}
        >
          <div
            className="modal-container"
            data-testid="modal-nueva-ot"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 className="modal-title">Nueva Orden de Trabajo</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => !nuevaOtSubmitting && setIsNuevaOtModalOpen(false)}
              >
                <Icon n="x" />
              </button>
            </div>

            <form onSubmit={handleCreateNuevaOtSubmit} noValidate>
              <div className="modal-body">
                {nuevaOtError && (
                  <div className="alert-error" role="alert" style={{ marginBottom: '0.85rem' }}>
                    <span><Icon n="warn" /></span>
                    <span>{nuevaOtError}</span>
                  </div>
                )}

                <div className="form-grid">
                  {/* Selector de Modalidad: Mantenimiento Interno vs Necesidad de Servicio a Tercero */}
                  <div className="form-group full-width">
                    <label className="form-label">Tipo de Orden de Trabajo</label>
                    <div className="ot-condicion-options-row">
                      <label
                        className={`ot-condicion-opt-card ${!nuevaOtForm.es_servicio_tercero ? 'selected-produciendo' : ''
                          }`}
                      >
                        <input
                          type="radio"
                          name="nueva_ot_modalidad"
                          checked={!nuevaOtForm.es_servicio_tercero}
                          onChange={() =>
                            setNuevaOtForm((prev) => ({
                              ...prev,
                              es_servicio_tercero: false
                            }))
                          }
                        />
                        <div>
                          <div className="ot-condicion-opt-title">
                            <Icon n="tools" size="1em" /> Mantención Interna
                          </div>
                          <div className="ot-condicion-opt-subtitle">Ejecución con técnicos de planta</div>
                        </div>
                      </label>

                      <label
                        className={`ot-condicion-opt-card ${nuevaOtForm.es_servicio_tercero ? 'selected-tercero' : ''
                          }`}
                      >
                        <input
                          type="radio"
                          name="nueva_ot_modalidad"
                          checked={nuevaOtForm.es_servicio_tercero}
                          onChange={() =>
                            setNuevaOtForm((prev) => ({
                              ...prev,
                              es_servicio_tercero: true,
                              tecnico: prev.tecnico === 'Maximiliano Badilla' ? '' : prev.tecnico,
                              tercero_solicitante_empresa:
                                prev.tercero_solicitante_empresa || EMPRESA_PLASTICOS_AGUACOL.razon_social,
                              tercero_solicitante_rut:
                                prev.tercero_solicitante_rut || EMPRESA_PLASTICOS_AGUACOL.rut
                            }))
                          }
                        />
                        <div>
                          <div className="ot-condicion-opt-title">
                            <Icon n="doc" size="1em" /> Servicio a Tercero
                          </div>
                          <div className="ot-condicion-opt-subtitle">Genera respaldo formal para contratista</div>
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* Datos de Necesidad de Servicio a Tercero */}
                  {nuevaOtForm.es_servicio_tercero && (
                    <div className="form-group full-width">
                      <div className="ot-tercero-panel is-active">
                        <div className="ot-tercero-panel-head">
                          <span className="ot-tercero-toggle-label">
                            <Icon n="doc" size="1em" /> Datos de la Solicitud de Servicio a Tercero
                          </span>
                        </div>
                        <div className="form-grid" style={{ marginTop: '0.7rem' }}>
                          {proveedoresList.length > 0 && (
                            <div className="form-group full-width">
                              <label className="form-label" htmlFor="nueva-ot-proveedor">
                                Proveedor registrado (opcional)
                              </label>
                              <Select
                                id="nueva-ot-proveedor"
                                className="form-select"
                                value={nuevaOtForm.proveedor_id}
                                onChange={(e) => {
                                  const pid = e.target.value
                                  const prov = proveedoresList.find((p) => p.id === pid)
                                  setNuevaOtForm((prev) => ({
                                    ...prev,
                                    proveedor_id: pid,
                                    tercero_nombre: prov?.razon_social || prev.tercero_nombre,
                                    tercero_rut: prov?.rut_identificador || prev.tercero_rut,
                                    tercero_contacto:
                                      [prov?.contacto, prov?.telefono, prov?.email].filter(Boolean).join(' · ') ||
                                      prev.tercero_contacto
                                  }))
                                }}
                              >
                                <option value="">-- Elegir proveedor o ingresar manualmente --</option>
                                {proveedoresList.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.razon_social} {p.rut_identificador ? `(${p.rut_identificador})` : ''}
                                  </option>
                                ))}
                              </Select>
                            </div>
                          )}

                          <div className="form-group full-width">
                            <label className="form-label" htmlFor="nueva-ot-solicitante-preset">
                              Empresa / Área Solicitante
                            </label>
                            <Select
                              id="nueva-ot-solicitante-preset"
                              className="form-select"
                              value={
                                nuevaOtForm.tercero_solicitante_rut === EMPRESA_PLASTICOS_AGUACOL.rut
                                  ? 'plasticos'
                                  : 'otra'
                              }
                              onChange={(e) => {
                                if (e.target.value === 'plasticos') {
                                  setNuevaOtForm((prev) => ({
                                    ...prev,
                                    tercero_solicitante_empresa: EMPRESA_PLASTICOS_AGUACOL.razon_social,
                                    tercero_solicitante_rut: EMPRESA_PLASTICOS_AGUACOL.rut
                                  }))
                                } else {
                                  setNuevaOtForm((prev) => ({
                                    ...prev,
                                    tercero_solicitante_empresa: '',
                                    tercero_solicitante_rut: ''
                                  }))
                                }
                              }}
                            >
                              <option value="plasticos">{EMPRESA_PLASTICOS_AGUACOL.label}</option>
                              <option value="otra">Otra razón social / Personalizada</option>
                            </Select>
                          </div>

                          <div className="form-group">
                            <label className="form-label" htmlFor="nueva-ot-solicitante-empresa">
                              Razón Social Solicitante
                            </label>
                            <input
                              id="nueva-ot-solicitante-empresa"
                              type="text"
                              className="form-input"
                              placeholder={EMPRESA_PLASTICOS_AGUACOL.razon_social}
                              value={nuevaOtForm.tercero_solicitante_empresa}
                              onChange={(e) =>
                                setNuevaOtForm((prev) => ({ ...prev, tercero_solicitante_empresa: e.target.value }))
                              }
                            />
                          </div>

                          <div className="form-group">
                            <label className="form-label" htmlFor="nueva-ot-solicitante-rut">
                              RUT Solicitante
                            </label>
                            <input
                              id="nueva-ot-solicitante-rut"
                              type="text"
                              className="form-input"
                              placeholder={EMPRESA_PLASTICOS_AGUACOL.rut}
                              value={nuevaOtForm.tercero_solicitante_rut}
                              onChange={(e) =>
                                setNuevaOtForm((prev) => ({ ...prev, tercero_solicitante_rut: e.target.value }))
                              }
                            />
                          </div>

                          <div className="form-group">
                            <label className="form-label" htmlFor="nueva-ot-tercero-nombre">
                              Nombre / Razón Social Proveedor <span className="required-mark">*</span>
                            </label>
                            <input
                              id="nueva-ot-tercero-nombre"
                              type="text"
                              className="form-input"
                              placeholder="Ej. Maestranza / Servicio Técnico Externo"
                              value={nuevaOtForm.tercero_nombre}
                              onChange={(e) =>
                                setNuevaOtForm((prev) => ({ ...prev, tercero_nombre: e.target.value }))
                              }
                            />
                          </div>

                          <div className="form-group">
                            <label className="form-label" htmlFor="nueva-ot-tercero-rut">
                              RUT Proveedor
                            </label>
                            <input
                              id="nueva-ot-tercero-rut"
                              type="text"
                              className="form-input"
                              placeholder="Ej. 76.123.456-7"
                              value={nuevaOtForm.tercero_rut}
                              onChange={(e) =>
                                setNuevaOtForm((prev) => ({ ...prev, tercero_rut: e.target.value }))
                              }
                            />
                          </div>

                          <div className="form-group">
                            <label className="form-label" htmlFor="nueva-ot-tercero-tipo">
                              Tipo de servicio (Opcional)
                            </label>
                            <Select
                              id="nueva-ot-tercero-tipo"
                              className="form-select"
                              value={nuevaOtForm.tercero_tipo_servicio}
                              onChange={(e) =>
                                setNuevaOtForm((prev) => ({ ...prev, tercero_tipo_servicio: e.target.value }))
                              }
                            >
                              {TIPOS_SERVICIO_TERCERO.map((ts) => (
                                <option key={ts} value={ts}>
                                  {ts}
                                </option>
                              ))}
                            </Select>
                          </div>

                          <div className="form-group">
                            <label className="form-label" htmlFor="nueva-ot-tercero-contacto">
                              Contacto proveedor (Opcional)
                            </label>
                            <input
                              id="nueva-ot-tercero-contacto"
                              type="text"
                              className="form-input"
                              placeholder="Ej. +56 9 ... / correo@empresa.cl"
                              value={nuevaOtForm.tercero_contacto}
                              onChange={(e) =>
                                setNuevaOtForm((prev) => ({ ...prev, tercero_contacto: e.target.value }))
                              }
                            />
                          </div>

                          <div className="form-group full-width">
                            <label className="form-label" htmlFor="nueva-ot-tercero-alcance">
                              Alcance / Condiciones de respaldo (Opcional)
                            </label>
                            <textarea
                              id="nueva-ot-tercero-alcance"
                              className="form-textarea"
                              rows={2}
                              placeholder="Detalles técnicos, normas de seguridad en planta, entregables o plazos para el documento del tercero..."
                              value={nuevaOtForm.tercero_alcance}
                              onChange={(e) =>
                                setNuevaOtForm((prev) => ({ ...prev, tercero_alcance: e.target.value }))
                              }
                            />
                          </div>

                          {/* Adjuntar archivos al crear OT de servicio a tercero */}
                          <div className="form-group full-width">
                            <div className="ot-adjuntos-panel">
                              <div className="ot-adjuntos-header">
                                <div>
                                  <div className="ot-adjuntos-title">
                                    <Icon n="doc" size="1em" /> Adjuntar archivos para el PDF ({nuevaOtAdjuntos.length})
                                  </div>
                                  <div className="ot-adjuntos-sub">
                                    Cotizaciones PDF, planos o fotografías (máx. 10 MB c/u). Se agregarán automáticamente al exportar el PDF.
                                  </div>
                                </div>
                                <label className="ot-adjuntos-upload-btn">
                                  <Icon n="plus" size="0.95em" />
                                  <span>{nuevaOtAdjuntosLoading ? 'Procesando...' : 'Seleccionar archivo(s)'}</span>
                                  <input
                                    type="file"
                                    multiple
                                    disabled={nuevaOtAdjuntosLoading}
                                    accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"
                                    onChange={handleNuevaOtAdjuntosChange}
                                    style={{ display: 'none' }}
                                  />
                                </label>
                              </div>

                              {nuevaOtAdjuntos.length > 0 && (
                                <ul className="ot-adjuntos-list">
                                  {nuevaOtAdjuntos.map((adj) => {
                                    const esPdf = isAdjuntoPdf(adj)
                                    const esImg = isAdjuntoImagen(adj)
                                    return (
                                      <li key={adj.localKey} className="ot-adjunto-item">
                                        <span className={`ot-adjunto-kind ${esPdf ? 'kind-pdf' : esImg ? 'kind-img' : 'kind-doc'}`}>
                                          {esPdf ? 'PDF' : esImg ? 'IMG' : 'DOC'}
                                        </span>
                                        <div className="ot-adjunto-meta">
                                          <strong className="ot-adjunto-name" title={adj.nombre_archivo}>
                                            {adj.nombre_archivo}
                                          </strong>
                                          <span className="ot-adjunto-info">
                                            {formatBytesLegible(adj.tamano_bytes)}
                                            {esPdf ? ' · Se anexará al PDF' : esImg ? ' · Anexo fotográfico en PDF' : ' · Referencia en PDF'}
                                          </span>
                                        </div>
                                        <button
                                          type="button"
                                          className="ot-adjunto-btn ot-adjunto-btn-del"
                                          onClick={() =>
                                            setNuevaOtAdjuntos((prev) =>
                                              prev.filter((x) => x.localKey !== adj.localKey)
                                            )
                                          }
                                          title="Quitar archivo"
                                        >
                                          ×
                                        </button>
                                      </li>
                                    )
                                  })}
                                </ul>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="form-group">
                    <label className="form-label" htmlFor="nueva-ot-equipo">
                      Equipo principal
                    </label>
                    <Select
                      id="nueva-ot-equipo"
                      data-testid="nueva-ot-equipo"
                      className="form-select"
                      value={nuevaOtForm.equipo_id}
                      onChange={(e) => {
                        const eqId = e.target.value
                        const eq = equiposList.find((x) => x.id === eqId)
                        setNuevaOtForm((prev) => ({
                          ...prev,
                          equipo_id: eqId,
                          equipos_adicionales: (prev.equipos_adicionales || []).filter((x) => x.id !== eqId),
                          ubicacion: eq?.ubicacion || eq?.area || prev.ubicacion
                        }))
                      }}
                    >
                      <option value="">Seleccione equipo...</option>
                      {Object.entries(groupedEquipos).map(([areaName, eqs]) => (
                        <optgroup key={areaName} label={areaName}>
                          {eqs.map((eq) => (
                            <option key={eq.id} value={eq.id}>
                              {eq.nombre} {eq.codigo ? `[${eq.codigo}]` : ''}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </Select>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="nueva-ot-ubicacion">
                      Ubicación / Sector
                    </label>
                    <input
                      id="nueva-ot-ubicacion"
                      data-testid="nueva-ot-ubicacion"
                      type="text"
                      className="form-input"
                      placeholder="Ej. Extrusión, Soplado, Inyección..."
                      value={nuevaOtForm.ubicacion}
                      onChange={(e) =>
                        setNuevaOtForm((prev) => ({ ...prev, ubicacion: e.target.value }))
                      }
                    />
                  </div>

                  {/* Asignación opcional de múltiples equipos a la misma OT */}
                  <div className="form-group full-width">
                    <label className="form-label" htmlFor="nueva-ot-extra-equipo">
                      Asignar equipos adicionales a esta OT (Opcional)
                    </label>
                    {nuevaOtForm.equipos_adicionales?.length > 0 && (
                      <div className="ot-multi-equipos-chips">
                        {nuevaOtForm.equipos_adicionales.map((eq) => (
                          <span key={eq.id} className="ot-equipo-chip">
                            <span>{eq.nombre}{eq.area ? ` · ${eq.area}` : ''}</span>
                            <button
                              type="button"
                              className="ot-equipo-chip-remove"
                              aria-label={`Quitar ${eq.nombre}`}
                              onClick={() =>
                                setNuevaOtForm((prev) => ({
                                  ...prev,
                                  equipos_adicionales: (prev.equipos_adicionales || []).filter((x) => x.id !== eq.id)
                                }))
                              }
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <Select
                      id="nueva-ot-extra-equipo"
                      className="form-select"
                      value={nuevaOtExtraEquipoId}
                      onChange={(e) => {
                        const pickedId = e.target.value
                        setNuevaOtExtraEquipoId('')
                        if (!pickedId) return
                        const eq = equiposList.find((x) => x.id === pickedId)
                        if (!eq) return
                        setNuevaOtForm((prev) => {
                          if (!prev.equipo_id) {
                            return {
                              ...prev,
                              equipo_id: eq.id,
                              ubicacion: eq.ubicacion || eq.area || prev.ubicacion
                            }
                          }
                          if (prev.equipo_id === eq.id || (prev.equipos_adicionales || []).some((x) => x.id === eq.id)) {
                            return prev
                          }
                          return {
                            ...prev,
                            equipos_adicionales: [
                              ...(prev.equipos_adicionales || []),
                              { id: eq.id, codigo: eq.codigo || '', nombre: eq.nombre, area: eq.area || '' }
                            ]
                          }
                        })
                      }}
                    >
                      <option value="">+ Agregar otro equipo a esta OT...</option>
                      {Object.entries(groupedEquipos).map(([areaName, eqs]) => (
                        <optgroup key={areaName} label={areaName}>
                          {eqs
                            .filter(
                              (eq) =>
                                eq.id !== nuevaOtForm.equipo_id &&
                                !(nuevaOtForm.equipos_adicionales || []).some((x) => x.id === eq.id)
                            )
                            .map((eq) => (
                              <option key={eq.id} value={eq.id}>
                                {eq.nombre} {eq.codigo ? `[${eq.codigo}]` : ''}
                              </option>
                            ))}
                        </optgroup>
                      ))}
                    </Select>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="nueva-ot-origen">
                      Origen del reporte
                    </label>
                    <Select
                      id="nueva-ot-origen"
                      data-testid="nueva-ot-origen"
                      className="form-select"
                      value={nuevaOtForm.origen}
                      onChange={(e) =>
                        setNuevaOtForm((prev) => ({ ...prev, origen: e.target.value }))
                      }
                    >
                      {ORIGENES_OT.map((orig) => (
                        <option key={orig} value={orig}>
                          {orig}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="nueva-ot-prioridad">
                      Prioridad
                    </label>
                    <Select
                      id="nueva-ot-prioridad"
                      className="form-select"
                      value={nuevaOtForm.prioridad}
                      onChange={(e) =>
                        setNuevaOtForm((prev) => ({ ...prev, prioridad: e.target.value }))
                      }
                    >
                      {PRIORIDADES_OT.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </Select>
                  </div>

                  {!nuevaOtForm.es_servicio_tercero && (
                  <div className="form-group full-width">
                    <label className="form-label" htmlFor="nueva-ot-tecnico">
                      Técnico(s) asignado(s)
                    </label>
                    <input
                      id="nueva-ot-tecnico"
                      data-testid="nueva-ot-tecnico"
                      type="text"
                      className="form-input"
                      value={nuevaOtForm.tecnico}
                      onChange={(e) =>
                        setNuevaOtForm((prev) => ({ ...prev, tecnico: e.target.value }))
                      }
                    />
                    <div className="ot-tecnicos-chips-row" style={{ marginTop: '0.4rem' }}>
                      {TECNICOS_BASE.map((t) => {
                        const active = parseTecnicos(nuevaOtForm.tecnico).some(
                          (x) => x.toLowerCase() === t.nombre.toLowerCase()
                        )
                        return (
                          <button
                            key={t.id}
                            type="button"
                            className={`ot-tec-chip ${active ? 'selected' : ''}`}
                            onClick={() =>
                              setNuevaOtForm((prev) => ({
                                ...prev,
                                tecnico: toggleTecnicoInString(prev.tecnico, t.nombre)
                              }))
                            }
                          >
                            {active ? <Icon n="check" /> : '+ '}
                            {t.nombre}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  )}

                  <div className="form-group full-width">
                    <label className="form-label" htmlFor="nueva-ot-trabajo">
                      Trabajo / Problema reportado <span className="required-mark">*</span>
                    </label>
                    <textarea
                      id="nueva-ot-trabajo"
                      data-testid="nueva-ot-trabajo"
                      className="form-textarea"
                      rows={3}
                      placeholder="Describa la falla o trabajo requerido..."
                      value={nuevaOtForm.trabajo}
                      onChange={(e) =>
                        setNuevaOtForm((prev) => ({ ...prev, trabajo: e.target.value }))
                      }
                    />
                  </div>

                  {/* Condición de la línea */}
                  <div className="form-group full-width">
                    <label className="form-label">
                      Condición de la línea
                    </label>
                    <div className="ot-condicion-options-row">
                      <label
                        className={`ot-condicion-opt-card ${nuevaOtForm.condicion_linea === 'Línea produciendo' ? 'selected-produciendo' : ''
                          }`}
                      >
                        <input
                          type="radio"
                          name="nueva_ot_condicion"
                          value="Línea produciendo"
                          checked={nuevaOtForm.condicion_linea === 'Línea produciendo'}
                          onChange={(e) =>
                            setNuevaOtForm((prev) => ({ ...prev, condicion_linea: e.target.value }))
                          }
                        />
                        <div>
                          <div className="ot-condicion-opt-title"><Icon n="zap" size="1em" /> Línea produciendo</div>
                          <div className="ot-condicion-opt-subtitle">Equipo en marcha</div>
                        </div>
                      </label>

                      <label
                        className={`ot-condicion-opt-card ${nuevaOtForm.condicion_linea === 'Línea detenida' ? 'selected-detenida' : ''
                          }`}
                      >
                        <input
                          type="radio"
                          name="nueva_ot_condicion"
                          value="Línea detenida"
                          checked={nuevaOtForm.condicion_linea === 'Línea detenida'}
                          onChange={(e) =>
                            setNuevaOtForm((prev) => ({ ...prev, condicion_linea: e.target.value }))
                          }
                        />
                        <div>
                          <div className="ot-condicion-opt-title"><Icon n="stop" size="1em" /> Línea detenida</div>
                          <div className="ot-condicion-opt-subtitle">Parada productiva</div>
                        </div>
                      </label>
                    </div>

                    {!nuevaOtForm.es_servicio_tercero && nuevaOtForm.condicion_linea === 'Línea detenida' && (
                      <div className="ot-tiempo-detencion-box">
                        <div className="ot-tiempo-detencion-header">
                          <span className="ot-tiempo-detencion-icon"><Icon n="timer" size="1em" /></span>
                          <div>
                            <label className="form-label" style={{ marginBottom: 0 }}>
                              Tiempo que estuvo detenida la línea (Opcional)
                            </label>
                            <span className="ot-tiempo-detencion-sub">
                              Indique las horas y minutos perdidos si ya se conocen
                            </span>
                          </div>
                        </div>
                        <div className="ot-tiempo-inputs-row">
                          <div className="ot-tiempo-input-group">
                            <input
                              type="number"
                              min="0"
                              max="999"
                              className="form-input ot-tiempo-input"
                              placeholder="0"
                              value={nuevaOtForm.tiempo_detencion_horas}
                              onChange={(e) =>
                                setNuevaOtForm((prev) => ({ ...prev, tiempo_detencion_horas: e.target.value }))
                              }
                            />
                            <span className="ot-tiempo-unit">hrs</span>
                          </div>
                          <div className="ot-tiempo-input-group">
                            <input
                              type="number"
                              min="0"
                              max="59"
                              className="form-input ot-tiempo-input"
                              placeholder="0"
                              value={nuevaOtForm.tiempo_detencion_minutos}
                              onChange={(e) =>
                                setNuevaOtForm((prev) => ({ ...prev, tiempo_detencion_minutos: e.target.value }))
                              }
                            />
                            <span className="ot-tiempo-unit">min</span>
                          </div>
                          {(Number(nuevaOtForm.tiempo_detencion_horas) > 0 || Number(nuevaOtForm.tiempo_detencion_minutos) > 0) && (
                            <span className="ot-tiempo-total-badge">
                              Total: {formatMinutosLegible((Number(nuevaOtForm.tiempo_detencion_horas) || 0) * 60 + (Number(nuevaOtForm.tiempo_detencion_minutos) || 0))} perdidos
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsNuevaOtModalOpen(false)}
                  disabled={nuevaOtSubmitting}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  data-testid="btn-crear-ot-submit"
                  className="btn-primary"
                  disabled={nuevaOtSubmitting}
                >
                  {nuevaOtSubmitting
                    ? 'Creando OT...'
                    : nuevaOtForm.es_servicio_tercero
                      ? 'Crear OT Servicio a Tercero'
                      : 'Crear OT'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==========================================================================
          MODAL 4: CÓDIGO QR FÍSICO PARA PLANTA (#13)
         ========================================================================== */}
      {isQrPlantModalOpen && (
        <div className="modal-overlay" onClick={() => setIsQrPlantModalOpen(false)}>
          <div
            className="modal-container"
            style={{ maxWidth: '520px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Código QR Físico — Planta AGUACOL</h2>
                <p className="modal-subtitle">
                  Para imprimir e instalar en tableros, líneas de producción y accesos
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setIsQrPlantModalOpen(false)}
              >
                <Icon n="x" />
              </button>
            </div>

            <div className="modal-body">
              <div className="qr-modal-preview-box">
                <img
                  src="/assets/qr/qr-solicitud-mantenimiento.svg"
                  alt="QR Solicitud Mantenimiento Aguacol"
                  className="qr-modal-img"
                />
                <div style={{ marginBottom: '0.5rem', fontWeight: 700, fontSize: '0.95rem' }}>
                  Escanea para reportar fallas y solicitudes
                </div>
                <div className="qr-modal-url">
                  https://mantenimiento.aguacol.cl/solicitud-mantenimiento
                </div>
              </div>

              <div className="qr-modal-actions-grid">
                <a
                  href="/assets/qr/qr-solicitud-mantenimiento.png"
                  download="qr-aguacol-mantenimiento-1200px.png"
                  className="btn-primary"
                  style={{ textAlign: 'center', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}
                >
                  <span><Icon n="download" size="1em" /></span> PNG Alta Resolución
                </a>
                <a
                  href="/assets/qr/qr-solicitud-mantenimiento.svg"
                  download="qr-aguacol-mantenimiento.svg"
                  className="btn-secondary"
                  style={{ textAlign: 'center', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}
                >
                  <span><Icon n="download" size="1em" /></span> Formato Vector SVG
                </a>
                <a
                  href="/assets/qr/afiche-solicitud-qr-planta.svg"
                  download="afiche-solicitud-mantenimiento-planta.svg"
                  className="btn-secondary"
                  style={{ textAlign: 'center', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', gridColumn: '1 / -1' }}
                >
                  <span><Icon n="doc" size="1em" /></span> Descargar Afiche Completo Imprimible (SVG)
                </a>
                <a
                  href="/solicitud-mantenimiento"
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary"
                  style={{ textAlign: 'center', textDecoration: 'none', gridColumn: '1 / -1' }}
                >
                  <Icon n="external" size="1em" /> Abrir formulario en nueva pestaña
                </a>
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setIsQrPlantModalOpen(false)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
