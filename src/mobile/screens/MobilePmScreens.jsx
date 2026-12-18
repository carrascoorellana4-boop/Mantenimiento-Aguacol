import { useState, useMemo } from 'react'
import Icon from '../../components/Icon'
import { COMPONENTES_HIERARCHY_LEVELS, COMPONENTES_DISCIPLINAS } from '../../config/erpModules'
import { SANDBOX_TECNICOS, SANDBOX_PRIORIDADES } from '../mobileSandboxData'
import { MobileBottomSheet, MobileBadge } from '../MobileUiPrimitives'

const nowStamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ')

const prioVariant = (p) =>
  p === 'Crítica' ? 'danger' : p === 'Alta' ? 'warn' : p === 'Media' ? 'info' : 'neutral'

const estadoOtVariant = (e) =>
  e === 'Finalizada' ? 'ok' : e === 'En curso' ? 'info' : 'warn'

/**
 * 1. Árbol de activos móvil (jerarquía expandible, filtros, ficha de detalle e historial).
 */
export function MobileArbolActivosScreen({ sandbox, onNavigate }) {
  const [search, setSearch] = useState('')
  const [areaFilter, setAreaFilter] = useState('Todas')
  const [selectedAsset, setSelectedAsset] = useState(null)

  const areas = useMemo(() => {
    const s = new Set(['Todas'])
    sandbox.activos.forEach((a) => s.add(a.area))
    return Array.from(s)
  }, [sandbox.activos])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sandbox.activos.filter((a) => {
      if (areaFilter !== 'Todas' && a.area !== areaFilter) return false
      if (!q) return true
      return (
        a.nombre.toLowerCase().includes(q) ||
        a.codigo.toLowerCase().includes(q) ||
        a.area.toLowerCase().includes(q)
      )
    })
  }, [sandbox.activos, search, areaFilter])

  const assetOts = useMemo(() => {
    if (!selectedAsset) return []
    return sandbox.ordenesTrabajo.filter((o) => o.equipo_id === selectedAsset.id)
  }, [sandbox.ordenesTrabajo, selectedAsset])

  const assetBitacora = useMemo(() => {
    if (!selectedAsset) return []
    return sandbox.bitacora.filter((b) =>
      b.equipo.toLowerCase().includes(selectedAsset.nombre.toLowerCase().split(' ').pop() || '')
    )
  }, [sandbox.bitacora, selectedAsset])

  return (
    <>
      <div className="mob-card">
        <label className="mob-text-xs" htmlFor="mob-asset-search">Buscar equipo o código</label>
        <input
          id="mob-asset-search"
          className="mob-input"
          type="search"
          placeholder="Ej. M3, S1, Borche, JJV..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="mob-chips">
          {areas.map((ar) => (
            <button
              key={ar}
              type="button"
              className={`mob-chip ${areaFilter === ar ? 'active' : ''}`}
              onClick={() => setAreaFilter(ar)}
            >
              {ar}
            </button>
          ))}
        </div>
      </div>

      <p className="mob-text-xs">{filtered.length} activo(s) visibles en jerarquía</p>

      {filtered.map((asset) => {
        const hijos = sandbox.activos.filter((h) => h.padreId === asset.id)
        const otsActivas = sandbox.ordenesTrabajo.filter(
          (o) => o.equipo_id === asset.id && o.estado !== 'Finalizada'
        ).length
        return (
          <button
            key={asset.id}
            type="button"
            className="mob-card mob-card-interactive"
            onClick={() => setSelectedAsset(asset)}
          >
            <div className="mob-row-between">
              <span className="mob-text-xs" style={{ fontFamily: 'monospace' }}>{asset.codigo}</span>
              <MobileBadge variant={asset.estado === 'Operativo' ? 'ok' : 'warn'}>{asset.estado}</MobileBadge>
            </div>
            <h3 className="mob-title-md">
              {asset.padreId ? '↳ ' : ''}{asset.nombre}
            </h3>
            <p className="mob-text-sm">{asset.area} · {asset.ubicacion}</p>
            <div className="mob-row-between">
              <span className="mob-text-xs">Criticidad: {asset.criticidad}</span>
              <span className="mob-text-xs">
                {hijos.length > 0 ? `${hijos.length} subactivo(s) · ` : ''}
                {otsActivas} OT activa(s)
              </span>
            </div>
          </button>
        )
      })}

      <MobileBottomSheet
        open={Boolean(selectedAsset)}
        title={selectedAsset?.nombre || ''}
        subtitle={selectedAsset ? `${selectedAsset.codigo} · ${selectedAsset.area}` : ''}
        onClose={() => setSelectedAsset(null)}
      >
        {selectedAsset && (
          <>
            <div className="mob-kpi-grid">
              <div className="mob-kpi-stat">
                <span className="mob-text-xs">Estado</span>
                <strong>{selectedAsset.estado}</strong>
              </div>
              <div className="mob-kpi-stat">
                <span className="mob-text-xs">Criticidad</span>
                <strong>{selectedAsset.criticidad}</strong>
              </div>
            </div>

            <div className="mob-card">
              <h4 className="mob-title-md">OTs vinculadas ({assetOts.length})</h4>
              {assetOts.length === 0 ? (
                <p className="mob-text-xs">Sin órdenes registradas para este activo en el sandbox.</p>
              ) : (
                assetOts.map((o) => (
                  <div key={o.id} className="mob-row-between" style={{ paddingBlock: '0.25rem', borderBottom: '1px solid var(--border-color)' }}>
                    <span className="mob-text-sm"><strong>{o.codigo_ot}</strong> · {o.trabajo.slice(0, 48)}…</span>
                    <MobileBadge variant={estadoOtVariant(o.estado)}>{o.estado}</MobileBadge>
                  </div>
                ))
              )}
            </div>

            <div className="mob-card">
              <h4 className="mob-title-md">Historial en bitácora ({assetBitacora.length})</h4>
              {assetBitacora.length === 0 ? (
                <p className="mob-text-xs">Sin intervenciones recientes en sandbox.</p>
              ) : (
                assetBitacora.map((b) => (
                  <p key={b.id} className="mob-text-sm">
                    <strong>{b.fecha}</strong> ({b.tecnico}): {b.descripcion}
                  </p>
                ))
              )}
            </div>

            <button
              type="button"
              className="mob-btn mob-btn-primary mob-btn-block"
              onClick={() => {
                setSelectedAsset(null)
                onNavigate('pm-solicitudes')
              }}
            >
              <Icon n="plus" size="1em" /> Levantar solicitud para este equipo
            </button>
          </>
        )}
      </MobileBottomSheet>
    </>
  )
}

