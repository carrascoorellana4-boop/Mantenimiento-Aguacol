import {
  formatCodigoOt,
  getOtEquiposList,
  resolveOtEquipoDisplay,
  fetchAdjuntosDeOt,
  formatBytesLegible,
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

export function isAdjuntoPdf(adj) {
  if (!adj) return false
  const mime = String(adj.tipo_mime || '').toLowerCase()
  const name = String(adj.nombre_archivo || '').toLowerCase()
  return mime === 'application/pdf' || name.endsWith('.pdf')
}

export function isAdjuntoImagen(adj) {
  if (!adj) return false
  const mime = String(adj.tipo_mime || '').toLowerCase()
  const name = String(adj.nombre_archivo || '').toLowerCase()
  return (
    mime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif)$/i.test(name)
  )
}

function dataUrlToUint8Array(dataUrl) {
  const str = String(dataUrl || '')
  const b64 = str.includes(',') ? str.split(',')[1] : str
  const binary = globalThis.atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function getImageDimensions(dataUrl) {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve({ width: 1200, height: 900 })
      return
    }
    const img = new Image()
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width || 1200,
        height: img.naturalHeight || img.height || 900,
      })
    }
    img.onerror = () => resolve({ width: 1200, height: 900 })
    img.src = dataUrl
  })
}

function resolveDocModel(ot, equiposList = [], issuerName = '', adjuntos = []) {
  const codigo = formatCodigoOt(ot)
  const equiposAsignados = getOtEquiposList(ot, equiposList)
  const fallbackEq = resolveOtEquipoDisplay(ot, equiposList)
  const fechaEmision = formatFechaCL(ot?.fecha_reporte || new Date().toISOString(), true)
  const fechaEmisionCorta = formatFechaCL(ot?.fecha_reporte || new Date().toISOString(), false)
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

  const vbAprobado = Boolean(ot?.tercero_vb_aprobado)
  const vbFecha = ot?.tercero_vb_fecha ? formatFechaCL(ot.tercero_vb_fecha, true) : ''
  const vbFirmante = ot?.tercero_vb_usuario_nombre || 'Álvaro Carrasco'
  const vbEmail = ot?.tercero_vb_usuario_email || 'acarrasco@aguacol.cl'
  const vbCodigo = ot?.tercero_vb_codigo || ''
  const vbObservacion = ot?.tercero_vb_observacion || ''

  const equiposTabla =
    equiposAsignados.length > 0
      ? equiposAsignados
      : [
          {
            codigo: '—',
            nombre: fallbackEq.equipoNombre,
            area: ubicacionSector,
          },
        ]

  const adjuntosNorm = Array.isArray(adjuntos) ? adjuntos.filter(Boolean) : []

  return {
    codigo,
    equiposTabla,
    fechaEmision,
    fechaEmisionCorta,
    fechaRequerida,
    solicitante,
    responsableInterno,
    terceroNombre,
    terceroRut,
    terceroContacto,
    tipoServicio,
    prioridad,
    estado,
    condicionLinea,
    ubicacionSector,
    trabajo,
    alcance,
    solucion,
    pendiente,
    esTercero,
    vbAprobado,
    vbFecha,
    vbFirmante,
    vbEmail,
    vbCodigo,
    vbObservacion,
    adjuntos: adjuntosNorm,
  }
}

/**
 * Genera el PDF binario final (Uint8Array) de la OT de Servicio a Tercero:
 *  - Portada oficial AGUACOL con N° OT, proveedor, equipos, trabajo, reparación, timbre VB° y firmas
 *  - Tabla índice de archivos adjuntos (si existen)
 *  - Páginas de Anexo Fotográfico por cada imagen adjunta (JPG/PNG/WEBP)
 *  - Fusión real de todas las páginas de cada archivo PDF adjunto mediante pdf-lib
 *
 * @returns {Promise<{ filename: string, pdfBytes: Uint8Array, pageCount: number, mergedPdfCount: number, embeddedImageCount: number }>}
 */
