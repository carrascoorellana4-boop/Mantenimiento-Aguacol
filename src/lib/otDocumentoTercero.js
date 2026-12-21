import {
  EMPRESA_PLASTICOS_AGUACOL,
  isAreaPlasticosText,
  formatCodigoOt,
  getOtEquiposList,
  resolveOtEquipoDisplay,
  fetchAdjuntosDeOt,
  formatBytesLegible,
} from '../services/ordenesTrabajoService.js'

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
  return mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(name)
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
  const solicitante =
    ot?.solicitante_nombre || issuerName || 'Jefatura de Mantenimiento AGUACOL'
  const terceroNombre = ot?.tercero_nombre || 'Proveedor por confirmar'
  const terceroRut = ot?.tercero_rut || '—'
  const terceroContacto = (ot?.tercero_contacto || '').trim()
  const tipoServicio = (ot?.tercero_tipo_servicio || '').trim()
  const prioridad = ot?.prioridad || 'Media'
  const estado = ot?.estado || 'Pendiente'
  const ubicacionSector = ot?.ubicacion || ot?.area || fallbackEq.ubicacionDisplay || 'Planta AGUACOL'
  const trabajo = ot?.trabajo || '—'
  const alcance = (ot?.tercero_alcance || '').trim()
  const solucion = (ot?.solucion_definitiva || '').trim()
  const esTercero = Boolean(ot?.es_servicio_tercero)

  // Resolver Razón Social y RUT de la empresa solicitante:
  // Si viene explícita en la OT usarla; si el área/equipo corresponde a Plásticos, usar AGUACOL LIMITADA (76.155.566-9).
  const areaProbe = [
    ot?.area,
    ot?.ubicacion,
    ot?.solicitante_area,
    fallbackEq.equipoNombre,
    fallbackEq.areaDisplay,
    ...equiposAsignados.map((e) => `${e.nombre || ''} ${e.area || ''}`),
  ]
    .filter(Boolean)
    .join(' ')

  const isPlasticos = isAreaPlasticosText(areaProbe)
  const solicitanteEmpresa =
    (ot?.tercero_solicitante_empresa || '').trim() ||
    (isPlasticos ? EMPRESA_PLASTICOS_AGUACOL.razon_social : 'AGUACOL — Área de Mantenimiento Industrial')
  const solicitanteRut =
    (ot?.tercero_solicitante_rut || '').trim() ||
    (isPlasticos ? EMPRESA_PLASTICOS_AGUACOL.rut : '—')

  const vbAprobado = Boolean(ot?.tercero_vb_aprobado)
  const vbFecha = ot?.tercero_vb_fecha ? formatFechaCL(ot.tercero_vb_fecha, true) : ''
  const vbFirmante = ot?.tercero_vb_usuario_nombre || 'Álvaro Carrasco'
  const vbEmail = ot?.tercero_vb_usuario_email || 'acarrasco@aguacol.cl'
  const vbCodigo = ot?.tercero_vb_codigo || ''
  const vbObservacion = (ot?.tercero_vb_observacion || '').trim()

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
    solicitante,
    solicitanteEmpresa,
    solicitanteRut,
    terceroNombre,
    terceroRut,
    terceroContacto,
    tipoServicio,
    prioridad,
    estado,
    ubicacionSector,
    trabajo,
    alcance,
    solucion,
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
 * Genera el PDF binario final (Uint8Array) en formato compacto de 1 SOLA HOJA A4
 * para la OT de Servicio a Tercero (anexando imágenes y PDFs adjuntos en hojas siguientes):
 *  - Empresa solicitante (Razón Social + RUT)
 *  - Datos del proveedor / tercero (Nombre + RUT)
 *  - Equipos asignados
 *  - Trabajo solicitado (+ alcance/reparación)
 *  - Validación / Timbre VB° + Firmas
 *  - Índice compacto de adjuntos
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
  const margin = 12
  const contentW = pageWidth - margin * 2 // 186
  const bottomLimit = pageHeight - 14 // 283
  let y = 0

  const ensureSpace = (neededMm) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage()
      y = 14
    }
  }

  // ---- 1. CABECERA COMPACTA AGUACOL (24 mm) ----
  doc.setFillColor(9, 30, 58)
  doc.rect(0, 0, pageWidth, 24, 'F')

  doc.setFillColor(14, 165, 233)
  doc.roundedRect(margin, 5, 13, 13, 2.5, 2.5, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('AG', margin + 6.5, 13.3, { align: 'center' })

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.setTextColor(125, 211, 252)
  doc.text('AGUACOL · MANTENIMIENTO INDUSTRIAL', margin + 16.5, 9)

  doc.setFontSize(11.8)
  doc.setTextColor(255, 255, 255)
  doc.text(
    m.esTercero ? 'ORDEN DE TRABAJO — SERVICIO A TERCERO' : 'ORDEN DE TRABAJO DE MANTENIMIENTO',
    margin + 16.5,
    14.8
  )

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.4)
  doc.setTextColor(203, 213, 225)
  doc.text('Documento oficial de solicitud, respaldo y validación de servicio', margin + 16.5, 19.6)

  const otBoxW = 50
  const otBoxX = pageWidth - margin - otBoxW
  doc.setFillColor(248, 250, 252)
  doc.roundedRect(otBoxX, 3.5, otBoxW, 17, 2, 2, 'F')
  doc.setTextColor(100, 116, 139)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.4)
  doc.text('N° ORDEN DE TRABAJO', otBoxX + otBoxW / 2, 7.2, { align: 'center' })

  doc.setTextColor(9, 30, 58)
  doc.setFontSize(12)
  doc.text(m.codigo, otBoxX + otBoxW / 2, 12.5, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.6)
  doc.setTextColor(71, 85, 105)
  doc.text(`${m.fechaEmision} · ${m.estado}`, otBoxX + otBoxW / 2, 17.5, { align: 'center' })

  y = 28

  const drawSectionTitle = (title) => {
    ensureSpace(8)
    doc.setFillColor(241, 245, 249)
    doc.rect(margin, y, contentW, 5.6, 'F')
    doc.setFillColor(2, 132, 199)
    doc.rect(margin, y, 2.2, 5.6, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(9, 30, 58)
    doc.text(title.toUpperCase(), margin + 4.5, y + 3.9)
    y += 7.2
  }

  // Helper de fila 2 columnas con proporción personalizable (restaurando siempre fillColor blanco antes de cada caja)
  const drawTwoColBoxes = (leftLabel, leftVal, rightLabel, rightVal, leftRatio = 0.68) => {
    const gap = 3
    const leftW = (contentW - gap) * leftRatio
    const rightW = contentW - gap - leftW
    const lLines = doc.splitTextToSize(String(leftVal || '—'), leftW - 5)
    const rLines = doc.splitTextToSize(String(rightVal || '—'), rightW - 5)
    const boxH = Math.max(lLines.length, rLines.length) * 3.7 + 6.2
    ensureSpace(boxH + 2)

    // Caja izquierda (siempre fondo blanco)
    doc.setDrawColor(203, 213, 225)
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(margin, y, leftW, boxH, 1.5, 1.5, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.4)
    doc.setTextColor(100, 116, 139)
    doc.text(leftLabel.toUpperCase(), margin + 2.5, y + 3.4)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(15, 23, 42)
    doc.text(lLines, margin + 2.5, y + 7.2)

    // Caja derecha (re-establecer fillColor blanco explícitamente antes de dibujar)
    const rx = margin + leftW + gap
    doc.setDrawColor(203, 213, 225)
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(rx, y, rightW, boxH, 1.5, 1.5, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.4)
    doc.setTextColor(100, 116, 139)
    doc.text(rightLabel.toUpperCase(), rx + 2.5, y + 3.4)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(15, 23, 42)
    doc.text(rLines, rx + 2.5, y + 7.2)

    y += boxH + 2.4
  }

  // ---- 1. EMPRESA SOLICITANTE ----
  drawSectionTitle('1. Empresa Solicitante')
  drawTwoColBoxes('Razón Social Solicitante', m.solicitanteEmpresa, 'RUT Solicitante', m.solicitanteRut, 0.72)

  // ---- 2. DATOS DEL PROVEEDOR / TERCERO ----
  drawSectionTitle('2. Datos del Proveedor / Tercero')
  const provExtra = [m.tipoServicio, m.terceroContacto].filter(Boolean).join(' · ')
  const provDisplay = provExtra ? `${m.terceroNombre}\n${provExtra}` : m.terceroNombre
  drawTwoColBoxes('Nombre / Razón Social Proveedor', provDisplay, 'RUT Proveedor', m.terceroRut, 0.72)

  // ---- 3. EQUIPOS ASIGNADOS ----
  drawSectionTitle(`3. Equipos Asignados (${m.equiposTabla.length})`)
  const colIdxW = 8
  const colCodW = 38
  const colNomW = 78
  const colAreaW = contentW - colIdxW - colCodW - colNomW

  ensureSpace(9)
  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(203, 213, 225)
  doc.rect(margin, y, contentW, 5.5, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.8)
  doc.setTextColor(51, 65, 85)
  doc.text('#', margin + 2.8, y + 3.8)
  doc.text('CÓDIGO', margin + colIdxW + 2, y + 3.8)
  doc.text('EQUIPO', margin + colIdxW + colCodW + 2, y + 3.8)
  doc.text('ÁREA / UBICACIÓN', margin + colIdxW + colCodW + colNomW + 2, y + 3.8)
  y += 5.5

  m.equiposTabla.forEach((eq, idx) => {
    const codLines = doc.splitTextToSize(String(eq.codigo || '—'), colCodW - 3)
    const nomLabel = idx === 0 && m.equiposTabla.length > 1 ? `${eq.nombre} (Principal)` : eq.nombre
    const nomLines = doc.splitTextToSize(String(nomLabel || 'Equipo'), colNomW - 3)
    const areaLines = doc.splitTextToSize(String(eq.area || eq.ubicacion || m.ubicacionSector), colAreaW - 3)
    const rowH = Math.max(codLines.length, nomLines.length, areaLines.length) * 3.5 + 2.5
    ensureSpace(rowH + 1)

    doc.setDrawColor(203, 213, 225)
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252)
    doc.rect(margin, y, contentW, rowH, 'FD')

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.8)
    doc.setTextColor(15, 23, 42)
    doc.text(String(idx + 1), margin + 2.8, y + 3.8)
    doc.setFont('courier', 'normal')
    doc.setFontSize(7.2)
    doc.text(codLines, margin + colIdxW + 2, y + 3.8)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.8)
    doc.text(nomLines, margin + colIdxW + colCodW + 2, y + 3.8)
    doc.setFont('helvetica', 'normal')
    doc.text(areaLines, margin + colIdxW + colCodW + colNomW + 2, y + 3.8)
    y += rowH
  })

  y += 3

  // ---- 4. TRABAJO SOLICITADO ----
  drawSectionTitle('4. Trabajo Solicitado')

  const drawCompactBlock = (label, text, minH = 12) => {
    const lines = doc.splitTextToSize(String(text || '—'), contentW - 6)
    const boxH = Math.max(minH, lines.length * 3.9 + 5.5)
    ensureSpace(boxH + 4)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.6)
    doc.setTextColor(71, 85, 105)
    doc.text(label.toUpperCase(), margin, y + 2.5)
    y += 3.6
    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(203, 213, 225)
    doc.roundedRect(margin, y, contentW, boxH, 1.5, 1.5, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(15, 23, 42)
    doc.text(lines, margin + 3, y + 4.3)
    y += boxH + 2.4
  }

  drawCompactBlock('Descripción del Trabajo / Necesidad', m.trabajo, 14)
  if (m.alcance) {
    drawCompactBlock('Alcance Técnico / Condiciones de Ejecución', m.alcance, 11)
  }
  if (m.solucion) {
    drawCompactBlock('Reparación / Trabajo Realizado', m.solucion, 11)
  }

  y += 1

  // ---- 5. VALIDACIÓN Y VISTO BUENO (V°B°) ----
  drawSectionTitle('5. Validación y Visto Bueno (V°B°)')

  if (m.vbAprobado) {
    const vbBoxH = m.vbObservacion ? 26 : 21.5
    ensureSpace(vbBoxH + 26)

    doc.setFillColor(236, 253, 245)
    doc.setDrawColor(5, 150, 105)
    doc.setLineWidth(0.65)
    doc.roundedRect(margin, y, contentW, vbBoxH, 2, 2, 'FD')

    const stampW = 48
    const stampH = 16.5
    doc.setFillColor(255, 255, 255)
    doc.setDrawColor(4, 120, 87)
    doc.setLineWidth(0.8)
    doc.roundedRect(margin + 3.5, y + 2.5, stampW, stampH, 1.8, 1.8, 'FD')
    doc.setLineWidth(0.25)
    doc.roundedRect(margin + 4.5, y + 3.5, stampW - 2, stampH - 2, 1.2, 1.2, 'S')

    doc.setTextColor(4, 120, 87)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.text('V°B° APROBADO', margin + 3.5 + stampW / 2, y + 8.4, { align: 'center' })
    doc.setFontSize(6.6)
    doc.text('REPARACIÓN CONFORME', margin + 3.5 + stampW / 2, y + 12.2, { align: 'center' })
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6)
    doc.text('AGUACOL · MANTENIMIENTO', margin + 3.5 + stampW / 2, y + 15.8, { align: 'center' })

    const infoX = margin + stampW + 8
    doc.setTextColor(6, 95, 70)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.8)
    doc.text(`Validado por: ${m.vbFirmante} (${m.vbEmail})`, infoX, y + 7)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.8)
    doc.setTextColor(15, 23, 42)
    doc.text(`Fecha y hora timbre: ${m.vbFecha}`, infoX, y + 11.4)
    doc.setFont('courier', 'bold')
    doc.setFontSize(7.6)
    doc.setTextColor(4, 120, 87)
    doc.text(`Código: ${m.vbCodigo}`, infoX, y + 15.8)

    if (m.vbObservacion) {
      doc.setFont('helvetica', 'italic')
      doc.setFontSize(7.5)
      doc.setTextColor(30, 41, 59)
      const obsLines = doc.splitTextToSize(`Obs. VB°: ${m.vbObservacion}`, contentW - 8)
      doc.text(obsLines[0] || '', margin + 3.5, y + 23)
    }

    doc.setLineWidth(0.2)
    y += vbBoxH + 3.5
  } else {
    ensureSpace(12)
    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(148, 163, 184)
    doc.roundedRect(margin, y, contentW, 10, 1.8, 1.8, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.8)
    doc.setTextColor(100, 116, 139)
    doc.text(
      'VALIDACIÓN V°B°: PENDIENTE DE TIMBRE DE JEFATURA DE MANTENIMIENTO (AGUACOL)',
      margin + contentW / 2,
      y + 6.2,
      { align: 'center' }
    )
    y += 12.5
  }

  // 3 Casillas compactas de firma (23 mm)
  ensureSpace(25)
  const sigGap = 3.5
  const sigW = (contentW - sigGap * 2) / 3
  const sigH = 22.5
  const sigItems = [
    {
      role: 'SOLICITADO POR MANTENIMIENTO',
      line1: m.solicitante,
      line2: `AGUACOL · ${m.fechaEmisionCorta}`,
    },
    {
      role: 'RECIBIDO / EJECUTADO (TERCERO)',
      line1: 'Nombre y Firma:',
      line2: 'RUT / Fecha:',
    },
    {
      role: 'VALIDACIÓN / V°B° REPARACIÓN',
      line1: m.vbAprobado ? `${m.vbFirmante} (Timbre Digital)` : 'Nombre y Firma:',
      line2: m.vbAprobado ? `Aprobado: ${m.vbFecha}` : 'Fecha Validación:',
    },
  ]

  sigItems.forEach((s, idx) => {
    const sx = margin + idx * (sigW + sigGap)
    doc.setDrawColor(203, 213, 225)
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(sx, y, sigW, sigH, 1.5, 1.5, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.2)
    doc.setTextColor(9, 30, 58)
    doc.text(s.role, sx + 2.2, y + 3.8)

    doc.setDrawColor(148, 163, 184)
    doc.line(sx + 2.5, y + 14.2, sx + sigW - 2.5, y + 14.2)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.8)
    doc.setTextColor(30, 41, 59)
    doc.text(doc.splitTextToSize(s.line1, sigW - 4)[0] || '', sx + 2.5, y + 17.6)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.4)
    doc.setTextColor(100, 116, 139)
    doc.text(doc.splitTextToSize(s.line2, sigW - 4)[0] || '', sx + 2.5, y + 20.6)
  })
  y += sigH + 3.5

  // ---- 6. ÍNDICE COMPACTO DE ARCHIVOS ADJUNTOS EN LA MISMA HOJA ----
  if (m.adjuntos.length > 0) {
    ensureSpace(12)
    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(203, 213, 225)
    const adjSummaryText = m.adjuntos
      .map((a, idx) => {
        const tag = isAdjuntoPdf(a) ? 'PDF anexado' : isAdjuntoImagen(a) ? 'Foto anexa' : 'Ref. ERP'
        return `${idx + 1}. ${a.nombre_archivo} (${formatBytesLegible(a.tamano_bytes)} · ${tag})`
      })
      .join('   |   ')
    const adjLines = doc.splitTextToSize(adjSummaryText, contentW - 6)
    const adjH = adjLines.length * 3.5 + 6.5
    ensureSpace(adjH + 1)
    doc.roundedRect(margin, y, contentW, adjH, 1.5, 1.5, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.6)
    doc.setTextColor(9, 30, 58)
    doc.text(`ARCHIVOS ADJUNTOS / ANEXOS (${m.adjuntos.length})`, margin + 2.5, y + 3.6)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.4)
    doc.setTextColor(51, 65, 85)
    doc.text(adjLines, margin + 2.5, y + 7.2)
    y += adjH + 2
  }

  // ---- ANEXOS FOTOGRÁFICOS (EN HOJAS SIGUIENTES) ----
  const imageAdjuntos = m.adjuntos.filter((a) => isAdjuntoImagen(a) && a.contenido_base64)
  let embeddedImageCount = 0
  for (let i = 0; i < imageAdjuntos.length; i++) {
    const imgAdj = imageAdjuntos[i]
    try {
      doc.addPage()
      doc.setFillColor(9, 30, 58)
      doc.rect(0, 0, pageWidth, 20, 'F')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7.5)
      doc.setTextColor(125, 211, 252)
      doc.text(`AGUACOL · ANEXO FOTOGRÁFICO ${i + 1} DE ${imageAdjuntos.length}`, margin, 8)
      doc.setFontSize(10.5)
      doc.setTextColor(255, 255, 255)
      const titleImg = doc.splitTextToSize(`${m.codigo} — ${imgAdj.nombre_archivo}`, contentW)[0] || m.codigo
      doc.text(titleImg, margin, 14.5)

      const maxBoxW = contentW
      const maxBoxH = pageHeight - 40
      const dims = await getImageDimensions(imgAdj.contenido_base64)
      const ratio = Math.min(maxBoxW / Math.max(1, dims.width), maxBoxH / Math.max(1, dims.height))
      const drawW = Math.max(20, dims.width * ratio)
      const drawH = Math.max(20, dims.height * ratio)
      const drawX = margin + (maxBoxW - drawW) / 2
      const drawY = 24 + (maxBoxH - drawH) / 2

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

  // Pie de página en páginas generadas por jsPDF
  const basePageCount = doc.getNumberOfPages()
  for (let p = 1; p <= basePageCount; p++) {
    doc.setPage(p)
    doc.setDrawColor(226, 232, 240)
    doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(100, 116, 139)
    doc.text(
      `AGUACOL · mantenimiento.aguacol.cl · ${m.codigo}`,
      margin,
      pageHeight - 6
    )
    doc.text(`Hoja ${p} de ${basePageCount}`, pageWidth - margin, pageHeight - 6, {
      align: 'right',
    })
  }

  const filename = `${m.codigo}-servicio-tercero.pdf`
  let finalBytes = new Uint8Array(doc.output('arraybuffer'))
  let totalPages = basePageCount
  let mergedPdfCount = 0

  // ---- FUSIÓN REAL DE ARCHIVOS PDF ADJUNTOS (pdf-lib) ----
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
    basePageCount,
    mergedPdfCount,
    embeddedImageCount,
  }
}

