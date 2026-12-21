import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { canApproveCompras, canManageComprasOperativo, getUserDisplayInfo } from '../lib/authRoles'
import {
  MODULOS_MEJORA_ERP,
  TIPOS_MEJORA_ERP,
  PRIORIDADES_COMPRA,
  ESTADOS_MEJORA_ERP,
  formatDateCL,
  todayISO,
  readAttachmentFile,
  downloadBase64File,
  badgeToneForStatus,
} from '../lib/comprasUtils'
import './ComprasProveedoresView.css'

const EMPTY_MEJORA = {
  fecha_solicitud: todayISO(),
  modulo_afectado: 'Facturas de mantenimiento',
  tipo_mejora: 'Flujo',
  prioridad: 'Media',
  problema_oportunidad: '',
  propuesta_funcional: '',
  beneficio_esperado: '',
  evidencia_nombre: '',
  evidencia_data: '',
}

export default function SolicitudesMejoraErpView({ session }) {
  const user = session?.user
  const isAdmin = canApproveCompras(user)
  const canOperate = isAdmin || canManageComprasOperativo(user)
  const userInfo = getUserDisplayInfo(user)

  const [mejoras, setMejoras] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const [filterEstado, setFilterEstado] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_MEJORA)
  const [saving, setSaving] = useState(false)
  const [adminNotes, setAdminNotes] = useState({})

  const cargar = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data, error: qErr } = await supabase
        .from('solicitud_mejora_erp')
        .select('*')
        .order('created_at', { ascending: false })
      if (qErr) throw qErr
      setMejoras(data || [])
    } catch (err) {
      setError(err.message || 'No se pudieron cargar las solicitudes de mejora del ERP.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...EMPTY_MEJORA, fecha_solicitud: todayISO() })
    setShowForm(true)
    setError('')
    setAviso('')
  }

  const openEdit = (m) => {
    setEditingId(m.id)
    setForm({
      fecha_solicitud: m.fecha_solicitud || todayISO(),
      modulo_afectado: m.modulo_afectado || 'Facturas de mantenimiento',
      tipo_mejora: m.tipo_mejora || 'Flujo',
      prioridad: m.prioridad || 'Media',
      problema_oportunidad: m.problema_oportunidad || '',
      propuesta_funcional: m.propuesta_funcional || '',
      beneficio_esperado: m.beneficio_esperado || '',
      evidencia_nombre: m.evidencia_nombre || '',
      evidencia_data: m.evidencia_data || '',
    })
    setShowForm(true)
    setError('')
    setAviso('')
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!canOperate) return
    setError('')
    setAviso('')
    if (!form.problema_oportunidad.trim() || !form.propuesta_funcional.trim()) {
      setError('Describe tanto el problema u oportunidad detectada como la propuesta funcional.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        fecha_solicitud: form.fecha_solicitud || todayISO(),
        solicitante_nombre: userInfo.name || user?.email || 'Usuario',
        modulo_afectado: form.modulo_afectado,
        tipo_mejora: form.tipo_mejora,
        prioridad: form.prioridad,
        problema_oportunidad: form.problema_oportunidad.trim(),
        propuesta_funcional: form.propuesta_funcional.trim(),
        beneficio_esperado: form.beneficio_esperado.trim() || null,
        evidencia_nombre: form.evidencia_nombre || null,
        evidencia_data: form.evidencia_data || null,
      }
      if (editingId) {
        const { error: uErr } = await supabase.from('solicitud_mejora_erp').update(payload).eq('id', editingId)
        if (uErr) throw uErr
        setAviso('Solicitud de mejora actualizada correctamente.')
      } else {
        const { data: ins, error: iErr } = await supabase
          .from('solicitud_mejora_erp')
          .insert({ ...payload, codigo: '' })
          .select('codigo')
          .single()
        if (iErr) throw iErr
        setAviso(`Solicitud de mejora ${ins.codigo} registrada para evaluación de jefatura (independiente del Kanban de OT).`)
      }
      setShowForm(false)
      setEditingId(null)
      await cargar()
    } catch (err) {
      setError(err.message || 'No se pudo guardar la solicitud de mejora.')
    } finally {
      setSaving(false)
    }
  }

  const handleAdminEstado = async (m, nuevoEstado) => {
    if (!isAdmin) return
    setError('')
    setAviso('')
    const { error: uErr } = await supabase
      .from('solicitud_mejora_erp')
      .update({
        estado: nuevoEstado,
        comentario_admin: adminNotes[m.id] !== undefined ? adminNotes[m.id] : m.comentario_admin,
        resuelto_at: ['Implementada', 'Rechazada'].includes(nuevoEstado) ? new Date().toISOString() : m.resuelto_at,
      })
      .eq('id', m.id)
    if (uErr) {
      setError(uErr.message)
      return
    }
    setAviso(`Solicitud ${m.codigo} actualizada a "${nuevoEstado}".`)
    await cargar()
  }

  const filtered = useMemo(
    () => mejoras.filter((m) => (!filterEstado ? true : m.estado === filterEstado)),
    [mejoras, filterEstado]
  )

  return (
    <div className="cp-root">
      <div className="cp-heading">
        <div>
          <h1>Solicitudes de mejora del ERP</h1>
          <p>
            Canal estructurado para solicitar nuevos campos, validaciones, flujos, reportes o correcciones del ERP. <strong>Completamente independiente del Kanban de órdenes de trabajo de planta.</strong>
          </p>
        </div>
        {canOperate && (
          <button type="button" className="cp-button cp-primary" onClick={openCreate}>
            + Nueva solicitud de mejora
          </button>
        )}
      </div>

      {aviso && <div className="cp-alert cp-alert-ok">{aviso}</div>}
      {error && <div className="cp-alert cp-alert-error">{error}</div>}

      {showForm && canOperate && (
        <form className="cp-panel cp-new-vendor" onSubmit={handleSave}>
          <div className="cp-header-line">
            <h2>{editingId ? 'Editar propuesta de mejora' : 'Registrar solicitud de mejora funcional del ERP'}</h2>
            <button type="button" className="cp-button cp-secondary cp-small" onClick={() => setShowForm(false)}>
              Cerrar
            </button>
          </div>
          <div className="cp-grid-4">
            <label className="cp-field">
              <span>Fecha</span>
              <input type="date" value={form.fecha_solicitud} onChange={(e) => setForm({ ...form, fecha_solicitud: e.target.value })} />
            </label>
            <label className="cp-field">
              <span>Módulo afectado</span>
              <select value={form.modulo_afectado} onChange={(e) => setForm({ ...form, modulo_afectado: e.target.value })}>
                {MODULOS_MEJORA_ERP.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            <label className="cp-field">
              <span>Tipo de solicitud</span>
              <select value={form.tipo_mejora} onChange={(e) => setForm({ ...form, tipo_mejora: e.target.value })}>
                {TIPOS_MEJORA_ERP.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label className="cp-field">
              <span>Prioridad</span>
              <select value={form.prioridad} onChange={(e) => setForm({ ...form, prioridad: e.target.value })}>
                {PRIORIDADES_COMPRA.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
          </div>
          <label className="cp-field">
            <span>Descripción del problema u oportunidad *</span>
            <textarea rows={2} value={form.problema_oportunidad} onChange={(e) => setForm({ ...form, problema_oportunidad: e.target.value })} required placeholder="¿Qué dificultad o mejora se detectó operando el ERP?" />
          </label>
          <label className="cp-field">
            <span>Propuesta funcional *</span>
            <textarea rows={3} value={form.propuesta_funcional} onChange={(e) => setForm({ ...form, propuesta_funcional: e.target.value })} required placeholder="¿Qué campo, regla de negocio, validación o pantalla propones incorporar?" />
          </label>
          <div className="cp-grid-2">
            <label className="cp-field">
              <span>Beneficio esperado</span>
              <input value={form.beneficio_esperado} onChange={(e) => setForm({ ...form, beneficio_esperado: e.target.value })} placeholder="Ej: Ahorro de tiempo, evitar errores de digitación, mejor trazabilidad" />
            </label>
            <label className="cp-field">
              <span>Evidencia o ejemplo adjunto (captura / PDF ≤ 5 MB)</span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (!f) return
                  try {
                    const att = await readAttachmentFile(f, 5)
                    if (att) setForm((p) => ({ ...p, evidencia_nombre: att.nombre, evidencia_data: att.data }))
                  } catch (err) { setError(err.message) }
                  e.target.value = ''
                }}
              />
              {form.evidencia_nombre && <small className="cp-muted">Adjunto: <strong>{form.evidencia_nombre}</strong></small>}
            </label>
          </div>
          <div className="cp-actions">
            <button type="submit" className="cp-button cp-primary" disabled={saving}>
              {saving ? 'Enviando…' : editingId ? 'Guardar cambios' : 'Enviar solicitud de mejora'}
            </button>
          </div>
        </form>
      )}

      <section className="cp-panel">
        <div className="cp-header-line">
          <h2>Bandeja de mejoras del ERP ({filtered.length})</h2>
          <select className="cp-input" style={{ maxWidth: 250, margin: 0 }} value={filterEstado} onChange={(e) => setFilterEstado(e.target.value)}>
            <option value="">Todos los estados</option>
            {ESTADOS_MEJORA_ERP.map((st) => <option key={st} value={st}>{st}</option>)}
          </select>
        </div>

        {loading ? (
          <p className="cp-muted">Cargando solicitudes de mejora…</p>
        ) : filtered.length === 0 ? (
          <p className="cp-muted">No hay solicitudes de mejora registradas todavía.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {filtered.map((m) => (
              <div key={m.id} className="cp-item-box">
                <div className="cp-header-line" style={{ marginBottom: 0 }}>
                  <div>
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.3rem' }}>
                      <strong style={{ color: '#7dd3fc' }}>{m.codigo}</strong>
                      <span className={`cp-badge cp-badge-${badgeToneForStatus(m.estado)}`}>{m.estado}</span>
                      <span className="cp-badge cp-badge-info">{m.modulo_afectado}</span>
                      <span className="cp-badge cp-badge-info">{m.tipo_mejora} · Prioridad {m.prioridad}</span>
                    </div>
                    <p style={{ margin: '0.2rem 0', fontSize: '0.9rem' }}>
                      <strong>Problema / Oportunidad:</strong> {m.problema_oportunidad}
                    </p>
                    <p style={{ margin: '0.2rem 0', fontSize: '0.9rem', color: '#e2e8f0' }}>
                      <strong>Propuesta funcional:</strong> {m.propuesta_funcional}
                    </p>
                    {m.beneficio_esperado && (
                      <p className="cp-muted" style={{ margin: '0.2rem 0 0' }}>
                        <strong>Beneficio esperado:</strong> {m.beneficio_esperado}
                      </p>
                    )}
                    <small className="cp-muted">
                      Solicitante: {m.solicitante_nombre} · Fecha: {formatDateCL(m.fecha_solicitud)}
                    </small>
                    {m.comentario_admin && (
                      <p style={{ margin: '0.35rem 0 0', color: '#fcd34d', fontSize: '0.85rem' }}>
                        <strong>Respuesta jefatura:</strong> {m.comentario_admin}
                      </p>
                    )}
                  </div>
                  <div className="cp-actions">
                    {m.evidencia_data && (
                      <button type="button" className="cp-button cp-secondary cp-small" onClick={() => downloadBase64File(m.evidencia_nombre || 'evidencia', m.evidencia_data)}>
                        Ver evidencia
                      </button>
                    )}
                    {canOperate && m.estado === 'Propuesta' && (
                      <button type="button" className="cp-button cp-secondary cp-small" onClick={() => openEdit(m)}>
                        Editar
                      </button>
                    )}
                  </div>
                </div>

                {isAdmin && (
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', borderTop: '1px solid rgba(135,170,205,.18)', paddingTop: '0.6rem' }}>
                    <input
                      className="cp-input"
                      style={{ flex: 1, minWidth: 200, margin: 0 }}
                      placeholder="Nota de revisión / implementación (opcional)..."
                      value={adminNotes[m.id] ?? (m.comentario_admin || '')}
                      onChange={(e) => setAdminNotes((prev) => ({ ...prev, [m.id]: e.target.value }))}
                    />
                    <select
                      className="cp-input"
                      style={{ maxWidth: 200, margin: 0 }}
                      value={m.estado}
                      onChange={(e) => handleAdminEstado(m, e.target.value)}
                    >
                      {ESTADOS_MEJORA_ERP.map((st) => <option key={st} value={st}>{st}</option>)}
                    </select>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