export async function generateOtTerceroPdfBytes(ot, equiposList = [], issuerName = '', adjuntos = []) {
  const { jsPDF } = await import('jspdf')
  const m = resolveDocModel(ot, equiposList, issuerName, adjuntos)

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  })

  const pageWidth = doc.internal.pageSize.getWidth() // 210
  const pageHeight = doc.internal.pageSize.getHeight() // 297
  const margin = 14
  const contentW = pageWidth - margin * 2
  const bottomLimit = pageHeight - 20
  let y = 0

  const ensureSpace = (neededMm) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage()
      y = 16
    }
  }

  // ---- 1. CABECERA CORPORATIVA AGUACOL ----
  doc.setFillColor(9, 30, 58)
  doc.rect(0, 0, pageWidth, 34, 'F')

  doc.setFillColor(14, 165, 233)
  doc.roundedRect(margin, 7, 15, 15, 3, 3, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('AG', margin + 7.5, 16.5, { align: 'center' })

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(125, 211, 252)
  doc.text('AGUACOL · ÁREA DE MANTENIMIENTO INDUSTRIAL', margin + 19, 11.5)

  doc.setFontSize(13)
  doc.setTextColor(255, 255, 255)
  doc.text(
    m.esTercero ? 'ORDEN DE TRABAJO — SERVICIO A TERCERO' : 'ORDEN DE TRABAJO DE MANTENIMIENTO',
    margin + 19,
    18
  )

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.2)
  doc.setTextColor(203, 213, 225)
  doc.text('Documento oficial de respaldo y conformidad de servicio', margin + 19, 23.5)

  const otBoxW = 54
  const otBoxX = pageWidth - margin - otBoxW
  doc.setFillColor(248, 250, 252)
  doc.roundedRect(otBoxX, 6, otBoxW, 22, 2.5, 2.5, 'F')
  doc.setTextColor(100, 116, 139)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.2)
  doc.text('N° ORDEN DE TRABAJO', otBoxX + otBoxW / 2, 10.5, { align: 'center' })

  doc.setTextColor(9, 30, 58)
  doc.setFontSize(13.5)
  doc.text(m.codigo, otBoxX + otBoxW / 2, 17, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(71, 85, 105)
  doc.text(`Emisión: ${m.fechaEmision}`, otBoxX + otBoxW / 2, 22.2, { align: 'center' })
  doc.text(`Estado: ${m.estado} · Prioridad: ${m.prioridad}`, otBoxX + otBoxW / 2, 26, { align: 'center' })

  y = 40

  const drawSectionTitle = (title) => {
    ensureSpace(12)
    doc.setFillColor(241, 245, 249)
    doc.rect(margin, y, contentW, 7, 'F')
    doc.setFillColor(2, 132, 199)
    doc.rect(margin, y, 2.4, 7, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(9, 30, 58)
    doc.text(title.toUpperCase(), margin + 5, y + 4.8)
    y += 9.5
  }

  const drawFieldRow = (leftLabel, leftVal, rightLabel, rightVal) => {
    const colW = (contentW - 4) / 2
    const lLines = doc.splitTextToSize(String(leftVal || '—'), colW - 6)
    const rLines = doc.splitTextToSize(String(rightVal || '—'), colW - 6)
    const boxH = Math.max(lLines.length, rLines.length) * 4.2 + 7.5
    ensureSpace(boxH + 2)

    doc.setDrawColor(226, 232, 240)
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(margin, y, colW, boxH, 1.8, 1.8, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    doc.setTextColor(100, 116, 139)
    doc.text(leftLabel.toUpperCase(), margin + 3, y + 4)
    doc.setFontSize(9)
    doc.setTextColor(15, 23, 42)
    doc.text(lLines, margin + 3, y + 8.5)

    const rx = margin + colW + 4
    doc.roundedRect(rx, y, colW, boxH, 1.8, 1.8, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    doc.setTextColor(100, 116, 139)
    doc.text(rightLabel.toUpperCase(), rx + 3, y + 4)
    doc.setFontSize(9)
    doc.setTextColor(15, 23, 42)
    doc.text(rLines, rx + 3, y + 8.5)

    y += boxH + 2.5
  }

  // ---- 2. DATOS DEL PROVEEDOR / TERCERO ----
  drawSectionTitle('1. Datos del Proveedor / Servicio Externo')
  drawFieldRow('Empresa / Contratista Tercero', m.terceroNombre, 'RUT / Identificador', m.terceroRut)
  drawFieldRow('Tipo de Servicio', m.tipoServicio, 'Fecha Requerida / Programada', m.fechaRequerida)
  drawFieldRow('Contacto Tercero', m.terceroContacto, 'Coordinador Mantenimiento', m.responsableInterno)

  y += 2

  // ---- 3. EQUIPOS ASIGNADOS ----
  drawSectionTitle(`2. Equipos / Activos Asignados (${m.equiposTabla.length})`)
  const colIdxW = 10
  const colCodW = 42
  const colNomW = 72
  const colAreaW = contentW - colIdxW - colCodW - colNomW

  ensureSpace(10)
  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(203, 213, 225)
  doc.rect(margin, y, contentW, 6.8, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.setTextColor(51, 65, 85)
  doc.text('#', margin + 3.5, y + 4.6)
  doc.text('CÓDIGO', margin + colIdxW + 2, y + 4.6)
  doc.text('EQUIPO', margin + colIdxW + colCodW + 2, y + 4.6)
  doc.text('ÁREA / UBICACIÓN', margin + colIdxW + colCodW + colNomW + 2, y + 4.6)
  y += 6.8

  m.equiposTabla.forEach((eq, idx) => {
    const codLines = doc.splitTextToSize(String(eq.codigo || '—'), colCodW - 4)
    const nomLabel = idx === 0 && m.equiposTabla.length > 1 ? `${eq.nombre} (Principal)` : eq.nombre
    const nomLines = doc.splitTextToSize(String(nomLabel || 'Equipo'), colNomW - 4)
    const areaLines = doc.splitTextToSize(String(eq.area || eq.ubicacion || m.ubicacionSector), colAreaW - 4)
    const rowH = Math.max(codLines.length, nomLines.length, areaLines.length) * 4 + 3.5
    ensureSpace(rowH + 1)

    doc.setDrawColor(203, 213, 225)
    doc.setFillColor(idx % 2 === 0 ? 255 : 249, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252)
    doc.rect(margin, y, contentW, rowH, 'FD')

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.3)
    doc.setTextColor(15, 23, 42)
    doc.text(String(idx + 1), margin + 3.5, y + 4.5)
    doc.setFont('courier', 'normal')
    doc.setFontSize(7.8)
    doc.text(codLines, margin + colIdxW + 2, y + 4.5)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.3)
    doc.text(nomLines, margin + colIdxW + colCodW + 2, y + 4.5)
    doc.setFont('helvetica', 'normal')
    doc.text(areaLines, margin + colIdxW + colCodW + colNomW + 2, y + 4.5)
    y += rowH
  })

  y += 4

  // ---- 4. DESCRIPCIÓN Y ALCANCE ----
  drawSectionTitle('3. Descripción de la Necesidad y Alcance')
  drawFieldRow('Sector / Ubicación en Planta', m.ubicacionSector, 'Condición Operativa de Línea', m.condicionLinea)

  const drawTextBlock = (label, text, minH = 15) => {
    const lines = doc.splitTextToSize(String(text || '—'), contentW - 8)
    const boxH = Math.max(minH, lines.length * 4.3 + 7)
    ensureSpace(boxH + 5)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(71, 85, 105)
    doc.text(label.toUpperCase(), margin, y + 3)
    y += 4.5
    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(203, 213, 225)
    doc.roundedRect(margin, y, contentW, boxH, 1.8, 1.8, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(15, 23, 42)
    doc.text(lines, margin + 4, y + 5.2)
    y += boxH + 3.5
  }

  drawTextBlock('Trabajo / Necesidad Solicitada', m.trabajo, 16)
  if (m.alcance) {
    drawTextBlock('Alcance Técnico / Condiciones de Ejecución', m.alcance, 13)
  }

  // ---- 5. REGISTRO DE REPARACIÓN / EJECUCIÓN ----
  drawSectionTitle('4. Registro de Reparación y Recepción')
  if (m.solucion) {
    drawTextBlock('Reparación / Solución Ejecutada', m.solucion, 15)
    if (m.pendiente) {
      drawTextBlock('Observaciones / Seguimiento Pendiente', m.pendiente, 11)
    }
  } else {
    ensureSpace(22)
    doc.setDrawColor(203, 213, 225)
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(margin, y, contentW, 20, 1.8, 1.8, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.8)
    doc.setTextColor(100, 116, 139)
    doc.text('Observaciones de ejecución en terreno, repuestos aportados y pruebas de conformidad:', margin + 3.5, y + 4.5)
    doc.setDrawColor(226, 232, 240)
    doc.line(margin + 3.5, y + 10.5, pageWidth - margin - 3.5, y + 10.5)
    doc.line(margin + 3.5, y + 16, pageWidth - margin - 3.5, y + 16)
    y += 23
  }

  // ---- 6. TIMBRE VB° DE REPARACIÓN Y FIRMAS ----
  ensureSpace(64)
  drawSectionTitle('5. Visto Bueno (V°B°) de Reparación y Firmas de Respaldo')

  if (m.vbAprobado) {
    const vbBoxH = m.vbObservacion ? 32 : 26
    ensureSpace(vbBoxH + 34)

    doc.setFillColor(236, 253, 245)
    doc.setDrawColor(5, 150, 105)
    doc.setLineWidth(0.7)
    doc.roundedRect(margin, y, contentW, vbBoxH, 2.5, 2.5, 'FD')

    const stampW = 54
    const stampH = 20
    doc.setFillColor(255, 255, 255)
    doc.setDrawColor(4, 120, 87)
    doc.setLineWidth(0.9)
    doc.roundedRect(margin + 4, y + 3, stampW, stampH, 2, 2, 'FD')
    doc.setLineWidth(0.3)
    doc.roundedRect(margin + 5.2, y + 4.2, stampW - 2.4, stampH - 2.4, 1.3, 1.3, 'S')

    doc.setTextColor(4, 120, 87)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10.5)
    doc.text('V°B° APROBADO', margin + 4 + stampW / 2, y + 10, { align: 'center' })
    doc.setFontSize(7.2)
    doc.text('REPARACIÓN CONFORME', margin + 4 + stampW / 2, y + 14.5, { align: 'center' })
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.6)
    doc.text('AGUACOL · MANTENIMIENTO', margin + 4 + stampW / 2, y + 18.8, { align: 'center' })

    const infoX = margin + stampW + 10
    doc.setTextColor(6, 95, 70)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.text(`Aprobado por: ${m.vbFirmante}`, infoX, y + 8)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.2)
    doc.setTextColor(15, 23, 42)
    doc.text(`Cargo / Cuenta: Jefatura de Mantenimiento (${m.vbEmail})`, infoX, y + 13)
    doc.text(`Fecha y hora timbre: ${m.vbFecha}`, infoX, y + 17.8)
    doc.setFont('courier', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(4, 120, 87)
    doc.text(`Código de verificación: ${m.vbCodigo}`, infoX, y + 22.5)

    if (m.vbObservacion) {
      doc.setFont('helvetica', 'italic')
      doc.setFontSize(8)
      doc.setTextColor(30, 41, 59)
      const obsLines = doc.splitTextToSize(`Obs. VB°: ${m.vbObservacion}`, contentW - 10)
      doc.text(obsLines.slice(0, 2), margin + 4, y + 28)
    }

    doc.setLineWidth(0.2)
    y += vbBoxH + 5
  } else {
    ensureSpace(16)
    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(148, 163, 184)
    doc.roundedRect(margin, y, contentW, 13, 2, 2, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.3)
    doc.setTextColor(100, 116, 139)
    doc.text(
      'TIMBRE V°B° DE REPARACIÓN: PENDIENTE DE APROBACIÓN POR JEFATURA DE MANTENIMIENTO (AGUACOL)',
      margin + contentW / 2,
      y + 7.8,
      { align: 'center' }
    )
    y += 17
  }

  // 3 Casillas de firma
  ensureSpace(32)
  const sigGap = 4
  const sigW = (contentW - sigGap * 2) / 3
  const sigH = 28
  const sigItems = [
    {
      role: 'EMITIDO POR MANTENIMIENTO',
      line1: m.solicitante,
      line2: `AGUACOL · ${m.fechaEmisionCorta}`,
    },
    {
      role: 'EJECUTADO POR TERCERO',
      line1: 'Nombre y Firma:',
      line2: 'RUT / Fecha:',
    },
    {
      role: 'CONFORMIDAD TÉCNICA (VB°)',
      line1: m.vbAprobado ? `${m.vbFirmante} (Timbre Digital)` : 'Nombre y Firma:',
      line2: m.vbAprobado ? `Aprobado: ${m.vbFecha}` : 'Fecha Recepción:',
    },
  ]

  sigItems.forEach((s, idx) => {
    const sx = margin + idx * (sigW + sigGap)
    doc.setDrawColor(203, 213, 225)
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(sx, y, sigW, sigH, 1.8, 1.8, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.8)
    doc.setTextColor(9, 30, 58)
    doc.text(s.role, sx + 2.5, y + 4.5)

    doc.setDrawColor(148, 163, 184)
    doc.line(sx + 3, y + 18, sx + sigW - 3, y + 18)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.2)
    doc.setTextColor(30, 41, 59)
    doc.text(doc.splitTextToSize(s.line1, sigW - 5)[0] || '', sx + 3, y + 22)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.8)
    doc.setTextColor(100, 116, 139)
    doc.text(doc.splitTextToSize(s.line2, sigW - 5)[0] || '', sx + 3, y + 25.6)
  })
  y += sigH + 5

  // ---- 7. ÍNDICE DE ARCHIVOS ADJUNTOS (SI EXISTEN) ----
  if (m.adjuntos.length > 0) {
    drawSectionTitle(`6. Archivos Adjuntos / Anexos (${m.adjuntos.length})`)
    const aColIdx = 10
    const aColNom = 90
    const aColTipo = 28
    const aColTam = 24

    ensureSpace(10)
    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(203, 213, 225)
    doc.rect(margin, y, contentW, 6.5, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.2)
    doc.setTextColor(51, 65, 85)
    doc.text('#', margin + 3.5, y + 4.3)
    doc.text('ARCHIVO', margin + aColIdx + 2, y + 4.3)
    doc.text('TIPO', margin + aColIdx + aColNom + 2, y + 4.3)
    doc.text('TAMAÑO', margin + aColIdx + aColNom + aColTipo + 2, y + 4.3)
    doc.text('EN PDF', margin + aColIdx + aColNom + aColTipo + aColTam + 2, y + 4.3)
    y += 6.5

    m.adjuntos.forEach((adj, idx) => {
      const esImg = isAdjuntoImagen(adj)
      const esPdf = isAdjuntoPdf(adj)
      const tipoLabel = esPdf ? 'PDF' : esImg ? 'Imagen' : 'Archivo'
      const estadoPdf = esPdf
        ? 'Anexado'
        : esImg
          ? 'Anexo foto'
          : 'Solo ERP'
      const nomLines = doc.splitTextToSize(String(adj.nombre_archivo || 'archivo'), aColNom - 4)
      const rowH = Math.max(1, nomLines.length) * 4 + 3.2
      ensureSpace(rowH + 1)

      doc.setDrawColor(203, 213, 225)
      doc.setFillColor(idx % 2 === 0 ? 255 : 249, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252)
      doc.rect(margin, y, contentW, rowH, 'FD')
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(15, 23, 42)
      doc.text(String(idx + 1), margin + 3.5, y + 4.3)
      doc.setFont('helvetica', 'bold')
      doc.text(nomLines, margin + aColIdx + 2, y + 4.3)
      doc.setFont('helvetica', 'normal')
      doc.text(tipoLabel, margin + aColIdx + aColNom + 2, y + 4.3)
      doc.text(formatBytesLegible(adj.tamano_bytes), margin + aColIdx + aColNom + aColTipo + 2, y + 4.3)
      doc.text(estadoPdf, margin + aColIdx + aColNom + aColTipo + aColTam + 2, y + 4.3)
      y += rowH
    })
    y += 4
  }

  // ---- 8. ANEXOS FOTOGRÁFICOS (CADA IMAGEN ADJUNTA EN SU PROPIA PÁGINA) ----
  const imageAdjuntos = m.adjuntos.filter((a) => isAdjuntoImagen(a) && a.contenido_base64)
  let embeddedImageCount = 0
  for (let i = 0; i < imageAdjuntos.length; i++) {
    const imgAdj = imageAdjuntos[i]
    try {
      doc.addPage()
      // Encabezado de anexo
      doc.setFillColor(9, 30, 58)
      doc.rect(0, 0, pageWidth, 22, 'F')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.setTextColor(125, 211, 252)
      doc.text(`AGUACOL · ANEXO FOTOGRÁFICO ${i + 1} DE ${imageAdjuntos.length}`, margin, 9)
      doc.setFontSize(11)
      doc.setTextColor(255, 255, 255)
      const titleImg = doc.splitTextToSize(`${m.codigo} — ${imgAdj.nombre_archivo}`, contentW)[0] || m.codigo
      doc.text(titleImg, margin, 16)

      const maxBoxW = contentW
      const maxBoxH = pageHeight - 46
      const dims = await getImageDimensions(imgAdj.contenido_base64)
      const ratio = Math.min(maxBoxW / Math.max(1, dims.width), maxBoxH / Math.max(1, dims.height))
      const drawW = Math.max(20, dims.width * ratio)
      const drawH = Math.max(20, dims.height * ratio)
      const drawX = margin + (maxBoxW - drawW) / 2
      const drawY = 28 + (maxBoxH - drawH) / 2

      const mimeLower = String(imgAdj.tipo_mime || '').toLowerCase()
      const imgFmt = mimeLower.includes('png') ? 'PNG' : 'JPEG'
      doc.setDrawColor(203, 213, 225)
      doc.rect(drawX - 1, drawY - 1, drawW + 2, drawH + 2, 'S')
      doc.addImage(imgAdj.contenido_base64, imgFmt, drawX, drawY, drawW, drawH, undefined, 'FAST')
      embeddedImageCount += 1
    } catch (imgErr) {
      console.warn('No se pudo incrustar imagen adjunta en PDF:', imgAdj.nombre_archivo, imgErr)
    }
  }

  // Pie de página en todas las páginas generadas por jsPDF
  const basePageCount = doc.getNumberOfPages()
  for (let p = 1; p <= basePageCount; p++) {
    doc.setPage(p)
    doc.setDrawColor(226, 232, 240)
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(100, 116, 139)
    doc.text(
      `Sistema de Gestión de Mantenimiento AGUACOL · mantenimiento.aguacol.cl · ${m.codigo}`,
      margin,
      pageHeight - 8.5
    )
    doc.text(`Página ${p} de ${basePageCount}`, pageWidth - margin, pageHeight - 8.5, {
      align: 'right',
    })
  }

  const filename = `${m.codigo}-servicio-tercero.pdf`
  let finalBytes = new Uint8Array(doc.output('arraybuffer'))
  let totalPages = basePageCount
  let mergedPdfCount = 0

  // ---- 9. FUSIÓN REAL DE ARCHIVOS PDF ADJUNTOS (pdf-lib) ----
  const pdfAdjuntos = m.adjuntos.filter((a) => isAdjuntoPdf(a) && a.contenido_base64)
  if (pdfAdjuntos.length > 0) {
    try {
      const { PDFDocument } = await import('pdf-lib')
      const masterPdf = await PDFDocument.load(finalBytes)

      for (const pdfAdj of pdfAdjuntos) {
        try {
          const adjBytes = dataUrlToUint8Array(pdfAdj.contenido_base64)
          const srcPdf = await PDFDocument.load(adjBytes, { ignoreEncryption: true })
          const copiedPages = await masterPdf.copyPages(srcPdf, srcPdf.getPageIndices())
          copiedPages.forEach((page) => masterPdf.addPage(page))
          mergedPdfCount += 1
        } catch (pdfErr) {
          console.warn('No se pudo anexar PDF adjunto:', pdfAdj.nombre_archivo, pdfErr)
        }
      }

      if (mergedPdfCount > 0) {
        finalBytes = await masterPdf.save()
        totalPages = masterPdf.getPageCount()
      }
    } catch (libErr) {
      console.warn('Error al fusionar PDFs adjuntos con pdf-lib:', libErr)
    }
  }

  return {
    filename,
    pdfBytes: finalBytes,
    pageCount: totalPages,
    mergedPdfCount,
    embeddedImageCount,
  }
}

