import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { canApproveCompras, canManageComprasOperativo, getUserDisplayInfo } from '../lib/authRoles'
import {
  CATEGORIAS_PROVEEDOR,
  UNIDADES_MEDIDA,
  CRITICIDADES,
  MONEDAS,
  NOMENCLATURA_PREFIJOS,
  ESTADOS_PROPUESTA_REPUESTO,
  formatMoney,
  formatDateCL,
  readAttachmentFile,
  badgeToneForStatus,
} from '../lib/comprasUtils'
import './ComprasProveedoresView.css'

const EMPTY_PROP = {
  codigo_propuesto: '',
  nombre_normalizado: '',
  descripcion_tecnica: '',
  categoria: 'Mecánica',
  familia: '',
  subfamilia: '',
  fabricante: '',
  modelo: '',
  numero_parte: '',
  especificaciones_tecnicas: '',
  dimensiones: '',
  unidad_medida: 'UND',
  criticidad: 'Media',
  foto_url: '',
  equipos_compatibles: [],
  proveedor_sugerido_id: '',
  codigo_proveedor_sugerido: '',
  precio_referencia_real: '',
  moneda: 'CLP',
  observaciones: '',
}

export default function PropuestasRepuestosView({ session, onNavigate }) {
  const user = session?.user
  const isAdmin = canApproveCompras(user)
  const canOperate = isAdmin || canManageComprasOperativo(user)
  const userInfo = getUserDisplayInfo(user)

  const [propuestas, setPropuestas] = useState([])
  const [repuestos, setRepuestos] = useState([])
  const [proveedores, setProveedores] = useState([])
  const [equipos, setEquipos] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const [filterEstado, setFilterEstado] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_PROP)
  const [saving, setSaving] = useState(false)
  const [reviewComment, setReviewComment] = useState({})

  const cargar = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [prRes, rRes, pvRes, eqRes] = await Promise.all([
        supabase.from('propuesta_repuesto').select('*').order('created_at', { ascending: false }),
        supabase.from('repuesto').select('id, codigo, nombre, numero_parte, fabricante, modelo, categoria').order('codigo', { ascending: true }),
        supabase.from('proveedor').select('id, razon_social').order('razon_social', { ascending: true }),
        supabase.from('equipo').select('id, nombre, area').order('nombre', { ascending: true }),
      ])
      if (prRes.error) throw prRes.error
      setPropuestas(prRes.data || [])
      setRepuestos(rRes.data || [])
      setProveedores(pvRes.data || [])
      setEquipos(eqRes.data || [])
    } catch (err) {
      setError(err.message || 'No se pudieron cargar las propuestas de repuestos.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const provMap = useMemo(() => Object.fromEntries(proveedores.map((p) => [p.id, p])), [proveedores])
  const eqMap = useMemo(() => Object.fromEntries(equipos.map((e) => [e.id, e])), [equipos])

  // Detector de posibles duplicados antes de generar un nuevo código
  const posiblesDuplicados = useMemo(() => {
    const cod = form.codigo_propuesto.trim().toUpperCase()
    const nom = form.nombre_normalizado.trim().toLowerCase()
    const np = form.numero_parte.trim().toLowerCase()
    if (!cod && nom.length < 3 && np.length < 3) return []
    const matches = []
    for (const r of repuestos) {
      const reasons = []
      if (cod && r.codigo.toUpperCase() === cod) reasons.push('Código exacto ya existe')
      if (np.length >= 3 && r.numero_parte && r.numero_parte.toLowerCase().includes(np)) reasons.push('Número de parte similar')
      if (nom.length >= 4 && r.nombre.toLowerCase().includes(nom.slice(0, 12))) reasons.push('Nombre similar')
      if (reasons.length > 0) matches.push({ tipo: 'Maestro vigente', codigo: r.codigo, nombre: r.nombre, reasons })
    }
    for (const p of propuestas) {
      if (p.id === editingId || p.estado === 'Rechazada') continue
      const reasons = []
      if (cod && p.codigo_propuesto.toUpperCase() === cod) reasons.push('Código ya propuesto')
      if (nom.length >= 4 && p.nombre_normalizado.toLowerCase().includes(nom.slice(0, 12))) reasons.push('Propuesta similar')
      if (reasons.length > 0) matches.push({ tipo: `Propuesta (${p.estado})`, codigo: p.codigo_propuesto, nombre: p.nombre_normalizado, reasons })
    }
    return matches.slice(0, 6)
  }, [form.codigo_propuesto, form.nombre_normalizado, form.numero_parte, repuestos, propuestas, editingId])

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const att = await readAttachmentFile(file, 3)
      if (att) setForm((prev) => ({ ...prev, foto_url: att.data }))
    } catch (err) {
      setError(err.message)
    } finally {
      e.target.value = ''
    }
  }

  const openCreate = () => {
    setEditingId(null)
    setForm(EMPTY_PROP)
    setShowForm(true)
    setError('')
    setAviso('')
  }

  const openEdit = (p) => {
    setEditingId(p.id)
    setForm({
      codigo_propuesto: p.codigo_propuesto || '',
      nombre_normalizado: p.nombre_normalizado || '',
      descripcion_tecnica: p.descripcion_tecnica || '',
      categoria: p.categoria || 'Mecánica',
      familia: p.familia || '',
      subfamilia: p.subfamilia || '',
      fabricante: p.fabricante || '',
      modelo: p.modelo || '',
      numero_parte: p.numero_parte || '',
      especificaciones_tecnicas: p.especificaciones_tecnicas || '',
      dimensiones: p.dimensiones || '',
      unidad_medida: p.unidad_medida || 'UND',
      criticidad: p.criticidad || 'Media',
      foto_url: p.foto_url || '',
      equipos_compatibles: Array.isArray(p.equipos_compatibles) ? p.equipos_compatibles : [],
      proveedor_sugerido_id: p.proveedor_sugerido_id || '',
      codigo_proveedor_sugerido: p.codigo_proveedor_sugerido || '',
      precio_referencia_real: p.precio_referencia_real ?? '',
      moneda: p.moneda || 'CLP',
      observaciones: p.observaciones || '',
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
    const cod = form.codigo_propuesto.trim().toUpperCase()
    const nom = form.nombre_normalizado.trim()
    if (!cod || !nom) {
      setError('Código propuesto y nombre normalizado son obligatorios.')
      return
    }
    if (repuestos.some((r) => r.codigo.toUpperCase() === cod)) {
      setError(`El código ${cod} ya existe en el maestro de repuestos. No dupliques un repuesto existente.`)
      return
    }
    setSaving(true)
    try {
      const payload = {
        codigo_propuesto: cod,
        nombre_normalizado: nom,
        descripcion_tecnica: form.descripcion_tecnica.trim() || null,
        categoria: form.categoria,
        familia: form.familia.trim() || null,
        subfamilia: form.subfamilia.trim() || null,
        fabricante: form.fabricante.trim() || null,
        modelo: form.modelo.trim() || null,
        numero_parte: form.numero_parte.trim() || null,
        especificaciones_tecnicas: form.especificaciones_tecnicas.trim() || null,
        dimensiones: form.dimensiones.trim() || null,
        unidad_medida: form.unidad_medida,
        criticidad: form.criticidad,
        foto_url: form.foto_url || null,
        equipos_compatibles: form.equipos_compatibles || [],
        proveedor_sugerido_id: form.proveedor_sugerido_id || null,
        codigo_proveedor_sugerido: form.codigo_proveedor_sugerido.trim() || null,
        precio_referencia_real: form.precio_referencia_real !== '' ? Number(form.precio_referencia_real) : null,
        moneda: form.moneda,
        observaciones: form.observaciones.trim() || null,
        propuesto_por_nombre: userInfo.name || user?.email || 'Usuario',
      }
      if (editingId) {
        const { error: uErr } = await supabase.from('propuesta_repuesto').update(payload).eq('id', editingId)
        if (uErr) throw uErr
        setAviso(`Propuesta ${cod} actualizada para revisión de jefatura.`)
      } else {
        const { error: iErr } = await supabase.from('propuesta_repuesto').insert(payload)
        if (iErr) throw iErr
        setAviso(`Propuesta ${cod} enviada a revisión de jefatura (no modifica stock).`)
      }
      setShowForm(false)
      setEditingId(null)
      await cargar()
    } catch (err) {
      setError(err.message || 'No se pudo guardar la propuesta de repuesto.')
    } finally {
      setSaving(false)
    }
  }

  const handleAprobar = async (prop) => {
    if (!isAdmin) return
    setError('')
    setAviso('')
    const { data, error: rpcErr } = await supabase.rpc('aprobar_propuesta_repuesto', {
      p_propuesta_id: prop.id,
      p_comentario: reviewComment[prop.id] || null,
    })
    if (rpcErr) {
      setError(rpcErr.message)
      return
    }
    setAviso(`Repuesto ${data?.codigo || prop.codigo_propuesto} aprobado e incorporado al maestro oficial (con stock inicial 0, sin movimiento de inventario).`)
    await cargar()
  }

  const handleCambiarEstadoAdmin = async (prop, nuevoEstado) => {
    if (!isAdmin) return
    setError('')
    setAviso('')
    const { error: uErr } = await supabase
      .from('propuesta_repuesto')
      .update({
        estado: nuevoEstado,
        comentario_jefatura: reviewComment[prop.id] || null,
        revisado_por_nombre: userInfo.name || 'Administrador',
        revisado_at: new Date().toISOString(),
      })
      .eq('id', prop.id)
    if (uErr) {
      setError(uErr.message)
      return
    }
    setAviso(`Propuesta ${prop.codigo_propuesto} marcada como ${nuevoEstado}.`)
    await cargar()
  }

  const filtered = useMemo(
    () => propuestas.filter((p) => (!filterEstado ? true : p.estado === filterEstado)),
    [propuestas, filterEstado]
  )

  return (
    <div className="cp-root">
      <div className="cp-heading">
        <div>
          <h1>Codificación y propuestas de repuestos</h1>
          <p>
            Normalización de repuestos detectados en facturas bajo nomenclatura corporativa AGUACOL. La incorporación oficial al maestro requiere aprobación de jefatura y nunca altera stock físico.
          </p>
        </div>
        <div className="cp-actions">
          {onNavigate && (
            <button type="button" className="cp-button cp-secondary" onClick={() => onNavigate('repuestos')}>
              Ver Maestro Inventario ({repuestos.length})
            </button>
          )}
          {canOperate && (
            <button type="button" className="cp-button cp-primary" onClick={openCreate}>
              + Proponer nuevo repuesto
            </button>
          )}
        </div>
      </div>

      {/* Guía de nomenclatura de referencia */}
      <details className="cp-panel" style={{ marginBottom: '1rem' }}>
        <summary style={{ cursor: 'pointer', fontWeight: 700, color: '#7dd3fc' }}>
          Guía de nomenclatura oficial de códigos AGUACOL (referencia — no crea registros automáticamente)
        </summary>
        <div className="cp-table-wrap" style={{ marginTop: '0.75rem' }}>
          <table className="cp-table">
            <thead>
              <tr>
                <th>Familia</th>
                <th>Prefijo</th>
                <th>Subfamilias / ejemplos de referencia</th>
              </tr>
            </thead>
            <tbody>
              {NOMENCLATURA_PREFIJOS.map((n) => (
                <tr key={n.prefijo}>
                  <th>{n.familia}</th>
                  <td><code>{n.prefijo}-XXX-0001</code></td>
                  <td className="cp-desc-col">{n.ejemplos}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      {aviso && <div className="cp-alert cp-alert-ok">{aviso}</div>}
      {error && <div className="cp-alert cp-alert-error">{error}</div>}

      {showForm && canOperate && (
        <form className="cp-panel cp-new-vendor" onSubmit={handleSave}>
          <div className="cp-header-line">
            <h2>{editingId ? 'Editar propuesta de repuesto' : 'Nueva propuesta de codificación de repuesto'}</h2>
            <button type="button" className="cp-button cp-secondary cp-small" onClick={() => setShowForm(false)}>
              Cerrar
            </button>
          </div>

          {posiblesDuplicados.length > 0 && (
            <div className="cp-alert cp-alert-error">
              <strong>Posibles duplicados detectados antes de crear el código:</strong>
              <ul style={{ margin: '0.4rem 0 0 1.2rem' }}>
                {posiblesDuplicados.map((d, i) => (
                  <li key={i}>
                    <strong>[{d.tipo}] {d.codigo}</strong> — {d.nombre} ({d.reasons.join(', ')})
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="cp-grid-3">
            <label className="cp-field">
              <span>Código propuesto único *</span>
              <input
                value={form.codigo_propuesto}
                onChange={(e) => setForm({ ...form, codigo_propuesto: e.target.value })}
                placeholder="Ej: REP-MEC-ROD-0001"
                required
              />
            </label>
            <label className="cp-field">
              <span>Nombre normalizado *</span>
              <input
                value={form.nombre_normalizado}
                onChange={(e) => setForm({ ...form, nombre_normalizado: e.target.value })}
                placeholder="Ej: Rodamiento rígido de bolas 6205-2RS"
                required
              />
            </label>
            <label className="cp-field">
              <span>Categoría *</span>
              <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
                {CATEGORIAS_PROVEEDOR.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>

          <div className="cp-grid-4">
            <label className="cp-field">
              <span>Familia</span>
              <input value={form.familia} onChange={(e) => setForm({ ...form, familia: e.target.value })} placeholder="Ej: Mecánica" />
            </label>
            <label className="cp-field">
              <span>Subfamilia</span>
              <input value={form.subfamilia} onChange={(e) => setForm({ ...form, subfamilia: e.target.value })} placeholder="Ej: Rodamientos" />
            </label>
            <label className="cp-field">
              <span>Marca / Fabricante</span>
              <input value={form.fabricante} onChange={(e) => setForm({ ...form, fabricante: e.target.value })} placeholder="Ej: SKF" />
            </label>
            <label className="cp-field">
              <span>Modelo</span>
              <input value={form.modelo} onChange={(e) => setForm({ ...form, modelo: e.target.value })} placeholder="Ej: 6205-2RS" />
            </label>
          </div>

          <div className="cp-grid-4">
            <label className="cp-field">
              <span>Número de parte</span>
              <input value={form.numero_parte} onChange={(e) => setForm({ ...form, numero_parte: e.target.value })} />
            </label>
            <label className="cp-field">
              <span>Dimensiones</span>
              <input value={form.dimensiones} onChange={(e) => setForm({ ...form, dimensiones: e.target.value })} placeholder="25x52x15 mm" />
            </label>
            <label className="cp-field">
              <span>Unidad de medida</span>
              <select value={form.unidad_medida} onChange={(e) => setForm({ ...form, unidad_medida: e.target.value })}>
                {UNIDADES_MEDIDA.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </label>
            <label className="cp-field">
              <span>Criticidad</span>
              <select value={form.criticidad} onChange={(e) => setForm({ ...form, criticidad: e.target.value })}>
                {CRITICIDADES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>

          <div className="cp-grid-2">
            <label className="cp-field">
              <span>Descripción técnica</span>
              <textarea rows={2} value={form.descripcion_tecnica} onChange={(e) => setForm({ ...form, descripcion_tecnica: e.target.value })} />
            </label>
            <label className="cp-field">
              <span>Especificaciones técnicas</span>
              <textarea rows={2} value={form.especificaciones_tecnicas} onChange={(e) => setForm({ ...form, especificaciones_tecnicas: e.target.value })} placeholder="Voltaje, presión, material, temperatura..." />
            </label>
          </div>

          <div className="cp-grid-4">
            <label className="cp-field">
              <span>Proveedor sugerido</span>
              <select value={form.proveedor_sugerido_id} onChange={(e) => setForm({ ...form, proveedor_sugerido_id: e.target.value })}>
                <option value="">Sin proveedor sugerido</option>
                {proveedores.map((p) => <option key={p.id} value={p.id}>{p.razon_social}</option>)}
              </select>
            </label>
            <label className="cp-field">
              <span>Código comercial proveedor</span>
              <input value={form.codigo_proveedor_sugerido} onChange={(e) => setForm({ ...form, codigo_proveedor_sugerido: e.target.value })} />
            </label>
            <label className="cp-field">
              <span>Precio real de referencia</span>
              <input type="number" step="any" min="0" value={form.precio_referencia_real} onChange={(e) => setForm({ ...form, precio_referencia_real: e.target.value })} placeholder="Solo precio real factura/cotiz." />
            </label>
            <label className="cp-field">
              <span>Moneda</span>
              <select value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value })}>
                {MONEDAS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          </div>

          <div className="cp-grid-2">
            <label className="cp-field">
              <span>Fotografía (≤ 3 MB)</span>
              <input type="file" accept="image/*" onChange={handlePhotoUpload} />
              {form.foto_url && (
                <img src={form.foto_url} alt="Vista previa repuesto" style={{ maxHeight: 72, borderRadius: 8, marginTop: 6, objectFit: 'contain' }} />
              )}
            </label>
            <label className="cp-field">
              <span>Observaciones</span>
              <textarea rows={2} value={form.observaciones} onChange={(e) => setForm({ ...form, observaciones: e.target.value })} />
            </label>
          </div>

          <div className="cp-actions">
            <button type="submit" className="cp-button cp-primary" disabled={saving}>
              {saving ? 'Enviando propuesta…' : editingId ? 'Actualizar propuesta' : 'Enviar a revisión de jefatura'}
            </button>
          </div>
        </form>
      )}

      <div className="cp-panel">
        <div className="cp-header-line">
          <h2>Bandeja de propuestas de repuestos ({filtered.length})</h2>
          <select className="cp-input" style={{ maxWidth: 260, margin: 0 }} value={filterEstado} onChange={(e) => setFilterEstado(e.target.value)}>
            <option value="">Todos los estados</option>
            {ESTADOS_PROPUESTA_REPUESTO.map((st) => <option key={st} value={st}>{st}</option>)}
          </select>
        </div>

        {loading ? (
          <p className="cp-muted">Cargando propuestas…</p>
        ) : filtered.length === 0 ? (
          <p className="cp-muted">Aún no existen propuestas de codificación registradas.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            {filtered.map((p) => (
              <div key={p.id} className="cp-item-box">
                <div className="cp-header-line" style={{ marginBottom: 0 }}>
                  <div>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.25rem' }}>
                      <code style={{ fontWeight: 700, color: '#7dd3fc' }}>{p.codigo_propuesto}</code>
                      <span className={`cp-badge cp-badge-${badgeToneForStatus(p.estado)}`}>{p.estado}</span>
                      <span className="cp-badge cp-badge-info">{p.categoria}</span>
                      <span className="cp-badge cp-badge-info">Criticidad: {p.criticidad}</span>
                    </div>
                    <strong>{p.nombre_normalizado}</strong>
                    <p className="cp-muted" style={{ margin: '0.25rem 0 0' }}>
                      Propuesto por <strong>{p.propuesto_por_nombre || '—'}</strong> el {formatDateCL(p.created_at)}
                      {p.fabricante ? ` · Marca: ${p.fabricante}` : ''}
                      {p.modelo ? ` · Modelo: ${p.modelo}` : ''}
                      {p.numero_parte ? ` · N° Parte: ${p.numero_parte}` : ''}
                      {p.precio_referencia_real != null ? ` · Ref. real: ${formatMoney(p.precio_referencia_real, p.moneda)}` : ''}
                      {p.proveedor_sugerido_id ? ` · Prov: ${provMap[p.proveedor_sugerido_id]?.razon_social || ''}` : ''}
                    </p>
                    {p.descripcion_tecnica && <p className="cp-muted" style={{ margin: '0.2rem 0 0' }}>{p.descripcion_tecnica}</p>}
                    {p.equipos_compatibles?.length > 0 && (
                      <p className="cp-muted" style={{ margin: '0.2rem 0 0' }}>
                        Equipos: {p.equipos_compatibles.map((eid) => eqMap[eid]?.nombre || eid).join(', ')}
                      </p>
                    )}
                    {p.comentario_jefatura && (
                      <p style={{ margin: '0.35rem 0 0', color: '#fcd34d', fontSize: '0.85rem' }}>
                        <strong>Comentario jefatura:</strong> {p.comentario_jefatura}
                      </p>
                    )}
                  </div>

                  <div className="cp-actions">
                    {canOperate && (p.estado === 'Pendiente de revisión' || p.estado === 'Observada') && (
                      <button type="button" className="cp-button cp-secondary cp-small" onClick={() => openEdit(p)}>
                        Editar
                      </button>
                    )}
                  </div>
                </div>

                {isAdmin && p.estado !== 'Aprobada' && p.estado !== 'Rechazada' && (
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', borderTop: '1px solid rgba(135,170,205,.18)', paddingTop: '0.6rem' }}>
                    <input
                      className="cp-input"
                      style={{ flex: 1, minWidth: 200, margin: 0 }}
                      placeholder="Comentario de jefatura (opcional)..."
                      value={reviewComment[p.id] || ''}
                      onChange={(e) => setReviewComment((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    />
                    <button type="button" className="cp-button cp-success-btn cp-small" onClick={() => handleAprobar(p)}>
                      ✓ Aprobar e incorporar al maestro
                    </button>
                    <button type="button" className="cp-button cp-secondary cp-small" onClick={() => handleCambiarEstadoAdmin(p, 'Observada')}>
                      Observar
                    </button>
                    <button type="button" className="cp-button cp-danger-btn cp-small" onClick={() => handleCambiarEstadoAdmin(p, 'Rechazada')}>
                      Rechazar
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
