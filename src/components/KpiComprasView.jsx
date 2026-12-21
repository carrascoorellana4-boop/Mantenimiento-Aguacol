import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { formatMoney, sumByCurrency, formatDateCL } from '../lib/comprasUtils'
import './ComprasProveedoresView.css'

/**
 * Panel real de Indicadores de Gestión de Compras — AGUACOL.
 * Regla obligatoria: 100% basado en registros reales de PostgreSQL.
 * Nunca se simulan ni proyectan métricas cuando no existen datos registrados.
 * Las monedas se mantienen siempre diferenciadas (sin mezclar CLP/USD/EUR).
 */
export default function KpiComprasView({ onNavigate }) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [yearFilter, setYearFilter] = useState('')

  const [centrosCosto, setCentrosCosto] = useState([])
  const [proveedores, setProveedores] = useState([])
  const [repuestos, setRepuestos] = useState([])
  const [facturas, setFacturas] = useState([])
  const [facturaItems, setFacturaItems] = useState([])
  const [solicitudes, setSolicitudes] = useState([])
  const [ordenesCompra, setOrdenesCompra] = useState([])
  const [comprasHist, setComprasHist] = useState([])

  const cargar = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [ccRes, pRes, rRes, fRes, fiRes, scRes, ocRes, chRes] = await Promise.all([
        supabase.from('centro_costo').select('id, codigo, nombre, estado').order('codigo', { ascending: true }),
        supabase.from('proveedor').select('id, razon_social, rut_identificador').order('razon_social', { ascending: true }),
        supabase.from('repuesto').select('id, codigo, nombre, unidad_medida'),
        supabase.from('factura_mantenimiento').select('id, fecha_emision, proveedor_id, moneda, valor_neto, valor_total, estado_clasificacion'),
        supabase.from('factura_mantenimiento_item').select('id, factura_id, repuesto_id, codigo_repuesto, descripcion_original, descripcion_normalizada, cantidad, precio_unitario, subtotal, centro_costo_id'),
        supabase.from('solicitud_compra').select('id, codigo, fecha_solicitud, estado'),
        supabase.from('orden_compra').select('id, codigo, fecha_emision, fecha_aprobacion, solicitud_compra_id, proveedor_id, centro_costo_id, moneda, valor_total, estado'),
        supabase.from('compra_repuesto').select('id, repuesto_id, proveedor_id, fecha_compra, cantidad, precio_unitario, moneda'),
      ])
      if (fRes.error) throw fRes.error
      setCentrosCosto(ccRes.data || [])
      setProveedores(pRes.data || [])
      setRepuestos(rRes.data || [])
      setFacturas(fRes.data || [])
      setFacturaItems(fiRes.data || [])
      setSolicitudes(scRes.data || [])
      setOrdenesCompra(ocRes.data || [])
      setComprasHist(chRes.data || [])
    } catch (err) {
      setError(err.message || 'No se pudieron cargar los indicadores reales de compras.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const yearsAvailable = useMemo(() => {
    const s = new Set()
    facturas.forEach((f) => { if (f.fecha_emision) s.add(String(f.fecha_emision).slice(0, 4)) })
    ordenesCompra.forEach((o) => { if (o.fecha_emision) s.add(String(o.fecha_emision).slice(0, 4)) })
    return Array.from(s).sort().reverse()
  }, [facturas, ordenesCompra])

  const filteredFacturas = useMemo(
    () => facturas.filter((f) => (!yearFilter ? true : String(f.fecha_emision || '').startsWith(yearFilter))),
    [facturas, yearFilter]
  )
  const filteredFacIds = useMemo(() => new Set(filteredFacturas.map((f) => f.id)), [filteredFacturas])
  const facById = useMemo(() => Object.fromEntries(filteredFacturas.map((f) => [f.id, f])), [filteredFacturas])
  const provById = useMemo(() => Object.fromEntries(proveedores.map((p) => [p.id, p])), [proveedores])
  const ccById = useMemo(() => Object.fromEntries(centrosCosto.map((c) => [c.id, c])), [centrosCosto])
  const repById = useMemo(() => Object.fromEntries(repuestos.map((r) => [r.id, r])), [repuestos])
  const scById = useMemo(() => Object.fromEntries(solicitudes.map((s) => [s.id, s])), [solicitudes])

  const filteredItems = useMemo(() => facturaItems.filter((it) => filteredFacIds.has(it.factura_id)), [facturaItems, filteredFacIds])

  // 1. Gasto total del período por moneda
  const gastoTotalPorMoneda = useMemo(
    () => sumByCurrency(filteredFacturas, (f) => f.valor_total, (f) => f.moneda),
    [filteredFacturas]
  )

  // 2. Facturas pendientes de clasificación
  const facturasPendientes = useMemo(
    () => filteredFacturas.filter((f) => f.estado_clasificacion === 'Pendiente de clasificación').length,
    [filteredFacturas]
  )

  // 3. Gasto por centro de costo (neto ítems, separado por moneda)
  const gastoPorCc = useMemo(() => {
    const map = {}
    for (const cc of centrosCosto) {
      map[cc.id] = { label: `${cc.codigo} — ${cc.nombre}`, byCurrency: {}, itemsCount: 0 }
    }
    map.__SIN_CC__ = { label: 'Sin clasificar (Pendiente)', byCurrency: {}, itemsCount: 0 }
    for (const it of filteredItems) {
      const f = facById[it.factura_id]
      if (!f) continue
      const key = it.centro_costo_id && map[it.centro_costo_id] ? it.centro_costo_id : '__SIN_CC__'
      const cur = f.moneda || 'CLP'
      map[key].byCurrency[cur] = (map[key].byCurrency[cur] || 0) + (Number(it.subtotal) || 0)
      map[key].itemsCount += 1
    }
    return Object.values(map).filter((row) => row.itemsCount > 0 || row.label.startsWith('CC-'))
  }, [centrosCosto, filteredItems, facById])

  const maxClpCc = useMemo(
    () => Math.max(1, ...gastoPorCc.map((r) => r.byCurrency.CLP || 0)),
    [gastoPorCc]
  )

  // 4. Gasto mensual
  const gastoMensual = useMemo(() => {
    const m = {}
    for (const f of filteredFacturas) {
      const ym = String(f.fecha_emision || '').slice(0, 7) || 'Sin fecha'
      if (!m[ym]) m[ym] = { ym, count: 0, byCurrency: {} }
      m[ym].count += 1
      const cur = f.moneda || 'CLP'
      m[ym].byCurrency[cur] = (m[ym].byCurrency[cur] || 0) + (Number(f.valor_total) || 0)
    }
    return Object.values(m).sort((a, b) => b.ym.localeCompare(a.ym))
  }, [filteredFacturas])

  // 5. Top proveedores
  const topProveedores = useMemo(() => {
    const m = {}
    for (const f of filteredFacturas) {
      const id = f.proveedor_id
      if (!m[id]) m[id] = { nombre: provById[id]?.razon_social || 'Proveedor', count: 0, byCurrency: {} }
      m[id].count += 1
      const cur = f.moneda || 'CLP'
      m[id].byCurrency[cur] = (m[id].byCurrency[cur] || 0) + (Number(f.valor_total) || 0)
    }
    return Object.values(m)
      .sort((a, b) => (b.byCurrency.CLP || 0) - (a.byCurrency.CLP || 0) || b.count - a.count)
      .slice(0, 8)
  }, [filteredFacturas, provById])

  // 6. Repuestos más comprados y variación real de precios
  const { repuestosTop, variacionesPrecio } = useMemo(() => {
    const freq = {}
    const histMap = {}
    const pushHist = (key, label, fecha, precio, moneda, qty) => {
      if (!freq[key]) freq[key] = { label, compras: 0, cantidad: 0 }
      freq[key].compras += 1
      freq[key].cantidad += Number(qty) || 0
      const hk = `${key}__${moneda}`
      if (!histMap[hk]) histMap[hk] = { label, moneda, points: [] }
      histMap[hk].points.push({ fecha, precio: Number(precio) || 0 })
    }
    for (const it of filteredItems) {
      const f = facById[it.factura_id]
      if (!f) continue
      const rep = it.repuesto_id ? repById[it.repuesto_id] : null
      const key = it.repuesto_id || it.codigo_repuesto || it.descripcion_normalizada || it.descripcion_original
      const label = rep ? `${rep.codigo} — ${rep.nombre}` : (it.descripcion_normalizada || it.descripcion_original)
      pushHist(key, label, f.fecha_emision, it.precio_unitario, f.moneda || 'CLP', it.cantidad)
    }
    for (const c of comprasHist) {
      if (yearFilter && !String(c.fecha_compra || '').startsWith(yearFilter)) continue
      const rep = repById[c.repuesto_id]
      if (!rep) continue
      pushHist(rep.id, `${rep.codigo} — ${rep.nombre}`, c.fecha_compra, c.precio_unitario, c.moneda || 'CLP', c.cantidad)
    }
    const top = Object.values(freq).sort((a, b) => b.compras - a.compras || b.cantidad - a.cantidad).slice(0, 8)
    const vars = []
    for (const h of Object.values(histMap)) {
      if (h.points.length < 2) continue
      const sorted = [...h.points].sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || '')))
      const first = sorted[0]
      const last = sorted[sorted.length - 1]
      const pct = first.precio > 0 ? ((last.precio - first.precio) / first.precio) * 100 : null
      vars.push({
        label: h.label,
        moneda: h.moneda,
        firstFecha: first.fecha,
        firstPrecio: first.precio,
        lastFecha: last.fecha,
        lastPrecio: last.precio,
        pct,
        registros: sorted.length,
      })
    }
    return { repuestosTop: top, variacionesPrecio: vars.slice(0, 8) }
  }, [filteredItems, facById, repById, comprasHist, yearFilter])

  // 7. Estado solicitudes, OC y tiempo real de atención (SC -> OC)
  const scPendientes = useMemo(
    () => solicitudes.filter((s) => ['Borrador', 'Pendiente de cotización', 'En cotización', 'Pendiente de aprobación'].includes(s.estado)).length,
    [solicitudes]
  )
  const ocActivas = useMemo(
    () => ordenesCompra.filter((o) => !['Cerrada', 'Cancelada'].includes(o.estado)).length,
    [ordenesCompra]
  )
  const tiempoAtencionDias = useMemo(() => {
    const diffs = []
    for (const oc of ordenesCompra) {
      if (!oc.solicitud_compra_id || !oc.fecha_emision) continue
      const sc = scById[oc.solicitud_compra_id]
      if (!sc?.fecha_solicitud) continue
      const d1 = new Date(`${sc.fecha_solicitud}T00:00:00`)
      const d2 = new Date(`${oc.fecha_emision}T00:00:00`)
      const days = Math.round((d2 - d1) / (1000 * 60 * 60 * 24))
      if (Number.isFinite(days) && days >= 0) diffs.push(days)
    }
    if (diffs.length === 0) return null
    return { avg: (diffs.reduce((a, b) => a + b, 0) / diffs.length).toFixed(1), n: diffs.length }
  }, [ordenesCompra, scById])

  return (
    <div className="cp-root">
      <div className="cp-heading">
        <div>
          <h1>Indicadores de Gestión de Compras</h1>
          <p>
            Métricas calculadas exclusivamente a partir de registros reales del ERP (sin simulaciones ni promedios de monedas distintas).
          </p>
        </div>
        <div className="cp-actions">
          <select className="cp-input" style={{ width: 'auto', margin: 0 }} value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
            <option value="">Todos los períodos</option>
            {yearsAvailable.map((y) => <option key={y} value={y}>Año {y}</option>)}
          </select>
          {onNavigate && (
            <button type="button" className="cp-button cp-secondary" onClick={() => onNavigate('facturas-mantenimiento')}>
              Ir a Facturas
            </button>
          )}
        </div>
      </div>

      {error && <div className="cp-alert cp-alert-error">{error}</div>}

      {loading ? (
        <div className="cp-panel">Calculando indicadores reales de compras…</div>
      ) : (
        <>
          <div className="cp-kpi-grid">
            <div className="cp-kpi-card">
              <span>Gasto total facturado (moneda real)</span>
              {gastoTotalPorMoneda.length ? (
                gastoTotalPorMoneda.map(([cur, val]) => <strong key={cur}>{formatMoney(val, cur)}</strong>)
              ) : (
                <strong>Sin datos</strong>
              )}
              <small>{filteredFacturas.length} factura(s) registrada(s)</small>
            </div>
            <div className="cp-kpi-card">
              <span>Facturas pendientes de clasificación</span>
              <strong style={{ color: facturasPendientes > 0 ? '#fcd34d' : '#6ee7b7' }}>{facturasPendientes}</strong>
              <small>
                {filteredFacturas.length > 0
                  ? `${Math.round(((filteredFacturas.length - facturasPendientes) / filteredFacturas.length) * 100)}% avanzadas`
                  : 'Sin facturas registradas'}
              </small>
            </div>
            <div className="cp-kpi-card">
              <span>Solicitudes / OC activas</span>
              <strong>{scPendientes} SC · {ocActivas} OC</strong>
              <small>Total histórico: {solicitudes.length} SC · {ordenesCompra.length} OC</small>
            </div>
            <div className="cp-kpi-card">
              <span>Tiempo atención (Solicitud → OC)</span>
              <strong>{tiempoAtencionDias ? `${tiempoAtencionDias.avg} días` : 'Sin datos'}</strong>
              <small>{tiempoAtencionDias ? `Calculado en ${tiempoAtencionDias.n} ciclo(s) real(es)` : 'Requiere OC vinculada a solicitud'}</small>
            </div>
          </div>

          <div className="cp-grid-2" style={{ marginBottom: '1rem' }}>
            {/* Gasto por Centro de Costo */}
            <section className="cp-panel">
              <h3>Gasto clasificado por centro de costo (neto ítems)</h3>
              {gastoPorCc.length === 0 ? (
                <p className="cp-muted">Sin ítems de facturas registrados todavía.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                  {gastoPorCc.map((row) => {
                    const clp = row.byCurrency.CLP || 0
                    const pct = clp > 0 ? Math.max(4, Math.round((clp / maxClpCc) * 100)) : 0
                    const currenciesTxt = Object.entries(row.byCurrency).map(([c, v]) => formatMoney(v, c)).join(' · ')
                    return (
                      <div key={row.label} className="cp-bar-row">
                        <strong>{row.label}</strong>
                        <div className="cp-bar-track">
                          <div className="cp-bar-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>
                          {currenciesTxt || 'Sin registros'}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            {/* Gasto Mensual */}
            <section className="cp-panel">
              <h3>Evolución mensual de facturación</h3>
              {gastoMensual.length === 0 ? (
                <p className="cp-muted">Aún no existen facturas registradas para construir la serie mensual.</p>
              ) : (
                <div className="cp-table-wrap">
                  <table className="cp-table">
                    <thead>
                      <tr>
                        <th>Mes</th>
                        <th>Facturas</th>
                        <th>Monto real por moneda</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gastoMensual.map((m) => (
                        <tr key={m.ym}>
                          <th>{m.ym}</th>
                          <td>{m.count}</td>
                          <td>
                            <strong>
                              {Object.entries(m.byCurrency).map(([c, v]) => formatMoney(v, c)).join(' · ')}
                            </strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <div className="cp-grid-2" style={{ marginBottom: '1rem' }}>
            {/* Top Proveedores */}
            <section className="cp-panel">
              <h3>Principales proveedores (facturación real)</h3>
              {topProveedores.length === 0 ? (
                <p className="cp-muted">Sin facturas registradas todavía.</p>
              ) : (
                <div className="cp-table-wrap">
                  <table className="cp-table">
                    <thead>
                      <tr>
                        <th>Proveedor</th>
                        <th>Docs</th>
                        <th>Total real</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topProveedores.map((p, idx) => (
                        <tr key={idx}>
                          <th>{p.nombre}</th>
                          <td>{p.count}</td>
                          <td><strong>{Object.entries(p.byCurrency).map(([c, v]) => formatMoney(v, c)).join(' · ')}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Repuestos más comprados */}
            <section className="cp-panel">
              <h3>Repuestos más comprados</h3>
              {repuestosTop.length === 0 ? (
                <p className="cp-muted">Sin compras o ítems de facturas registrados todavía.</p>
              ) : (
                <div className="cp-table-wrap">
                  <table className="cp-table">
                    <thead>
                      <tr>
                        <th>Repuesto / Descripción</th>
                        <th>Eventos</th>
                        <th>Cantidad acum.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {repuestosTop.map((r, idx) => (
                        <tr key={idx}>
                          <th className="cp-desc-col">{r.label}</th>
                          <td>{r.compras}</td>
                          <td><strong>{r.cantidad}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Variación real de precios por repuesto */}
          <section className="cp-panel">
            <h3>Variación real de precios por repuesto (sin promedios)</h3>
            {variacionesPrecio.length === 0 ? (
              <p className="cp-muted">Se mostrarán variaciones reales cuando existan al menos 2 registros de compra/factura para un mismo repuesto en la misma moneda.</p>
            ) : (
              <div className="cp-table-wrap">
                <table className="cp-table">
                  <thead>
                    <tr>
                      <th>Repuesto</th>
                      <th>Registros</th>
                      <th>Primer precio real</th>
                      <th>Último precio real</th>
                      <th>Variación %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {variacionesPrecio.map((v, idx) => (
                      <tr key={idx}>
                        <th className="cp-desc-col">{v.label}</th>
                        <td>{v.registros}</td>
                        <td>{formatMoney(v.firstPrecio, v.moneda)} <small>{formatDateCL(v.firstFecha)}</small></td>
                        <td><strong>{formatMoney(v.lastPrecio, v.moneda)}</strong> <small>{formatDateCL(v.lastFecha)}</small></td>
                        <td>
                          {v.pct != null ? (
                            <span className={`cp-badge ${v.pct > 0 ? 'cp-badge-warn' : v.pct < 0 ? 'cp-badge-ok' : 'cp-badge-info'}`}>
                              {v.pct > 0 ? '+' : ''}{v.pct.toFixed(1)}%
                            </span>
                          ) : '—'}
                        </td>
                      </tr>
                    ))}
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
