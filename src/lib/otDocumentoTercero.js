import {
  formatCodigoOt,
  getOtEquiposList,
  resolveOtEquipoDisplay,
} from '../services/ordenesTrabajoService.js'
import { formatTecnicos } from './tecnicos.js'

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatFechaCL(val, withTime = true) {
  if (!val) return '—'
  try {
    // Si viene como fecha YYYY-MM-DD sin hora, formatearla sin desfase horario
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
      const [y, m, d] = val.trim().split('-')
      return `${d}/${m}/${y}`
    }
    const d = new Date(val)
    if (isNaN(d.getTime())) return String(val)
    const fmt = new Intl.DateTimeFormat('es-CL', {
      timeZone: 'America/Santiago',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
    })
    return fmt.format(d)
  } catch {
    return String(val)
  }
}

/**
 * Construye el HTML imprimible / exportable a PDF del Documento Formal de Respaldo
 * para Órdenes de Trabajo con Necesidad de Servicio a Tercero — AGUACOL.
 */
export function buildOtDocumentoTerceroHtml(ot, equiposList = [], issuerName = '') {
  const codigo = formatCodigoOt(ot)
  const equiposAsignados = getOtEquiposList(ot, equiposList)
  const fallbackEq = resolveOtEquipoDisplay(ot, equiposList)
  const fechaEmision = formatFechaCL(ot?.fecha_reporte || new Date().toISOString(), true)
  const fechaRequerida = ot?.tercero_fecha_requerida
    ? formatFechaCL(ot.tercero_fecha_requerida, false)
    : 'A coordinar con Mantenimiento'
  const solicitante =
    ot?.solicitante_nombre || issuerName || 'Jefatura de Mantenimiento AGUACOL'
  const responsableInterno = ot?.tecnico ? formatTecnicos(ot.tecnico) : 'Coordinación Mantenimiento'
  const terceroNombre = ot?.tercero_nombre || 'Proveedor / Contratista Externo por confirmar'
  const terceroRut = ot?.tercero_rut || '—'
  const terceroContacto = ot?.tercero_contacto || '—'
  const tipoServicio = ot?.tercero_tipo_servicio || 'Servicio Técnico Externo'
  const prioridad = ot?.prioridad || 'Media'
  const estado = ot?.estado || 'Pendiente'
  const condicionLinea = ot?.condicion_linea || 'No especificada'
  const ubicacionSector = ot?.ubicacion || ot?.area || fallbackEq.ubicacionDisplay || 'Planta AGUACOL'
  const trabajo = ot?.trabajo || '—'
  const alcance = ot?.tercero_alcance || ''
  const solucion = ot?.solucion_definitiva || ''
  const pendiente = ot?.trabajo_pendiente || ''
  const esTercero = Boolean(ot?.es_servicio_tercero)
  const tituloDoc = esTercero
    ? 'ORDEN DE TRABAJO — SOLICITUD DE SERVICIO A TERCERO'
    : 'ORDEN DE TRABAJO DE MANTENIMIENTO'

  const equiposRowsHtml =
    equiposAsignados.length > 0
      ? equiposAsignados
          .map(
            (eq, idx) => `
          <tr>
            <td style="text-align:center;width:44px;">${idx + 1}</td>
            <td><code>${escapeHtml(eq.codigo || '—')}</code></td>
            <td><strong>${escapeHtml(eq.nombre || 'Equipo')}</strong>${idx === 0 && equiposAsignados.length > 1 ? ' <span class="tag-primary">Principal</span>' : ''}</td>
            <td>${escapeHtml(eq.area || eq.ubicacion || ubicacionSector)}</td>
          </tr>`
          )
          .join('')
      : `
          <tr>
            <td style="text-align:center;width:44px;">1</td>
            <td>—</td>
            <td><strong>${escapeHtml(fallbackEq.equipoNombre)}</strong></td>
            <td>${escapeHtml(ubicacionSector)}</td>
          </tr>`

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(codigo)} — Respaldo Servicio a Tercero AGUACOL</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #e2e8f0;
      font-size: 13px;
      line-height: 1.45;
    }
    .toolbar {
      max-width: 820px;
      margin: 0 auto 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      background: #091e3a;
      color: #f8fafc;
      padding: 12px 16px;
      border-radius: 12px;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.18);
    }
    .toolbar-info { font-size: 13px; font-weight: 600; }
    .toolbar-actions { display: flex; gap: 8px; }
    .btn {
      border: 0;
      border-radius: 8px;
      padding: 9px 15px;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-print { background: #0ea5e9; color: #fff; }
    .btn-close { background: rgba(255,255,255,0.14); color: #fff; }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 12px;
      padding: 28px 32px;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.12);
    }
    .doc-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 16px;
      border-bottom: 3px solid #091e3a;
      margin-bottom: 18px;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand-mark {
      width: 48px;
      height: 48px;
      border-radius: 10px;
      background: #091e3a;
      color: #38bdf8;
      font-weight: 800;
      font-size: 18px;
      display: flex;
      align-items: center;
      justify-content: center;
      letter-spacing: 0.04em;
    }
    .brand-kicker {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #0369a1;
    }
    .brand-title {
      margin: 2px 0 0;
      font-size: 16px;
      font-weight: 800;
      color: #091e3a;
    }
    .brand-sub { font-size: 11.5px; color: #475569; margin-top: 2px; }
    .ot-box {
      text-align: right;
      background: #f8fafc;
      border: 1.5px solid #cbd5e1;
      border-radius: 10px;
      padding: 10px 14px;
      min-width: 190px;
    }
    .ot-code { font-size: 18px; font-weight: 800; color: #091e3a; letter-spacing: 0.02em; }
    .ot-meta { font-size: 11.5px; color: #475569; margin-top: 3px; }
    .pills { display: flex; gap: 6px; justify-content: flex-end; margin-top: 6px; flex-wrap: wrap; }
    .pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      border: 1px solid #cbd5e1;
      background: #f1f5f9;
      color: #1e293b;
    }
    .pill-tercero { background: #fef3c7; border-color: #f59e0b; color: #92400e; }
    .pill-prio { background: #e0f2fe; border-color: #38bdf8; color: #0369a1; }
    .section { margin-bottom: 16px; }
    .section-title {
      font-size: 11.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #091e3a;
      background: #f1f5f9;
      border-left: 4px solid #0284c7;
      padding: 6px 10px;
      border-radius: 0 6px 6px 0;
      margin: 0 0 10px;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 14px;
    }
    .field {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 8px 10px;
      background: #fff;
    }
    .field-full { grid-column: 1 / -1; }
    .field-label {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.04em;
    }
    .field-value { font-size: 13px; font-weight: 600; color: #0f172a; margin-top: 2px; word-break: break-word; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; }
    th { background: #f8fafc; font-size: 11px; text-transform: uppercase; color: #334155; letter-spacing: 0.03em; }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.5px;
      background: #f1f5f9;
      padding: 1px 5px;
      border-radius: 4px;
    }
    .tag-primary {
      display: inline-block;
      margin-left: 6px;
      padding: 1px 6px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
      background: #e0f2fe;
      color: #0369a1;
    }
    .text-block {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 12px;
      background: #f8fafc;
      white-space: pre-wrap;
      min-height: 54px;
    }
    .notes-lines {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 12px;
      min-height: 76px;
    }
    .note-line {
      border-bottom: 1px dashed #cbd5e1;
      height: 22px;
    }
    .signatures {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 14px;
      margin-top: 22px;
    }
    .sig-box {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: 106px;
    }
    .sig-role { font-size: 11px; font-weight: 800; color: #091e3a; text-transform: uppercase; }
    .sig-line { border-top: 1px solid #64748b; margin-top: 42px; padding-top: 5px; font-size: 11px; color: #475569; }
    .doc-footer {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 10.5px;
      color: #64748b;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { box-shadow: none; border-radius: 0; padding: 0; max-width: none; }
    }
    @media (max-width: 640px) {
      body { padding: 10px; }
      .sheet { padding: 16px; }
      .doc-header { flex-direction: column; }
      .ot-box { text-align: left; width: 100%; }
      .pills { justify-content: flex-start; }
      .grid-2, .signatures { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="toolbar-info">Documento oficial de respaldo · ${escapeHtml(codigo)}</div>
    <div class="toolbar-actions">
      <button type="button" class="btn btn-print" onclick="window.print()">Imprimir / Guardar PDF</button>
      <button type="button" class="btn btn-close" onclick="window.close()">Cerrar</button>
    </div>
  </div>

  <main class="sheet">
    <header class="doc-header">
      <div class="brand">
        <div class="brand-mark">AG</div>
        <div>
          <div class="brand-kicker">AGUACOL · Área de Mantenimiento Industrial</div>
          <h1 class="brand-title">${escapeHtml(tituloDoc)}</h1>
          <div class="brand-sub">Respaldo formal de solicitud de trabajo emitido por Mantenimiento</div>
        </div>
      </div>
      <div class="ot-box">
        <div class="ot-code">${escapeHtml(codigo)}</div>
        <div class="ot-meta">Emisión: ${escapeHtml(fechaEmision)}</div>
        <div class="pills">
          ${esTercero ? '<span class="pill pill-tercero">Servicio a Tercero</span>' : ''}
          <span class="pill pill-prio">Prioridad: ${escapeHtml(prioridad)}</span>
          <span class="pill">${escapeHtml(estado)}</span>
        </div>
      </div>
    </header>

    <section class="section">
      <h2 class="section-title">1. Datos del Proveedor / Servicio Externo</h2>
      <div class="grid-2">
        <div class="field">
          <div class="field-label">Empresa / Contratista Tercero</div>
          <div class="field-value">${escapeHtml(terceroNombre)}</div>
        </div>
        <div class="field">
          <div class="field-label">RUT / Identificador</div>
          <div class="field-value">${escapeHtml(terceroRut)}</div>
        </div>
        <div class="field">
          <div class="field-label">Tipo de Servicio</div>
          <div class="field-value">${escapeHtml(tipoServicio)}</div>
        </div>
        <div class="field">
          <div class="field-label">Fecha Requerida / Programada</div>
          <div class="field-value">${escapeHtml(fechaRequerida)}</div>
        </div>
        <div class="field">
          <div class="field-label">Contacto Tercero</div>
          <div class="field-value">${escapeHtml(terceroContacto)}</div>
        </div>
        <div class="field">
          <div class="field-label">Coordinador / Responsable Mantenimiento</div>
          <div class="field-value">${escapeHtml(responsableInterno)}</div>
        </div>
      </div>
    </section>

    <section class="section">
      <h2 class="section-title">2. Equipos / Activos Asignados (${equiposAsignados.length || 1})</h2>
      <table>
        <thead>
          <tr>
            <th style="text-align:center;width:44px;">#</th>
            <th style="width:150px;">Código Activo</th>
            <th>Nombre del Equipo</th>
            <th>Área / Ubicación</th>
          </tr>
        </thead>
        <tbody>
          ${equiposRowsHtml}
        </tbody>
      </table>
    </section>

    <section class="section">
      <h2 class="section-title">3. Necesidad y Alcance del Servicio Solicitado</h2>
      <div class="grid-2" style="margin-bottom:8px;">
        <div class="field">
          <div class="field-label">Sector / Ubicación en Planta</div>
          <div class="field-value">${escapeHtml(ubicacionSector)}</div>
        </div>
        <div class="field">
          <div class="field-label">Condición Operativa de Línea</div>
          <div class="field-value">${escapeHtml(condicionLinea)}</div>
        </div>
      </div>
      <div class="field-label" style="margin-bottom:4px;">Descripción del Trabajo / Necesidad</div>
      <div class="text-block">${escapeHtml(trabajo)}</div>
      ${
        alcance
          ? `<div class="field-label" style="margin:10px 0 4px;">Alcance Técnico / Condiciones y Requisitos para el Tercero</div>
             <div class="text-block">${escapeHtml(alcance)}</div>`
          : ''
      }
    </section>

    <section class="section">
      <h2 class="section-title">4. Registro de Ejecución y Recepción en Terreno</h2>
      ${
        solucion
          ? `<div class="field-label" style="margin-bottom:4px;">Trabajo Realizado / Solución Registrada</div>
             <div class="text-block">${escapeHtml(solucion)}</div>
             ${pendiente ? `<div class="field-label" style="margin:8px 0 4px;">Observaciones / Pendientes</div><div class="text-block">${escapeHtml(pendiente)}</div>` : ''}`
          : `<div class="notes-lines">
               <div class="field-label" style="margin-bottom:4px;">Observaciones de ejecución, repuestos aportados por tercero y pruebas de entrega:</div>
               <div class="note-line"></div>
               <div class="note-line"></div>
               <div class="note-line"></div>
             </div>`
      }
    </section>

    <section class="signatures">
      <div class="sig-box">
        <div class="sig-role">Emitido por Mantenimiento</div>
        <div class="sig-line">
          <strong>${escapeHtml(solicitante)}</strong><br />
          AGUACOL · Fecha: ${escapeHtml(formatFechaCL(ot?.fecha_reporte || new Date().toISOString(), false))}
        </div>
      </div>
      <div class="sig-box">
        <div class="sig-role">Recibido / Ejecutado (Tercero)</div>
        <div class="sig-line">
          Nombre y Firma: _______________________<br />
          RUT / Fecha: __________________________
        </div>
      </div>
      <div class="sig-box">
        <div class="sig-role">Conformidad Técnica AGUACOL</div>
        <div class="sig-line">
          Nombre y Firma: _______________________<br />
          Fecha Recepción: ______________________
        </div>
      </div>
    </section>

    <footer class="doc-footer">
      <span>Sistema de Gestión de Mantenimiento AGUACOL — mantenimiento.aguacol.cl</span>
      <span>Documento de respaldo ${escapeHtml(codigo)}</span>
    </footer>
  </main>
</body>
</html>`
}

/**
 * Abre el documento oficial de respaldo en una ventana lista para Imprimir / Guardar PDF.
 * Si el navegador bloquea ventanas emergentes, descarga un archivo HTML imprimible automáticamente.
 */
export function openOtDocumentoTercero(ot, equiposList = [], issuerName = '') {
  if (!ot) return false
  const html = buildOtDocumentoTerceroHtml(ot, equiposList, issuerName)
  const codigo = formatCodigoOt(ot)

  try {
    const win = window.open('', '_blank', 'noopener,noreferrer')
    if (win) {
      win.document.open()
      win.document.write(html)
      win.document.close()
      return true
    }
  } catch {
    // Continuar con fallback de descarga directa
  }

  // Fallback seguro si el navegador bloqueó el popup (común en algunos celulares)
  try {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${codigo}-respaldo-tercero.html`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 10000)
    return true
  } catch {
    return false
  }
}