/**
 * Descarga directamente el PDF unificado de la OT de Servicio a Tercero
 * (incluyendo automáticamente sus archivos adjuntos guardados en BD y el timbre VB°).
 */
export async function exportOtTerceroPdf(ot, equiposList = [], issuerName = '', adjuntosOverride = null) {
  if (!ot) return false
  let adjuntos = Array.isArray(adjuntosOverride) ? adjuntosOverride : null
  if (adjuntos === null && ot.id) {
    adjuntos = await fetchAdjuntosDeOt(ot.id, true)
  }

  const { filename, pdfBytes } = await generateOtTerceroPdfBytes(
    ot,
    equiposList,
    issuerName,
    adjuntos || []
  )

  const blob = new Blob([pdfBytes], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return filename
}

/**
 * Construye el HTML imprimible del Documento Formal de Respaldo
 * para Órdenes de Trabajo con Necesidad de Servicio a Tercero — AGUACOL.
 */
export function buildOtDocumentoTerceroHtml(ot, equiposList = [], issuerName = '', adjuntos = []) {
  const m = resolveDocModel(ot, equiposList, issuerName, adjuntos)
  const tituloDoc = m.esTercero
    ? 'ORDEN DE TRABAJO — SOLICITUD DE SERVICIO A TERCERO'
    : 'ORDEN DE TRABAJO DE MANTENIMIENTO'

  const equiposRowsHtml = m.equiposTabla
    .map(
      (eq, idx) => `
          <tr>
            <td style="text-align:center;width:44px;">${idx + 1}</td>
            <td><code>${escapeHtml(eq.codigo || '—')}</code></td>
            <td><strong>${escapeHtml(eq.nombre || 'Equipo')}</strong>${idx === 0 && m.equiposTabla.length > 1 ? ' <span class="tag-primary">Principal</span>' : ''}</td>
            <td>${escapeHtml(eq.area || eq.ubicacion || m.ubicacionSector)}</td>
          </tr>`
    )
    .join('')

  const vbSectionHtml = m.vbAprobado
    ? `
      <div class="vb-approved-box">
        <div class="vb-stamp-seal">
          <div class="vb-stamp-title">V°B° APROBADO</div>
          <div class="vb-stamp-sub">REPARACIÓN CONFORME</div>
          <div class="vb-stamp-org">AGUACOL · MANTENIMIENTO</div>
        </div>
        <div class="vb-meta">
          <div class="vb-meta-name">Aprobado por: ${escapeHtml(m.vbFirmante)}</div>
          <div>Jefatura de Mantenimiento (${escapeHtml(m.vbEmail)})</div>
          <div>Fecha timbre: <strong>${escapeHtml(m.vbFecha)}</strong></div>
          <div class="vb-code">Código de verificación: ${escapeHtml(m.vbCodigo)}</div>
          ${m.vbObservacion ? `<div class="vb-obs">Obs. VB°: ${escapeHtml(m.vbObservacion)}</div>` : ''}
        </div>
      </div>`
    : `<div class="vb-pending-box">TIMBRE V°B° DE REPARACIÓN: PENDIENTE DE APROBACIÓN POR JEFATURA DE MANTENIMIENTO</div>`

  const adjuntosHtml =
    m.adjuntos.length > 0
      ? `
      <section class="section">
        <h2 class="section-title">6. Archivos Adjuntos / Anexos (${m.adjuntos.length})</h2>
        <table>
          <thead>
            <tr><th style="width:40px;text-align:center;">#</th><th>Archivo</th><th style="width:100px;">Tipo</th><th style="width:90px;">Tamaño</th></tr>
          </thead>
          <tbody>
            ${m.adjuntos
              .map(
                (a, idx) => `
              <tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td><strong>${escapeHtml(a.nombre_archivo)}</strong></td>
                <td>${isAdjuntoPdf(a) ? 'PDF' : isAdjuntoImagen(a) ? 'Imagen' : 'Archivo'}</td>
                <td>${escapeHtml(formatBytesLegible(a.tamano_bytes))}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
        ${m.adjuntos
          .filter((a) => isAdjuntoImagen(a) && a.contenido_base64)
          .map(
            (img) => `
          <figure style="margin:14px 0;page-break-inside:avoid;border:1px solid #cbd5e1;border-radius:8px;padding:10px;text-align:center;">
            <img src="${img.contenido_base64}" alt="${escapeHtml(img.nombre_archivo)}" style="max-width:100%;max-height:520px;object-fit:contain;" />
            <figcaption style="margin-top:6px;font-size:11px;color:#475569;">${escapeHtml(img.nombre_archivo)}</figcaption>
          </figure>`
          )
          .join('')}
      </section>`
      : ''

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(m.codigo)} — Respaldo Servicio a Tercero AGUACOL</title>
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
    .btn { border: 0; border-radius: 8px; padding: 9px 15px; font: inherit; font-weight: 700; cursor: pointer; }
    .btn-print { background: #0ea5e9; color: #fff; }
    .btn-close { background: rgba(255,255,255,0.14); color: #fff; }
    .sheet { max-width: 820px; margin: 0 auto; background: #ffffff; border-radius: 12px; padding: 28px 32px; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.12); }
    .doc-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding-bottom: 16px; border-bottom: 3px solid #091e3a; margin-bottom: 18px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand-mark { width: 48px; height: 48px; border-radius: 10px; background: #091e3a; color: #38bdf8; font-weight: 800; font-size: 18px; display: flex; align-items: center; justify-content: center; letter-spacing: 0.04em; }
    .brand-kicker { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #0369a1; }
    .brand-title { margin: 2px 0 0; font-size: 16px; font-weight: 800; color: #091e3a; }
    .brand-sub { font-size: 11.5px; color: #475569; margin-top: 2px; }
    .ot-box { text-align: right; background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 10px; padding: 10px 14px; min-width: 190px; }
    .ot-code { font-size: 18px; font-weight: 800; color: #091e3a; letter-spacing: 0.02em; }
    .ot-meta { font-size: 11.5px; color: #475569; margin-top: 3px; }
    .pills { display: flex; gap: 6px; justify-content: flex-end; margin-top: 6px; flex-wrap: wrap; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; border: 1px solid #cbd5e1; background: #f1f5f9; color: #1e293b; }
    .pill-tercero { background: #fef3c7; border-color: #f59e0b; color: #92400e; }
    .pill-vb { background: #d1fae5; border-color: #059669; color: #065f46; }
    .pill-prio { background: #e0f2fe; border-color: #38bdf8; color: #0369a1; }
    .section { margin-bottom: 16px; }
    .section-title { font-size: 11.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #091e3a; background: #f1f5f9; border-left: 4px solid #0284c7; padding: 6px 10px; border-radius: 0 6px 6px 0; margin: 0 0 10px; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 14px; }
    .field { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; background: #fff; }
    .field-label { font-size: 10.5px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.04em; }
    .field-value { font-size: 13px; font-weight: 600; color: #0f172a; margin-top: 2px; word-break: break-word; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; }
    th { background: #f8fafc; font-size: 11px; text-transform: uppercase; color: #334155; letter-spacing: 0.03em; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; background: #f1f5f9; padding: 1px 5px; border-radius: 4px; }
    .tag-primary { display: inline-block; margin-left: 6px; padding: 1px 6px; border-radius: 999px; font-size: 10px; font-weight: 700; background: #e0f2fe; color: #0369a1; }
    .text-block { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; white-space: pre-wrap; min-height: 54px; }
    .notes-lines { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; min-height: 76px; }
    .note-line { border-bottom: 1px dashed #cbd5e1; height: 22px; }
    .vb-approved-box { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; border: 2px solid #059669; background: #ecfdf5; border-radius: 10px; padding: 14px 16px; margin-bottom: 14px; }
    .vb-stamp-seal { border: 3px double #047857; background: #fff; color: #047857; border-radius: 8px; padding: 10px 14px; text-align: center; min-width: 195px; transform: rotate(-2deg); }
    .vb-stamp-title { font-size: 15px; font-weight: 900; letter-spacing: 0.06em; }
    .vb-stamp-sub { font-size: 10.5px; font-weight: 800; letter-spacing: 0.05em; margin-top: 2px; }
    .vb-stamp-org { font-size: 9.5px; font-weight: 700; margin-top: 4px; border-top: 1px solid #a7f3d0; padding-top: 3px; }
    .vb-meta { flex: 1; min-width: 220px; font-size: 12.5px; color: #0f172a; }
    .vb-meta-name { font-size: 14px; font-weight: 800; color: #065f46; margin-bottom: 3px; }
    .vb-code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; font-weight: 700; color: #047857; margin-top: 4px; }
    .vb-obs { margin-top: 5px; font-style: italic; color: #334155; }
    .vb-pending-box { border: 1.5px dashed #94a3b8; background: #f8fafc; color: #64748b; border-radius: 8px; padding: 10px 14px; text-align: center; font-size: 11.5px; font-weight: 700; margin-bottom: 14px; }
    .signatures { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin-top: 16px; }
    .sig-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; display: flex; flex-direction: column; justify-content: space-between; min-height: 106px; }
    .sig-role { font-size: 11px; font-weight: 800; color: #091e3a; text-transform: uppercase; }
    .sig-line { border-top: 1px solid #64748b; margin-top: 42px; padding-top: 5px; font-size: 11px; color: #475569; }
    .doc-footer { margin-top: 18px; padding-top: 10px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 10.5px; color: #64748b; }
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
    <div class="toolbar-info">Documento oficial de respaldo · ${escapeHtml(m.codigo)}</div>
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
        <div class="ot-code">${escapeHtml(m.codigo)}</div>
        <div class="ot-meta">Emisión: ${escapeHtml(m.fechaEmision)}</div>
        <div class="pills">
          ${m.esTercero ? '<span class="pill pill-tercero">Servicio a Tercero</span>' : ''}
          ${m.vbAprobado ? '<span class="pill pill-vb">V°B° Aprobado</span>' : ''}
          <span class="pill pill-prio">Prioridad: ${escapeHtml(m.prioridad)}</span>
          <span class="pill">${escapeHtml(m.estado)}</span>
        </div>
      </div>
    </header>

    <section class="section">
      <h2 class="section-title">1. Datos del Proveedor / Servicio Externo</h2>
      <div class="grid-2">
        <div class="field"><div class="field-label">Empresa / Contratista Tercero</div><div class="field-value">${escapeHtml(m.terceroNombre)}</div></div>
        <div class="field"><div class="field-label">RUT / Identificador</div><div class="field-value">${escapeHtml(m.terceroRut)}</div></div>
        <div class="field"><div class="field-label">Tipo de Servicio</div><div class="field-value">${escapeHtml(m.tipoServicio)}</div></div>
        <div class="field"><div class="field-label">Fecha Requerida / Programada</div><div class="field-value">${escapeHtml(m.fechaRequerida)}</div></div>
        <div class="field"><div class="field-label">Contacto Tercero</div><div class="field-value">${escapeHtml(m.terceroContacto)}</div></div>
        <div class="field"><div class="field-label">Coordinador / Responsable Mantenimiento</div><div class="field-value">${escapeHtml(m.responsableInterno)}</div></div>
      </div>
    </section>

    <section class="section">
      <h2 class="section-title">2. Equipos / Activos Asignados (${m.equiposTabla.length})</h2>
      <table>
        <thead>
          <tr>
            <th style="text-align:center;width:44px;">#</th>
            <th style="width:150px;">Código Activo</th>
            <th>Nombre del Equipo</th>
            <th>Área / Ubicación</th>
          </tr>
        </thead>
        <tbody>${equiposRowsHtml}</tbody>
      </table>
    </section>

    <section class="section">
      <h2 class="section-title">3. Necesidad y Alcance del Servicio Solicitado</h2>
      <div class="grid-2" style="margin-bottom:8px;">
        <div class="field"><div class="field-label">Sector / Ubicación en Planta</div><div class="field-value">${escapeHtml(m.ubicacionSector)}</div></div>
        <div class="field"><div class="field-label">Condición Operativa de Línea</div><div class="field-value">${escapeHtml(m.condicionLinea)}</div></div>
      </div>
      <div class="field-label" style="margin-bottom:4px;">Descripción del Trabajo / Necesidad</div>
      <div class="text-block">${escapeHtml(m.trabajo)}</div>
      ${m.alcance ? `<div class="field-label" style="margin:10px 0 4px;">Alcance Técnico / Condiciones y Requisitos para el Tercero</div><div class="text-block">${escapeHtml(m.alcance)}</div>` : ''}
    </section>

    <section class="section">
      <h2 class="section-title">4. Registro de Ejecución y Recepción en Terreno</h2>
      ${
        m.solucion
          ? `<div class="field-label" style="margin-bottom:4px;">Trabajo Realizado / Solución Registrada</div>
             <div class="text-block">${escapeHtml(m.solucion)}</div>
             ${m.pendiente ? `<div class="field-label" style="margin:8px 0 4px;">Observaciones / Pendientes</div><div class="text-block">${escapeHtml(m.pendiente)}</div>` : ''}`
          : `<div class="notes-lines">
               <div class="field-label" style="margin-bottom:4px;">Observaciones de ejecución, repuestos aportados por tercero y pruebas de entrega:</div>
               <div class="note-line"></div>
               <div class="note-line"></div>
               <div class="note-line"></div>
             </div>`
      }
    </section>

    <section class="section">
      <h2 class="section-title">5. Visto Bueno (V°B°) de Reparación y Firmas de Respaldo</h2>
      ${vbSectionHtml}
      <div class="signatures">
        <div class="sig-box">
          <div class="sig-role">Emitido por Mantenimiento</div>
          <div class="sig-line"><strong>${escapeHtml(m.solicitante)}</strong><br />AGUACOL · Fecha: ${escapeHtml(m.fechaEmisionCorta)}</div>
        </div>
        <div class="sig-box">
          <div class="sig-role">Recibido / Ejecutado (Tercero)</div>
          <div class="sig-line">Nombre y Firma: _______________________<br />RUT / Fecha: __________________________</div>
        </div>
        <div class="sig-box">
          <div class="sig-role">Conformidad Técnica (V°B°)</div>
          <div class="sig-line">${
            m.vbAprobado
              ? `<strong>${escapeHtml(m.vbFirmante)} (Timbre Digital)</strong><br />Aprobado: ${escapeHtml(m.vbFecha)}`
              : 'Nombre y Firma: _______________________<br />Fecha Recepción: ______________________'
          }</div>
        </div>
      </div>
    </section>

    ${adjuntosHtml}

    <footer class="doc-footer">
      <span>Sistema de Gestión de Mantenimiento AGUACOL — mantenimiento.aguacol.cl</span>
      <span>Documento de respaldo ${escapeHtml(m.codigo)}</span>
    </footer>
  </main>
</body>
</html>`
}

/**
 * Abre la vista imprimible en una ventana nueva (incluyendo imágenes y listado de adjuntos).
 */
export async function openOtDocumentoTercero(ot, equiposList = [], issuerName = '', adjuntosOverride = null) {
  if (!ot) return false
  let adjuntos = Array.isArray(adjuntosOverride) ? adjuntosOverride : null
  if (adjuntos === null && ot.id) {
    adjuntos = await fetchAdjuntosDeOt(ot.id, true)
  }
  const html = buildOtDocumentoTerceroHtml(ot, equiposList, issuerName, adjuntos || [])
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
    // Fallback abajo
  }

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