/**
 * 2. Gestión de componentes móvil (claramente marcada como pendiente de implementación).
 */
export function MobileComponentesScreen({ onNavigate }) {
  const [selectedDisc, setSelectedDisc] = useState(COMPONENTES_DISCIPLINAS[0].name)
  const activeDisc = COMPONENTES_DISCIPLINAS.find((d) => d.name === selectedDisc) || COMPONENTES_DISCIPLINAS[0]

  return (
    <>
      <div className="mob-note">
        <Icon n="info" size="1.15em" style={{ flexShrink: 0 }} />
        <span>
          <strong>Pendiente de implementación:</strong> esta pantalla muestra la estructura jerárquica planificada sin simular datos operativos ni crear tablas en producción.
        </span>
      </div>

      <div className="mob-card">
        <div className="mob-row-between">
          <h3 className="mob-title-md">Jerarquía variable (6 niveles)</h3>
          <MobileBadge variant="warn">Pendiente</MobileBadge>
        </div>
        <ol className="mob-timeline">
          {COMPONENTES_HIERARCHY_LEVELS.map((lvl) => (
            <li key={lvl.level}>
              <strong>Nivel {lvl.level} — {lvl.name}</strong>
              <p className="mob-text-xs">{lvl.example}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="mob-card">
        <h3 className="mob-title-md">Disciplinas contempladas</h3>
        <div className="mob-chips">
          {COMPONENTES_DISCIPLINAS.map((d) => (
            <button
              key={d.name}
              type="button"
              className={`mob-chip ${selectedDisc === d.name ? 'active' : ''}`}
              onClick={() => setSelectedDisc(d.name)}
            >
              {d.name}
            </button>
          ))}
        </div>
        <div className="mob-chips" style={{ marginTop: '0.25rem' }}>
          {activeDisc.items.map((it) => (
            <MobileBadge key={it} variant="neutral">{it}</MobileBadge>
          ))}
        </div>
      </div>

      <button type="button" className="mob-btn mob-btn-ghost mob-btn-block" onClick={() => onNavigate('pm-activos')}>
        <Icon n="tree" size="1em" /> Volver al Árbol de activos
      </button>
    </>
  )
}

/**
 * 3. Solicitudes de mantenimiento móvil (formulario vertical completo + adjunto + ingreso a Kanban).
 */
export function MobileSolicitudesScreen({ sandbox, updateSandbox, askConfirm, showToast, onNavigate }) {
  const [equipoId, setEquipoId] = useState(sandbox.activos[0]?.id || '')
  const [componente, setComponente] = useState('')
  const [prioridad, setPrioridad] = useState('Media')
  const [condicion, setCondicion] = useState('Línea produciendo')
  const [descripcion, setDescripcion] = useState('')
  const [adjunto, setAdjunto] = useState(null)

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!descripcion.trim()) return
    const eq = sandbox.activos.find((a) => a.id === equipoId)
    askConfirm({
      title: 'Registrar solicitud en Kanban (Demo)',
      message: `Se creará una solicitud Pendiente para ${eq?.nombre || 'Equipo'} con prioridad ${prioridad} en los datos de prueba aislados.`,
      confirmLabel: 'Crear solicitud',
      onConfirm: () => {
        updateSandbox((prev) => {
          const num = prev.meta.nextOtNum
          const codigo = `DEMO-OT-${String(num).padStart(6, '0')}`
          const nueva = {
            id: `ot-demo-${num}`,
            codigo_ot: codigo,
            equipo_id: eq?.id || null,
            equipo_nombre: eq?.nombre || 'Equipo general',
            equipo_solicitado: componente.trim() || eq?.nombre || '',
            area: eq?.area || 'Plásticos',
            estado: 'Pendiente',
            prioridad,
            origen: 'Solicitud QR',
            tecnico: '',
            solicitante_nombre: prev.meta.usuarioConectado.nombre,
            condicion_linea: condicion,
            fecha_reporte: new Date().toISOString(),
            trabajo: descripcion.trim(),
            solucion_definitiva: '',
            adjuntos: adjunto ? [adjunto] : [],
            repuestosConsumidos: [],
            historial: [
              {
                fecha: nowStamp(),
                estadoAnterior: null,
                estadoNuevo: 'Pendiente',
                usuario: prev.meta.usuarioConectado.nombre,
                comentario: 'Solicitud creada desde prototipo móvil (/preview/mobile)',
              },
            ],
          }
          return {
            ...prev,
            meta: { ...prev.meta, nextOtNum: num + 1 },
            ordenesTrabajo: [nueva, ...prev.ordenesTrabajo],
            actividad: [
              { id: `act-${Date.now()}`, fecha: nowStamp(), usuario: prev.meta.usuarioConectado.nombre, accion: `Creó solicitud ${codigo} (${eq?.nombre || 'Planta'})` },
              ...prev.actividad,
            ],
          }
        })
        setComponente('')
        setDescripcion('')
        setAdjunto(null)
        showToast('Solicitud registrada en Pendiente (sandbox)')
        onNavigate('pm-ot')
      },
    })
  }

  return (
    <form className="mob-card mob-form" onSubmit={handleSubmit}>
      <div className="mob-row-between">
        <h3 className="mob-title-md">Nueva solicitud de mantenimiento</h3>
        <MobileBadge variant="info">QR / Planta</MobileBadge>
      </div>

      <div className="mob-field">
        <label htmlFor="sol-eq">Equipo afectado</label>
        <select id="sol-eq" className="mob-select" value={equipoId} onChange={(e) => setEquipoId(e.target.value)}>
          {sandbox.activos.map((a) => (
            <option key={a.id} value={a.id}>{a.nombre} ({a.area})</option>
          ))}
        </select>
      </div>

      <div className="mob-field">
        <label htmlFor="sol-comp">Componente o sector (opcional)</label>
        <input
          id="sol-comp"
          className="mob-input"
          placeholder="Ej. Robot izquierdo, Tablero VDF, Cinta..."
          value={componente}
          onChange={(e) => setComponente(e.target.value)}
        />
      </div>

      <div className="mob-field">
        <label htmlFor="sol-prio">Prioridad inicial</label>
        <select id="sol-prio" className="mob-select" value={prioridad} onChange={(e) => setPrioridad(e.target.value)}>
          {SANDBOX_PRIORIDADES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>

      <div className="mob-field">
        <label htmlFor="sol-cond">Condición de línea</label>
        <select id="sol-cond" className="mob-select" value={condicion} onChange={(e) => setCondicion(e.target.value)}>
          <option value="Línea produciendo">Línea produciendo</option>
          <option value="Línea detenida">Línea detenida</option>
        </select>
      </div>

      <div className="mob-field">
        <label htmlFor="sol-desc">Descripción del problema o requerimiento *</label>
        <textarea
          id="sol-desc"
          className="mob-textarea"
          required
          placeholder="Describe la falla observada, síntomas o trabajo solicitado..."
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
        />
      </div>

      <div className="mob-field">
        <label htmlFor="sol-file">Archivo o fotografía adjunta (opcional)</label>
        <input
          id="sol-file"
          type="file"
          accept="image/*,.pdf"
          className="mob-input"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) {
              setAdjunto({
                id: `adj-${Date.now()}`,
                nombre: f.name,
                tipo: f.type || 'archivo',
                tamano: `${Math.max(1, Math.round(f.size / 1024))} KB`,
              })
            }
          }}
        />
        {adjunto && <span className="mob-text-xs">Adjunto listo: {adjunto.nombre} ({adjunto.tamano})</span>}
      </div>

      <button type="submit" className="mob-btn mob-btn-primary mob-btn-block">
        <Icon n="check" size="1em" /> Enviar solicitud al Kanban
      </button>
    </form>
  )
}

