import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { canApproveCompras } from '../lib/authRoles'
import { formatMoney, formatDateCL, sumByCurrency, badgeToneForStatus } from '../lib/comprasUtils'
import './ComprasProveedoresView.css'

const EMPTY_CC = {
  codigo: '',
  nombre: '',
  descripcion: '',
  area_asociada: '',
  estado: 'Activo',
}

export default function CentrosCostoView({ session, onNavigate }) {
  const isAdmin = canApproveCompras(session?.user)
  const [centros, setCentros] = useState([])
  const [facturas, setFacturas] = useState([])
  const [facturaItems, setFacturaItems] = useState([])
  const [ordenesCompra, setOrdenesCompra] = useState([])
  const [proveedoresMap, setProveedoresMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const [selectedId, setSelectedId] = useState(null)
  const [detailTab, setDetailTab] = useState('gastos') // gastos | facturas | oc
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_CC)
  const [saving, setSaving] = useState(false)

  const cargar = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [ccRes, facRes, itemsRes, ocRes, provRes] = await Promise.all([
        supabase.from('centro_costo').select('*').order('codigo', { ascending: true }),
        supabase
          .from('factura_mantenimiento')
          .select('id, numero_documento, tipo_documento, fecha_emision, proveedor_id, moneda, valor_neto, valor_total, estado_clasificacion')
          .order('fecha_emision', { ascending: false }),
        supabase
          .from('factura_mantenimiento_item')
          .select('id, factura_id, codigo_repuesto, descripcion_original, descripcion_normalizada, cantidad, unidad_medida, precio_unitario, subtotal, centro_costo_id')
          .not('centro_costo_id', 'is', null),
        supabase
          .from('orden_compra')
          .select('id, codigo, fecha_emision, proveedor_id, centro_costo_id, moneda, valor_total, estado')
          .order('fecha_emision', { ascending: false }),
        supabase.from('proveedor').select('id, razon_social, rut_identificador'),
      ])
      if (ccRes.error) throw ccRes.error
      const ccList = ccRes.data || []
      setCentros(ccList)
      setFacturas(facRes.data || [])
      setFacturaItems(itemsRes.data || [])
      setOrdenesCompra(ocRes.data || [])
      setProveedoresMap(Object.fromEntries((provRes.data || []).map((p) => [p.id, p])))
      setSelectedId((prev) => prev || ccList[0]?.id || null)
    } catch (err) {
      setError(err.message || 'No se pudieron cargar los centros de costo.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const facturasById = useMemo(() => Object.fromEntries(facturas.map((f) => [f.id, f])), [facturas])

  const metricsByCc = useMemo(() => {
    const out = {}
    for (const cc of centros) {
      const items = facturaItems
        .filter((it) => it.centro_costo_id === cc.id)
        .map((it) => ({ ...it, factura: facturasById[it.factura_id] || null }))
      const uniqueFacIds = new Set(items.map((it) => it.factura_id))
      const relFacturas = facturas.filter((f) => uniqueFacIds.has(f.id))
      const relOcs = ordenesCompra.filter((oc) => oc.centro_costo_id === cc.id)
      const gastosPorMoneda = sumByCurrency(
        items,
        (it) => it.subtotal,
        (it) => it.factura?.moneda || 'CLP'
      )
      const ocPorMoneda = sumByCurrency(
        relOcs.filter((o) => o.estado !== 'Cancelada'),
        (o) => o.valor_total,
        (o) => o.moneda || 'CLP'
      )
      out[cc.id] = { items, relFacturas, relOcs, gastosPorMoneda, ocPorMoneda }
    }
    return out
  }, [centros, facturaItems, facturas, facturasById, ordenesCompra])

  const selectedCc = centros.find((c) => c.id === selectedId) || null
  const selectedMetrics = selectedCc ? metricsByCc[selectedCc.id] : null

  const openCreate = () => {
    if (!isAdmin) return
    setEditingId(null)
    setForm(EMPTY_CC)
    setShowForm(true)
    setAviso('')
    setError('')
  }

  const openEdit = (cc) => {
    if (!isAdmin) return
    setEditingId(cc.id)
    setForm({
      codigo: cc.codigo || '',
      nombre: cc.nombre || '',
      descripcion: cc.descripcion || '',
      area_asociada: cc.area_asociada || '',
      estado: cc.estado || 'Activo',
    })
    setShowForm(true)
    setAviso('')
    setError('')
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!isAdmin) return
    setError('')
    setAviso('')
    if (!form.codigo.trim() || !form.nombre.trim() || !form.area_asociada.trim()) {
      setError('Código, nombre y área asociada son obligatorios.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        codigo: form.codigo.trim().toUpperCase(),
        nombre: form.nombre.trim(),
        descripcion: form.descripcion.trim() || null,
        area_asociada: form.area_asociada.trim(),
        estado: form.estado,
        updated_at: new Date().toISOString(),
      }
      if (editingId) {
        const { error: uErr } = await supabase.from('centro_costo').update(payload).eq('id', editingId)
        if (uErr) throw uErr
        setAviso(`Centro de costo ${payload.codigo} actualizado correctamente.`)
      } else {
        const { error: iErr } = await supabase.from('centro_costo').insert(payload)
        if (iErr) throw iErr
        setAviso(`Centro de costo ${payload.codigo} creado correctamente.`)
      }
      setShowForm(false)
      setEditingId(null)
      await cargar()
    } catch (err) {
      setError(err.message || 'No se pudo guardar el centro de costo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="cp-root">
      <div className="cp-heading">
        <div>
          <h1>Centros de costo de mantenimiento</h1>
          <p>
            Clasificación de gastos reales de mantenimiento por área productiva (sin promedios ni conversiones de moneda).
          </p>
        </div>
        <div className="cp-actions">
          {onNavigate && (
            <button type="button" className="cp-button cp-secondary" onClick={() => onNavigate('facturas-mantenimiento')}>
              Ir a Facturas
            </button>
          )}
          {isAdmin && (
            <button type="button" className="cp-button cp-primary" onClick={openCreate}>
              + Nuevo centro de costo
            </button>
          )}
        </div>
      </div>

      {!isAdmin && (
        <div className="cp-alert cp-info">
          <strong>Modo consulta operativa:</strong> Puedes consultar los centros de costo autorizados y asignar gastos desde Facturas y Solicitudes de compra. La creación o modificación de nuevos centros de costo (ej. Producción JJV) requiere autorización de la jefatura.
        </div>
      )}

      {aviso && <div className="cp-alert cp-alert-ok">{aviso}</div>}
      {error && <div className="cp-alert cp-alert-error">{error}</div>}

      {showForm && isAdmin && (
        <form className="cp-panel cp-new-vendor" onSubmit={handleSave} style={{ marginBottom: '1rem' }}>
          <div className="cp-header-line">
            <h2>{editingId ? 'Editar centro de costo' : 'Nuevo centro de costo autorizado'}</h2>
            <button type="button" className="cp-button cp-secondary cp-small" onClick={() => setShowForm(false)}>
              Cerrar
            </button>
          </div>
          <div className="cp-grid-3">
            <label className="cp-field">
              <span>Código interno *</span>
              <input
                value={form.codigo}
                onChange={(e) => setForm({ ...form, codigo: e.target.value })}
                placeholder="Ej: CC-MTO-005"
                required
              />
            </label>
            <label className="cp-field">
              <span>Nombre *</span>
              <input
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                placeholder="Ej: Producción JJV"
                required
              />
            </label>
            <label className="cp-field">
              <span>Área asociada *</span>
              <input
                value={form.area_asociada}
                onChange={(e) => setForm({ ...form, area_asociada: e.target.value })}
                placeholder="Ej: Producción JJV"
                required
              />
            </label>
          </div>
          <div className="cp-grid-2">
            <label className="cp-field">
              <span>Descripción</span>
              <input
                value={form.descripcion}
                onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                placeholder="Alcance técnico y equipos cubiertos por este centro de costo"
              />
            </label>
            <label className="cp-field">
              <span>Estado</span>
              <select value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })}>
                <option value="Activo">Activo</option>
                <option value="Inactivo">Inactivo</option>
              </select>
            </label>
          </div>
          <div className="cp-actions">
            <button type="submit" className="cp-button cp-primary" disabled={saving}>
              {saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Crear centro de costo'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="cp-panel">Cargando centros de costo…</div>
      ) : (
        <div className="cp-layout">
          {/* Listado lateral */}
          <aside className="cp-panel cp-sidebar">
            <h3>Centros registrados ({centros.length})</h3>
            <div className="cp-vendor-list">
              {centros.map((cc) => {
                const m = metricsByCc[cc.id]
                const gastoTxt = m?.gastosPorMoneda?.length
                  ? m.gastosPorMoneda.map(([cur, val]) => formatMoney(val, cur)).join(' · ')
                  : 'Sin gastos clasificados'
                return (
                  <button
                    key={cc.id}
                    type="button"
                    className={`cp-vendor ${selectedId === cc.id ? 'cp-vendor-active' : ''}`}
                    onClick={() => setSelectedId(cc.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                      <strong>{cc.codigo} — {cc.nombre}</strong>
                      <span className={`cp-badge cp-badge-${badgeToneForStatus(cc.estado)}`}>{cc.estado}</span>
                    </div>
                    <small>Área: {cc.area_asociada}</small>
                    <small>{gastoTxt}</small>
                  </button>
                )
              })}
            </div>
          </aside>

          {/* Ficha detallada */}
          <main className="cp-main">
            {!selectedCc ? (
              <div className="cp-panel">Selecciona un centro de costo para ver su detalle.</div>
            ) : (
              <>
                <section className="cp-panel">
                  <div className="cp-header-line">
                    <div>
                      <span className="cp-badge cp-badge-info" style={{ marginBottom: '0.4rem' }}>
                        {selectedCc.codigo}
                      </span>
                      <h2>{selectedCc.nombre}</h2>
                      <p className="cp-muted">{selectedCc.descripcion || 'Sin descripción registrada.'}</p>
                    </div>
                    {isAdmin && (
                      <button type="button" className="cp-button cp-secondary cp-small" onClick={() => openEdit(selectedCc)}>
                        Editar centro
                      </button>
                    )}
                  </div>

                  <div className="cp-contact">
                    <span>Área asociada: <strong>{selectedCc.area_asociada}</strong></span>
                    <span>Estado: <strong className={`cp-status-pill ${selectedCc.estado === 'Activo' ? 'is-active' : 'is-inactive'}`}>{selectedCc.estado}</strong></span>
                  </div>

                  <div className="cp-stats">
                    <div>
                      <span>Gasto clasificado en facturas (neto ítems)</span>
                      <div className="cp-currency-stack">
                        {selectedMetrics?.gastosPorMoneda?.length ? (
                          selectedMetrics.gastosPorMoneda.map(([cur, val]) => (
                            <strong key={cur}>{formatMoney(val, cur)}</strong>
                          ))
                        ) : (
                          <strong>Sin registros</strong>
                        )}
                      </div>
                    </div>
                    <div>
                      <span>Facturas relacionadas</span>
                      <strong>{selectedMetrics?.relFacturas?.length || 0}</strong>
                    </div>
                    <div>
                      <span>Órdenes de compra asociadas</span>
                      <strong>{selectedMetrics?.relOcs?.length || 0}</strong>
                    </div>
                  </div>
                </section>

                <section className="cp-panel">
                  <div className="cp-tabs" style={{ marginBottom: '1rem' }}>
                    <button
                      type="button"
                      className={detailTab === 'gastos' ? 'on' : ''}
                      onClick={() => setDetailTab('gastos')}
                    >
                      Historial de gastos ({selectedMetrics?.items?.length || 0})
                    </button>
                    <button
                      type="button"
                      className={detailTab === 'facturas' ? 'on' : ''}
                      onClick={() => setDetailTab('facturas')}
                    >
                      Facturas relacionadas ({selectedMetrics?.relFacturas?.length || 0})
                    </button>
                    <button
                      type="button"
                      className={detailTab === 'oc' ? 'on' : ''}
                      onClick={() => setDetailTab('oc')}
                    >
                      Órdenes de compra ({selectedMetrics?.relOcs?.length || 0})
                    </button>
                  </div>

                  {detailTab === 'gastos' && (
                    selectedMetrics?.items?.length ? (
                      <div className="cp-table-wrap">
                        <table className="cp-table">
                          <thead>
                            <tr>
                              <th>Fecha</th>
                              <th>Documento</th>
                              <th>Proveedor</th>
                              <th>Ítem / Repuesto</th>
                              <th>Cantidad</th>
                              <th>Precio unit.</th>
                              <th>Subtotal</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedMetrics.items.map((it) => {
                              const fac = it.factura
                              const prov = fac ? proveedoresMap[fac.proveedor_id] : null
                              return (
                                <tr key={it.id}>
                                  <th>{formatDateCL(fac?.fecha_emision)}</th>
                                  <td>{fac ? `${fac.tipo_documento} ${fac.numero_documento}` : '—'}</td>
                                  <td>{prov?.razon_social || '—'}</td>
                                  <td className="cp-desc-col">
                                    <strong>{it.descripcion_normalizada || it.descripcion_original}</strong>
                                    {it.codigo_repuesto && <small>Cód: {it.codigo_repuesto}</small>}
                                  </td>
                                  <td>{it.cantidad} {it.unidad_medida}</td>
                                  <td>{formatMoney(it.precio_unitario, fac?.moneda || 'CLP')}</td>
                                  <td><strong>{formatMoney(it.subtotal, fac?.moneda || 'CLP')}</strong></td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="cp-muted">Aún no hay ítems de facturas clasificados en este centro de costo.</p>
                    )
                  )}

                  {detailTab === 'facturas' && (
                    selectedMetrics?.relFacturas?.length ? (
                      <div className="cp-table-wrap">
                        <table className="cp-table">
                          <thead>
                            <tr>
                              <th>Fecha</th>
                              <th>Tipo / Folio</th>
                              <th>Proveedor</th>
                              <th>Estado</th>
                              <th>Total factura</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedMetrics.relFacturas.map((f) => (
                              <tr key={f.id}>
                                <th>{formatDateCL(f.fecha_emision)}</th>
                                <td>{f.tipo_documento} {f.numero_documento}</td>
                                <td>{proveedoresMap[f.proveedor_id]?.razon_social || '—'}</td>
                                <td><span className={`cp-badge cp-badge-${badgeToneForStatus(f.estado_clasificacion)}`}>{f.estado_clasificacion}</span></td>
                                <td><strong>{formatMoney(f.valor_total, f.moneda)}</strong></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="cp-muted">No existen facturas asociadas a este centro de costo.</p>
                    )
                  )}

                  {detailTab === 'oc' && (
                    selectedMetrics?.relOcs?.length ? (
                      <div className="cp-table-wrap">
                        <table className="cp-table">
                          <thead>
                            <tr>
                              <th>Código OC</th>
                              <th>Fecha</th>
                              <th>Proveedor</th>
                              <th>Estado</th>
                              <th>Total OC</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedMetrics.relOcs.map((oc) => (
                              <tr key={oc.id}>
                                <th>{oc.codigo}</th>
                                <td>{formatDateCL(oc.fecha_emision)}</td>
                                <td>{proveedoresMap[oc.proveedor_id]?.razon_social || '—'}</td>
                                <td><span className={`cp-badge cp-badge-${badgeToneForStatus(oc.estado)}`}>{oc.estado}</span></td>
                                <td><strong>{formatMoney(oc.valor_total, oc.moneda)}</strong></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="cp-muted">No existen órdenes de compra asociadas a este centro de costo.</p>
                    )
                  )}
                </section>
              </>
            )}
          </main>
        </div>
      )}
    </div>
  )
}