/**
 * Descarga directamente el PDF unificado de la OT de Servicio a Tercero.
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
 * Construye el HTML imprimible compacto en 1 hoja A4 del Documento Formal de Respaldo.
 */
export function buildOtDocumentoTerceroHtml(ot, equiposList = [], issuerName = '', adjuntos = []) {
  const m = resolveDocModel(ot, equiposList, issuerName, adjuntos)
  const tituloDoc = m.esTercero
    ? 'ORDEN DE TRABAJO — SERVICIO A TERCERO'
    : 'ORDEN DE TRABAJO DE MANTENIMIENTO'

  const equiposRowsHtml = m.equiposTabla
    .map(
      (eq, idx) => `
          <tr>
            <td style="text-align:center;width:32px;">${idx + 1}</td>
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
          <div class="vb-meta-name">Validado por: ${escapeHtml(m.vbFirmante)} (${escapeHtml(m.vbEmail)})</div>
          <div>Fecha timbre: <strong>${escapeHtml(m.vbFecha)}</strong> · Código: <code>${escapeHtml(m.vbCodigo)}</code></div>
          ${m.vbObservacion ? `<div class="vb-obs">Obs. VB°: ${escapeHtml(m.vbObservacion)}</div>` : ''}
        </div>
      </div>`
    : `<div class="vb-pending-box">VALIDACIÓN V°B°: PENDIENTE DE TIMBRE DE JEFATURA DE MANTENIMIENTO (AGUACOL)</div>`

  const adjuntosHtml =
    m.adjuntos.length > 0
      ? `
      <section class="section">
        <div class="adj-inline-box">
          <strong>Archivos adjuntos (${m.adjuntos.length}):</strong>
          ${m.adjuntos
            .map((a, idx) => `${idx + 1}. ${escapeHtml(a.nombre_archivo)} (${escapeHtml(formatBytesLegible(a.tamano_bytes))})`)
            .join(' · ')}
        </div>
        ${m.adjuntos
          .filter((a) => isAdjuntoImagen(a) && a.contenido_base64)
          .map(
            (img) => `
          <figure style="margin:10px 0;page-break-before:always;border:1px solid #cbd5e1;border-radius:8px;padding:10px;text-align:center;">
            <img src="${img.contenido_base64}" alt="${escapeHtml(img.nombre_archivo)}" style="max-width:100%;max-height:650px;object-fit:contain;" />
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
  <title>${escapeHtml(m.codigo)} — Servicio a Tercero AGUACOL</title>
  <style>
    @page { size: A4; margin: 11mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 14px; font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif; color: #0f172a; background: #e2e8f0; font-size: 12px; line-height: 1.38; }
    .toolbar { max-width: 800px; margin: 0 auto 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; background: #091e3a; color: #f8fafc; padding: 10px 14px; border-radius: 10px; }
    .toolbar-actions { display: flex; gap: 8px; }
    .btn { border: 0; border-radius: 7px; padding: 7px 13px; font: inherit; font-weight: 700; cursor: pointer; }
    .btn-print { background: #0ea5e9; color: #fff; }
    .btn-close { background: rgba(255,255,255,0.14); color: #fff; }
    .sheet { max-width: 800px; margin: 0 auto; background: #fff; border-radius: 10px; padding: 20px 24px; box-shadow: 0 10px 28px rgba(15, 23, 42, 0.12); }
    .doc-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 10px; border-bottom: 2.5px solid #091e3a; margin-bottom: 12px; }
    .brand { display: flex; align-items: center; gap: 10px; }
    .brand-mark { width: 40px; height: 40px; border-radius: 8px; background: #091e3a; color: #38bdf8; font-weight: 800; font-size: 16px; display: flex; align-items: center; justify-content: center; }
    .brand-kicker { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #0369a1; }
    .brand-title { margin: 1px 0 0; font-size: 15px; font-weight: 800; color: #091e3a; }
    .ot-box { text-align: right; background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 7px 12px; min-width: 170px; }
    .ot-code { font-size: 16px; font-weight: 800; color: #091e3a; }
    .ot-meta { font-size: 10.5px; color: #475569; margin-top: 2px; }
    .section { margin-bottom: 10px; }
    .section-title { font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #091e3a; background: #f1f5f9; border-left: 3.5px solid #0284c7; padding: 4px 8px; border-radius: 0 5px 5px 0; margin: 0 0 6px; }
    .grid-pair { display: grid; grid-template-columns: 7fr 3fr; gap: 8px; }
    .field { border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 9px; background: #fff; }
    .field-label { font-size: 9.5px; font-weight: 700; text-transform: uppercase; color: #64748b; }
    .field-value { font-size: 12px; font-weight: 700; color: #0f172a; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; }
    th { background: #f8fafc; font-size: 10px; text-transform: uppercase; color: #334155; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; }
    .tag-primary { display: inline-block; margin-left: 5px; padding: 1px 5px; border-radius: 999px; font-size: 9.5px; font-weight: 700; background: #e0f2fe; color: #0369a1; }
    .text-block { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; background: #f8fafc; white-space: pre-wrap; margin-bottom: 6px; }
    .vb-approved-box { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; border: 1.5px solid #059669; background: #ecfdf5; border-radius: 8px; padding: 10px 12px; margin-bottom: 8px; }
    .vb-stamp-seal { border: 2.5px double #047857; background: #fff; color: #047857; border-radius: 6px; padding: 6px 10px; text-align: center; min-width: 170px; }
    .vb-stamp-title { font-size: 13px; font-weight: 900; }
    .vb-stamp-sub { font-size: 9.5px; font-weight: 800; }
    .vb-stamp-org { font-size: 8.5px; font-weight: 700; border-top: 1px solid #a7f3d0; margin-top: 3px; padding-top: 2px; }
    .vb-meta { flex: 1; font-size: 11.5px; }
    .vb-meta-name { font-weight: 800; color: #065f46; }
    .vb-obs { font-style: italic; color: #334155; margin-top: 3px; }
    .vb-pending-box { border: 1px dashed #94a3b8; background: #f8fafc; color: #64748b; border-radius: 6px; padding: 7px 10px; text-align: center; font-size: 10.5px; font-weight: 700; margin-bottom: 8px; }
    .signatures { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
    .sig-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 8px; min-height: 76px; display: flex; flex-direction: column; justify-content: space-between; }
    .sig-role { font-size: 9.5px; font-weight: 800; color: #091e3a; text-transform: uppercase; }
    .sig-line { border-top: 1px solid #64748b; margin-top: 26px; padding-top: 4px; font-size: 10px; color: #475569; }
    .adj-inline-box { border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 6px; padding: 6px 9px; font-size: 11px; color: #334155; }
    .doc-footer { margin-top: 10px; padding-top: 6px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
    @media print { body { background: #fff; padding: 0; } .toolbar { display: none !important; } .sheet { box-shadow: none; border-radius: 0; padding: 0; max-width: none; } }
    @media (max-width: 640px) { .doc-header { flex-direction: column; align-items: stretch; } .ot-box { text-align: left; } .grid-pair, .signatures { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>Documento oficial · ${escapeHtml(m.codigo)}</div>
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
          <div class="brand-kicker">AGUACOL · Mantenimiento Industrial</div>
          <h1 class="brand-title">${escapeHtml(tituloDoc)}</h1>
        </div>
      </div>
      <div class="ot-box">
        <div class="ot-code">${escapeHtml(m.codigo)}</div>
        <div class="ot-meta">${escapeHtml(m.fechaEmision)} · ${escapeHtml(m.estado)}</div>
      </div>
    </header>

    <section class="section">
      <h2 class="section-title">1. Empresa Solicitante</h2>
      <div class="grid-pair">
        <div class="field"><div class="field-label">Razón Social Solicitante</div><div class="field-value">${escapeHtml(m.solicitanteEmpresa)}</div></div>
        <div class="field"><div class="field-label">RUT Solicitante</div><div class="field-value">${escapeHtml(m.solicitanteRut)}</div></div>
      </div>
    </section>

    <section class="section">
      <h2 class="section-title">2. Datos del Proveedor / Tercero</h2>
      <div class="grid-pair">
        <div class="field"><div class="field-label">Nombre / Razón Social Proveedor</div><div class="field-value">${escapeHtml(m.terceroNombre)}${m.tipoServicio || m.terceroContacto ? `<div style="font-size:10.5px;font-weight:500;color:#475569;margin-top:2px;">${escapeHtml([m.tipoServicio, m.terceroContacto].filter(Boolean).join(' · '))}</div>` : ''}</div></div>
        <div class="field"><div class="field-label">RUT Proveedor</div><div class="field-value">${escapeHtml(m.terceroRut)}</div></div>
      </div>
    </section>

    <section class="section">
      <h2 class="section-title">3. Equipos Asignados (${m.equiposTabla.length})</h2>
      <table>
        <thead><tr><th style="width:32px;text-align:center;">#</th><th style="width:130px;">Código</th><th>Equipo</th><th>Área / Ubicación</th></tr></thead>
        <tbody>${equiposRowsHtml}</tbody>
      </table>
    </section>

    <section class="section">
      <h2 class="section-title">4. Trabajo Solicitado</h2>
      <div class="field-label" style="margin-bottom:3px;">Descripción del Trabajo / Necesidad</div>
      <div class="text-block">${escapeHtml(m.trabajo)}</div>
      ${m.alcance ? `<div class="field-label" style="margin-bottom:3px;">Alcance Técnico / Condiciones</div><div class="text-block">${escapeHtml(m.alcance)}</div>` : ''}
      ${m.solucion ? `<div class="field-label" style="margin-bottom:3px;">Reparación / Trabajo Realizado</div><div class="text-block">${escapeHtml(m.solucion)}</div>` : ''}
    </section>

    <section class="section">
      <h2 class="section-title">5. Validación y Visto Bueno (V°B°)</h2>
      ${vbSectionHtml}
      <div class="signatures">
        <div class="sig-box"><div class="sig-role">Solicitado por Mantenimiento</div><div class="sig-line"><strong>${escapeHtml(m.solicitante)}</strong><br />AGUACOL · ${escapeHtml(m.fechaEmisionCorta)}</div></div>
        <div class="sig-box"><div class="sig-role">Recibido / Ejecutado (Tercero)</div><div class="sig-line">Nombre y Firma: _________________<br />RUT / Fecha: ____________________</div></div>
        <div class="sig-box"><div class="sig-role">Validación / V°B° Reparación</div><div class="sig-line">${m.vbAprobado ? `<strong>${escapeHtml(m.vbFirmante)} (Timbre Digital)</strong><br />Aprobado: ${escapeHtml(m.vbFecha)}` : 'Nombre y Firma: _________________<br />Fecha Validación: _______________'}</div></div>
      </div>
    </section>

    ${adjuntosHtml}

    <footer class="doc-footer">
      <span>AGUACOL · mantenimiento.aguacol.cl</span>
      <span>${escapeHtml(m.codigo)}</span>
    </footer>
  </main>
</body>
</html>`
}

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
    // fallback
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