/**
 * 4. Órdenes de Trabajo y Kanban móvil (pestañas por estado, ficha editable, adjuntos,
 *    consumo de repuestos, transiciones con confirmación y timeline de historial).
 */
export function MobileOtKanbanScreen({ sandbox, updateSandbox, askConfirm, showToast, onNavigate }) {
  const [estadoTab, setEstadoTab] = useState('Pendiente')
  const [search, setSearch] = useState('')
  const [prioFilter, setPrioFilter] = useState('Todas')
  const [selectedOtId, setSelectedOtId] = useState(null)

  // Campos de edición dentro de ficha OT
  const [solucionInput, setSolucionInput] = useState('')
  const [repuestoSel, setRepuestoSel] = useState(sandbox.repuestos[0]?.id || '')
  const [repCantidad, setRepCantidad] = useState('1')

  const selectedOt = useMemo(
    () => sandbox.ordenesTrabajo.find((o) => o.id === selectedOtId) || null,
    [sandbox.ordenesTrabajo, selectedOtId]
  )

  const counts = useMemo(() => ({
    Pendiente: sandbox.ordenesTrabajo.filter((o) => o.estado === 'Pendiente').length,
    'En curso': sandbox.ordenesTrabajo.filter((o) => o.estado === 'En curso').length,
    Finalizada: sandbox.ordenesTrabajo.filter((o) => o.estado === 'Finalizada').length,
  }), [sandbox.ordenesTrabajo])

  const filteredOts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sandbox.ordenesTrabajo.filter((o) => {
      if (o.estado !== estadoTab) return false
      if (prioFilter !== 'Todas' && o.prioridad !== prioFilter) return false
      if (!q) return true
      return (
        o.codigo_ot.toLowerCase().includes(q) ||
        o.equipo_nombre.toLowerCase().includes(q) ||
        o.trabajo.toLowerCase().includes(q) ||
        (o.tecnico || '').toLowerCase().includes(q)
      )
    })
  }, [sandbox.ordenesTrabajo, estadoTab, prioFilter, search])

  const openOtSheet = (ot) => {
    setSelectedOtId(ot.id)
    setSolucionInput(ot.solucion_definitiva || '')
  }

  const updateOtField = (otId, patch, histComment = '') => {
    updateSandbox((prev) => ({
      ...prev,
      ordenesTrabajo: prev.ordenesTrabajo.map((o) => {
        if (o.id !== otId) return o
        const nextHistorial = histComment
          ? [
              ...o.historial,
              {
                fecha: nowStamp(),
                estadoAnterior: o.estado,
                estadoNuevo: patch.estado || o.estado,
                usuario: prev.meta.usuarioConectado.nombre,
                comentario: histComment,
              },
            ]
          : o.historial
        return { ...o, ...patch, historial: nextHistorial }
      }),
    }))
  }

  const handleStateChange = (ot, targetState) => {
    if (targetState === 'En curso' && ot.estado === 'Pendiente' && !ot.tecnico) {
      showToast('Asigna primero un técnico responsable antes de iniciar')
      return
    }
    if (targetState === 'Finalizada' && !solucionInput.trim()) {
      showToast('Ingresa la solución definitiva para finalizar la OT')
      return
    }
    askConfirm({
      title: `Cambiar ${ot.codigo_ot} a ${targetState}`,
      message: `¿Confirmas mover esta orden desde "${ot.estado}" hacia "${targetState}"?`,
      confirmLabel: `Pasar a ${targetState}`,
      onConfirm: () => {
        updateOtField(
          ot.id,
          {
            estado: targetState,
            solucion_definitiva: targetState === 'Finalizada' ? solucionInput.trim() : ot.solucion_definitiva,
          },
          `Cambio de estado en móvil: ${ot.estado} → ${targetState}`
        )
        setEstadoTab(targetState)
        showToast(`${ot.codigo_ot} movida a ${targetState}`)
      },
    })
  }

  const handleConsumirRepuesto = (e) => {
    e.preventDefault()
    if (!selectedOt) return
    const qty = Number(repCantidad)
    const rep = sandbox.repuestos.find((r) => r.id === repuestoSel)
    if (!rep || !Number.isFinite(qty) || qty <= 0 || qty > rep.stock) {
      showToast('Cantidad inválida o stock insuficiente en sandbox')
      return
    }
    askConfirm({
      title: 'Confirmar retiro asociado a OT',
      message: `Se descontarán ${qty} ${rep.unidad} de ${rep.nombre} en el sandbox y quedará imputado a ${selectedOt.codigo_ot}.`,
      confirmLabel: 'Confirmar retiro',
      onConfirm: () => {
        updateSandbox((prev) => ({
          ...prev,
          repuestos: prev.repuestos.map((r) => (r.id === rep.id ? { ...r, stock: r.stock - qty } : r)),
          movimientos: [
            {
              id: `mov-${Date.now()}`,
              fecha: nowStamp(),
              tipo: 'Salida',
              repuestoCodigo: rep.codigo,
              repuestoNombre: rep.nombre,
              cantidad: qty,
              otCodigo: selectedOt.codigo_ot,
              usuario: prev.meta.usuarioConectado.nombre,
              observaciones: `Retiro desde ficha móvil ${selectedOt.codigo_ot}`,
            },
            ...prev.movimientos,
          ],
          ordenesTrabajo: prev.ordenesTrabajo.map((o) =>
            o.id === selectedOt.id
              ? {
                  ...o,
                  repuestosConsumidos: [
                    ...o.repuestosConsumidos,
                    {
                      id: `cons-${Date.now()}`,
                      repuestoId: rep.id,
                      codigo: rep.codigo,
                      nombre: rep.nombre,
                      cantidad: qty,
                      precioReal: rep.precioCompraReal,
                      fecha: nowStamp(),
                      usuario: prev.meta.usuarioConectado.nombre,
                    },
                  ],
                }
              : o
          ),
        }))
        setRepCantidad('1')
        showToast(`Retiro registrado en ${selectedOt.codigo_ot}`)
      },
    })
  }

  const handleAddAttachment = (e) => {
    const f = e.target.files?.[0]
    if (!f || !selectedOt) return
    updateOtField(
      selectedOt.id,
      {
        adjuntos: [
          ...selectedOt.adjuntos,
          { id: `adj-${Date.now()}`, nombre: f.name, tipo: f.type || 'archivo', tamano: `${Math.max(1, Math.round(f.size / 1024))} KB` },
        ],
      },
      `Adjunto agregado: ${f.name}`
    )
    showToast(`Archivo "${f.name}" adjuntado`)
    e.target.value = ''
  }

  return (
    <>
      <div className="mob-row-between">
        <span className="mob-text-xs">Kanban táctil por estado</span>
        <button type="button" className="mob-btn mob-btn-primary" onClick={() => onNavigate('pm-solicitudes')}>
          <Icon n="plus" size="0.95em" /> Nueva OT
        </button>
      </div>

      {/* Selector de columna Kanban adaptado a 1 mano */}
      <div className="mob-segmented" role="tablist" aria-label="Estados del Kanban">
        {['Pendiente', 'En curso', 'Finalizada'].map((st) => (
          <button
            key={st}
            type="button"
            role="tab"
            aria-selected={estadoTab === st}
            className={`mob-seg-btn ${estadoTab === st ? 'active' : ''}`}
            onClick={() => setEstadoTab(st)}
          >
            {st} ({counts[st]})
          </button>
        ))}
      </div>

      <div className="mob-card">
        <input
          className="mob-input"
          type="search"
          aria-label="Buscar orden de trabajo"
          placeholder="Buscar por código, equipo, técnico o trabajo..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="mob-chips">
          {['Todas', ...SANDBOX_PRIORIDADES].map((p) => (
            <button
              key={p}
              type="button"
              className={`mob-chip ${prioFilter === p ? 'active' : ''}`}
              onClick={() => setPrioFilter(p)}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {filteredOts.length === 0 ? (
        <div className="mob-card">
          <p className="mob-text-sm">No hay órdenes en "{estadoTab}" con este filtro.</p>
        </div>
      ) : (
        filteredOts.map((ot) => (
          <button
            key={ot.id}
            type="button"
            className="mob-card mob-card-interactive"
            onClick={() => openOtSheet(ot)}
          >
            <div className="mob-row-between">
              <strong style={{ fontSize: '0.84rem' }}>{ot.codigo_ot}</strong>
              <MobileBadge variant={prioVariant(ot.prioridad)}>{ot.prioridad}</MobileBadge>
            </div>
            <h3 className="mob-title-md">{ot.equipo_nombre}</h3>
            <p className="mob-text-sm">{ot.trabajo}</p>
            <div className="mob-row-between">
              <span className="mob-text-xs">
                <Icon n="user" size="0.9em" /> {ot.tecnico || 'Sin asignar'}
              </span>
              <span className="mob-text-xs">
                {ot.adjuntos.length > 0 ? `📎 ${ot.adjuntos.length} · ` : ''}
                {ot.area}
              </span>
            </div>
          </button>
        ))
      )}

      {/* Ficha completa de OT en Bottom Sheet */}
      <MobileBottomSheet
        open={Boolean(selectedOt)}
        title={selectedOt?.codigo_ot || ''}
        subtitle={selectedOt ? `${selectedOt.equipo_nombre} · ${selectedOt.area}` : ''}
        onClose={() => setSelectedOtId(null)}
      >
        {selectedOt && (
          <>
            <div className="mob-row-between">
              <MobileBadge variant={estadoOtVariant(selectedOt.estado)}>{selectedOt.estado}</MobileBadge>
              <MobileBadge variant={prioVariant(selectedOt.prioridad)}>Prioridad {selectedOt.prioridad}</MobileBadge>
            </div>

            <p className="mob-text-sm">{selectedOt.trabajo}</p>
            <p className="mob-text-xs">Solicitante: {selectedOt.solicitante_nombre} · Origen: {selectedOt.origen} · {selectedOt.condicion_linea}</p>

            {/* Edición rápida de técnico y prioridad */}
            <div className="mob-card mob-form">
              <div className="mob-field">
                <label htmlFor="ot-tec">Técnico asignado</label>
                <select
                  id="ot-tec"
                  className="mob-select"
                  value={selectedOt.tecnico || ''}
                  onChange={(e) => {
                    updateOtField(selectedOt.id, { tecnico: e.target.value }, `Responsable actualizado: ${e.target.value || 'Sin asignar'}`)
                    showToast('Técnico actualizado')
                  }}
                >
                  <option value="">Sin asignar</option>
                  {SANDBOX_TECNICOS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              <div className="mob-field">
                <label htmlFor="ot-prio">Prioridad</label>
                <select
                  id="ot-prio"
                  className="mob-select"
                  value={selectedOt.prioridad}
                  onChange={(e) => {
                    updateOtField(selectedOt.id, { prioridad: e.target.value }, `Prioridad cambiada a ${e.target.value}`)
                    showToast('Prioridad actualizada')
                  }}
                >
                  {SANDBOX_PRIORIDADES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>

              {selectedOt.estado !== 'Finalizada' && (
                <div className="mob-field">
                  <label htmlFor="ot-sol">Solución definitiva (requerida para cerrar)</label>
                  <textarea
                    id="ot-sol"
                    className="mob-textarea"
                    placeholder="Detalle del trabajo realizado y pruebas finales..."
                    value={solucionInput}
                    onChange={(e) => setSolucionInput(e.target.value)}
                  />
                </div>
              )}

              {selectedOt.solucion_definitiva && selectedOt.estado === 'Finalizada' && (
                <div>
                  <span className="mob-text-xs">Solución registrada</span>
                  <p className="mob-text-sm">{selectedOt.solucion_definitiva}</p>
                </div>
              )}

              {/* Acciones de cambio de estado Kanban */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {selectedOt.estado === 'Pendiente' && (
                  <button
                    type="button"
                    className="mob-btn mob-btn-primary mob-btn-block"
                    onClick={() => handleStateChange(selectedOt, 'En curso')}
                  >
                    <Icon n="play" size="1em" /> Iniciar trabajo (En curso)
                  </button>
                )}
                {selectedOt.estado === 'En curso' && (
                  <>
                    <button
                      type="button"
                      className="mob-btn mob-btn-primary mob-btn-block"
                      onClick={() => handleStateChange(selectedOt, 'Finalizada')}
                    >
                      <Icon n="check" size="1em" /> Finalizar OT
                    </button>
                    <button
                      type="button"
                      className="mob-btn mob-btn-ghost mob-btn-block"
                      onClick={() => handleStateChange(selectedOt, 'Pendiente')}
                    >
                      Devolver a Pendiente
                    </button>
                  </>
                )}
                {selectedOt.estado === 'Finalizada' && (
                  <button
                    type="button"
                    className="mob-btn mob-btn-ghost mob-btn-block"
                    onClick={() => handleStateChange(selectedOt, 'En curso')}
                  >
                    <Icon n="refresh" size="1em" /> Reabrir OT (En curso)
                  </button>
                )}
              </div>
            </div>

            {/* Archivos adjuntos */}
            <div className="mob-card">
              <h4 className="mob-title-md">Archivos adjuntos ({selectedOt.adjuntos.length})</h4>
              {selectedOt.adjuntos.map((a) => (
                <div key={a.id} className="mob-row-between">
                  <span className="mob-text-sm">📎 {a.nombre}</span>
                  <span className="mob-text-xs">{a.tamano}</span>
                </div>
              ))}
              <input type="file" accept="image/*,.pdf" className="mob-input" aria-label="Adjuntar archivo a OT" onChange={handleAddAttachment} />
            </div>

            {/* Repuestos consumidos en OT */}
            <form className="mob-card mob-form" onSubmit={handleConsumirRepuesto}>
              <h4 className="mob-title-md">Repuestos asociados ({selectedOt.repuestosConsumidos.length})</h4>
              {selectedOt.repuestosConsumidos.map((c) => (
                <div key={c.id} className="mob-row-between">
                  <span className="mob-text-sm">{c.codigo} · {c.nombre} (×{c.cantidad})</span>
                  <span className="mob-text-xs">${(c.precioReal * c.cantidad).toLocaleString('es-CL')}</span>
                </div>
              ))}
              <div className="mob-field">
                <label htmlFor="ot-rep">Retirar repuesto de bodega (sandbox)</label>
                <select id="ot-rep" className="mob-select" value={repuestoSel} onChange={(e) => setRepuestoSel(e.target.value)}>
                  {sandbox.repuestos.map((r) => (
                    <option key={r.id} value={r.id}>{r.codigo} · {r.nombre} (Stock: {r.stock})</option>
                  ))}
                </select>
              </div>
              <div className="mob-field">
                <label htmlFor="ot-rep-qty">Cantidad</label>
                <input id="ot-rep-qty" type="number" min="1" className="mob-input" value={repCantidad} onChange={(e) => setRepCantidad(e.target.value)} />
              </div>
              <button type="submit" className="mob-btn mob-btn-ghost mob-btn-block">
                <Icon n="out" size="1em" /> Imputar retiro a esta OT
              </button>
            </form>

            {/* Historial de estados */}
            <div className="mob-card">
              <h4 className="mob-title-md">Historial de estados</h4>
              <ol className="mob-timeline">
                {selectedOt.historial.map((h, i) => (
                  <li key={i}>
                    <strong>{h.estadoNuevo}</strong> · <span className="mob-text-xs">{h.fecha}</span>
                    <p className="mob-text-xs">{h.usuario}: {h.comentario}</p>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}
      </MobileBottomSheet>
    </>
  )
}

/**
 * 5. Mantenimiento preventivo móvil (checklists táctiles + avance + observaciones).
 */
export function MobilePreventivoScreen({ sandbox, updateSandbox, askConfirm, showToast }) {
  const [areaFilter, setAreaFilter] = useState('Todas')
  const [selectedId, setSelectedId] = useState(null)

  const selected = sandbox.preventivos.find((p) => p.id === selectedId) || null
  const filtered = sandbox.preventivos.filter((p) => areaFilter === 'Todas' || p.area === areaFilter)

  const toggleTask = (prevId, taskId) => {
    updateSandbox((prev) => ({
      ...prev,
      preventivos: prev.preventivos.map((p) => {
        if (p.id !== prevId) return p
        const nextTareas = p.tareas.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t))
        const allDone = nextTareas.every((t) => t.done)
        const anyDone = nextTareas.some((t) => t.done)
        return { ...p, tareas: nextTareas, estado: allDone ? 'Completada' : anyDone ? 'En curso' : 'Pendiente' }
      }),
    }))
  }

  const handleCompleteAll = (p) => {
    askConfirm({
      title: 'Cerrar pauta preventiva',
      message: `¿Confirmas marcar todas las actividades de "${p.pauta}" como completadas en el sandbox?`,
      confirmLabel: 'Completar pauta',
      onConfirm: () => {
        updateSandbox((prev) => ({
          ...prev,
          preventivos: prev.preventivos.map((item) =>
            item.id === p.id
              ? {
                  ...item,
                  estado: 'Completada',
                  ultimaEjecucion: new Date().toISOString().slice(0, 10),
                  tareas: item.tareas.map((t) => ({ ...t, done: true })),
                }
              : item
          ),
        }))
        showToast('Pauta preventiva cerrada (sandbox)')
      },
    })
  }

  return (
    <>
      <div className="mob-chips">
        {['Todas', 'Extrusión', 'Soplado', 'Inyección'].map((a) => (
          <button key={a} type="button" className={`mob-chip ${areaFilter === a ? 'active' : ''}`} onClick={() => setAreaFilter(a)}>
            {a}
          </button>
        ))}
      </div>

      {filtered.map((p) => {
        const done = p.tareas.filter((t) => t.done).length
        const pct = Math.round((done / p.tareas.length) * 100)
        return (
          <button key={p.id} type="button" className="mob-card mob-card-interactive" onClick={() => setSelectedId(p.id)}>
            <div className="mob-row-between">
              <span className="mob-text-xs">{p.area} · {p.frecuencia}</span>
              <MobileBadge variant={p.estado === 'Completada' ? 'ok' : p.estado === 'En curso' ? 'info' : 'warn'}>
                {p.estado}
              </MobileBadge>
            </div>
            <h3 className="mob-title-md">{p.pauta}</h3>
            <div className="mob-bar-track">
              <div className="mob-bar-fill" style={{ width: `${pct}%` }} />
            </div>
            <div className="mob-row-between">
              <span className="mob-text-xs">{done} de {p.tareas.length} tareas ({pct}%)</span>
              <span className="mob-text-xs">Última: {p.ultimaEjecucion}</span>
            </div>
          </button>
        )
      })}

      <div className="mob-note">
        <Icon n="calendar" size="1.1em" style={{ flexShrink: 0 }} />
        <span>Calendario avanzado, programación automática de OT y repuestos por pauta permanecen marcados como expansión futura.</span>
      </div>

      <MobileBottomSheet
        open={Boolean(selected)}
        title={selected?.pauta || ''}
        subtitle={selected ? `${selected.equipo} · ${selected.frecuencia}` : ''}
        onClose={() => setSelectedId(null)}
      >
        {selected && (
          <>
            {selected.tareas.map((t) => (
              <label key={t.id} className="mob-check-item">
                <input
                  type="checkbox"
                  checked={t.done}
                  onChange={() => toggleTask(selected.id, t.id)}
                />
                <span>{t.texto}</span>
              </label>
            ))}

            <div className="mob-field">
              <label htmlFor="prev-obs">Observaciones de ejecución</label>
              <textarea
                id="prev-obs"
                className="mob-textarea"
                value={selected.observaciones}
                onChange={(e) =>
                  updateSandbox((prev) => ({
                    ...prev,
                    preventivos: prev.preventivos.map((item) =>
                      item.id === selected.id ? { ...item, observaciones: e.target.value } : item
                    ),
                  }))
                }
              />
            </div>

            <button
              type="button"
              className="mob-btn mob-btn-primary mob-btn-block"
              onClick={() => handleCompleteAll(selected)}
            >
              <Icon n="check" size="1em" /> Marcar pauta como completada
            </button>
          </>
        )}
      </MobileBottomSheet>
    </>
  )
}

/**
 * 6. Bitácora de mantenimiento móvil (historial, nuevo registro y flujo de aprobación de pendientes).
 */
export function MobileBitacoraScreen({ sandbox, updateSandbox, askConfirm, showToast }) {
  const [tab, setTab] = useState('Validada')
  const [search, setSearch] = useState('')
  const [newOpen, setNewOpen] = useState(false)
  const [form, setForm] = useState({ equipo: 'Extrusora M1', tecnico: SANDBOX_TECNICOS[0], tipo: 'Correctiva', descripcion: '' })

  const pendCount = sandbox.bitacora.filter((b) => b.estadoValidacion === 'Pendiente').length
  const list = sandbox.bitacora.filter((b) => {
    if (b.estadoValidacion !== tab) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return b.equipo.toLowerCase().includes(q) || b.tecnico.toLowerCase().includes(q) || b.descripcion.toLowerCase().includes(q)
  })

  const handleAprobar = (entry, approve) => {
    askConfirm({
      title: approve ? 'Aprobar registro de bitácora' : 'Ignorar registro pendiente',
      message: approve
        ? `¿Confirmas validar e incorporar "${entry.descripcion.slice(0, 60)}..." a la bitácora oficial del sandbox?`
        : '¿Descartar este registro pendiente del sandbox?',
      confirmLabel: approve ? 'Aprobar' : 'Ignorar',
      danger: !approve,
      onConfirm: () => {
        updateSandbox((prev) => ({
          ...prev,
          bitacora: approve
            ? prev.bitacora.map((b) => (b.id === entry.id ? { ...b, estadoValidacion: 'Validada' } : b))
            : prev.bitacora.filter((b) => b.id !== entry.id),
        }))
        showToast(approve ? 'Registro aprobado en bitácora' : 'Registro descartado')
      },
    })
  }

  const handleCrear = (e) => {
    e.preventDefault()
    if (!form.descripcion.trim()) return
    updateSandbox((prev) => ({
      ...prev,
      bitacora: [
        {
          id: `bit-${Date.now()}`,
          fecha: new Date().toISOString().slice(0, 10),
          equipo: form.equipo,
          area: 'Plásticos',
          tecnico: form.tecnico,
          tipo: form.tipo,
          esFalla: form.tipo === 'Correctiva',
          estadoValidacion: 'Validada',
          descripcion: form.descripcion.trim(),
          estadoFinal: 'Operativo',
        },
        ...prev.bitacora,
      ],
    }))
    setForm((f) => ({ ...f, descripcion: '' }))
    setNewOpen(false)
    showToast('Intervención registrada en bitácora (sandbox)')
  }

  return (
    <>
      <div className="mob-row-between">
        <span className="mob-text-xs">Bitácora histórica y aprobaciones</span>
        <button type="button" className="mob-btn mob-btn-primary" onClick={() => setNewOpen(true)}>
          <Icon n="plus" size="0.95em" /> Registrar
        </button>
      </div>

      <div className="mob-segmented">
        <button type="button" className={`mob-seg-btn ${tab === 'Validada' ? 'active' : ''}`} onClick={() => setTab('Validada')}>
          Validadas
        </button>
        <button type="button" className={`mob-seg-btn ${tab === 'Pendiente' ? 'active' : ''}`} onClick={() => setTab('Pendiente')}>
          Por aprobar ({pendCount})
        </button>
      </div>

      <input
        className="mob-input"
        type="search"
        aria-label="Buscar en bitácora"
        placeholder="Filtrar por equipo, técnico o trabajo..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {list.length === 0 ? (
        <div className="mob-card"><p className="mob-text-sm">Sin registros en esta vista.</p></div>
      ) : (
        list.map((b) => (
          <article key={b.id} className="mob-card">
            <div className="mob-row-between">
              <strong style={{ fontSize: '0.86rem' }}>{b.equipo}</strong>
              <MobileBadge variant={b.estadoValidacion === 'Validada' ? 'ok' : 'warn'}>{b.tipo}</MobileBadge>
            </div>
            <p className="mob-text-sm">{b.descripcion}</p>
            <div className="mob-row-between">
              <span className="mob-text-xs">{b.fecha} · {b.tecnico}</span>
              <span className="mob-text-xs">{b.estadoFinal}</span>
            </div>
            {b.estadoValidacion === 'Pendiente' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginTop: '0.25rem' }}>
                <button type="button" className="mob-btn mob-btn-primary" onClick={() => handleAprobar(b, true)}>
                  <Icon n="check" size="0.95em" /> Aprobar
                </button>
                <button type="button" className="mob-btn mob-btn-ghost" onClick={() => handleAprobar(b, false)}>
                  Ignorar
                </button>
              </div>
            )}
          </article>
        ))
      )}

      <MobileBottomSheet open={newOpen} title="Nueva intervención en bitácora" onClose={() => setNewOpen(false)}>
        <form className="mob-form" onSubmit={handleCrear}>
          <div className="mob-field">
            <label htmlFor="bit-eq">Equipo</label>
            <select id="bit-eq" className="mob-select" value={form.equipo} onChange={(e) => setForm((f) => ({ ...f, equipo: e.target.value }))}>
              {sandbox.activos.map((a) => <option key={a.id} value={a.nombre}>{a.nombre}</option>)}
            </select>
          </div>
          <div className="mob-field">
            <label htmlFor="bit-tec">Técnico</label>
            <select id="bit-tec" className="mob-select" value={form.tecnico} onChange={(e) => setForm((f) => ({ ...f, tecnico: e.target.value }))}>
              {SANDBOX_TECNICOS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="mob-field">
            <label htmlFor="bit-tipo">Tipo de intervención</label>
            <select id="bit-tipo" className="mob-select" value={form.tipo} onChange={(e) => setForm((f) => ({ ...f, tipo: e.target.value }))}>
              <option value="Correctiva">Correctiva</option>
              <option value="Preventiva">Preventiva</option>
              <option value="Inspección">Inspección</option>
            </select>
          </div>
          <div className="mob-field">
            <label htmlFor="bit-desc">Trabajo realizado *</label>
            <textarea id="bit-desc" required className="mob-textarea" value={form.descripcion} onChange={(e) => setForm((f) => ({ ...f, descripcion: e.target.value }))} />
          </div>
          <button type="submit" className="mob-btn mob-btn-primary mob-btn-block">Guardar en bitácora</button>
        </form>
      </MobileBottomSheet>
    </>
  )
}
