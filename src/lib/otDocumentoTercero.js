import {
  EMPRESA_PLASTICOS_AGUACOL,
  isAreaPlasticosText,
  formatCodigoOt,
  getOtEquiposList,
  resolveOtEquipoDisplay,
  fetchAdjuntosDeOt,
  formatBytesLegible,
} from '../services/ordenesTrabajoService.js'
import {
  AGUACOL_LOGO_DATA_URL,
  AGUACOL_LOGO_WIDTH,
  AGUACOL_LOGO_HEIGHT,
} from './aguacolLogoData.js'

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
  const estado = ot?.estado || 'Pendiente'
  const trabajo = ot?.trabajo || '—'
  const alcance = (ot?.tercero_alcance || '').trim()
  const solucion = (ot?.solucion_definitiva || '').trim()
  const esTercero = Boolean(ot?.es_servicio_tercero)

  // Detectar internamente si corresponde a Plásticos para completar Razón Social/RUT
  // (sin exponer nombres de máquinas internas en el documento externo).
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

  // Timbre 1: Validación de Envío a Reparación
  const envioAprobado = Boolean(ot?.tercero_envio_aprobado)
  const envioFecha = ot?.tercero_envio_fecha ? formatFechaCL(ot.tercero_envio_fecha, true) : ''
  const envioFirmante = ot?.tercero_envio_usuario_nombre || 'Álvaro Carrasco'
  const envioEmail = ot?.tercero_envio_usuario_email || 'acarrasco@aguacol.cl'
  const envioCodigo = ot?.tercero_envio_codigo || ''
  const envioObservacion = (ot?.tercero_envio_observacion || '').trim()

  // Timbre 2: V°B° Recepción / Reparación Conforme
  const vbAprobado = Boolean(ot?.tercero_vb_aprobado)
  const vbFecha = ot?.tercero_vb_fecha ? formatFechaCL(ot.tercero_vb_fecha, true) : ''
  const vbFirmante = ot?.tercero_vb_usuario_nombre || 'Álvaro Carrasco'
  const vbEmail = ot?.tercero_vb_usuario_email || 'acarrasco@aguacol.cl'
  const vbCodigo = ot?.tercero_vb_codigo || ''
  const vbObservacion = (ot?.tercero_vb_observacion || '').trim()

  const adjuntosNorm = Array.isArray(adjuntos) ? adjuntos.filter(Boolean) : []

  return {
    codigo,
    fechaEmision,
    fechaEmisionCorta,
    solicitante,
    solicitanteEmpresa,
    solicitanteRut,
    terceroNombre,
    terceroRut,
    terceroContacto,
    tipoServicio,
    estado,
    trabajo,
    alcance,
    solucion,
    esTercero,
    envioAprobado,
    envioFecha,
    envioFirmante,
    envioEmail,
    envioCodigo,
    envioObservacion,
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
 * para la OT de Servicio a Tercero (sin exponer a qué máquina interna corresponde):
 *  - 1. Empresa Solicitante (Razón Social + RUT)
 *  - 2. Datos del Proveedor / Tercero (Nombre + RUT)
 *  - 3. Trabajo Solicitado (+ alcance / reparación si existe)
 *  - 4. Validación de Envío a Reparación y V°B° de Recepción (2 timbres digitales + firmas)
 *  - Índice compacto de adjuntos (y hojas anexas con fotos/PDFs adjuntos a partir de Hoja 2)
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

  // ---- CABECERA COMPACTA AGUACOL (24 mm) ----
  doc.setFillColor(9, 30, 58)
  doc.rect(0, 0, pageWidth, 24, 'F')

  // Logo oficial AGUACOL preservando proporción exacta
  const logoH = 12.6
  const logoW = +(logoH * (AGUACOL_LOGO_WIDTH / AGUACOL_LOGO_HEIGHT)).toFixed(2) // ~38 mm
  doc.setFillColor(255, 255, 255)
  doc.roundedRect(margin, 4.7, logoW + 2, logoH + 2, 2, 2, 'F')
  doc.addImage(AGUACOL_LOGO_DATA_URL, 'PNG', margin + 1, 5.7, logoW, logoH, 'aguacol-logo', 'FAST')

  const headerTextX = margin + logoW + 5.5
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.2)
  doc.setTextColor(125, 211, 252)
  doc.text('AGUACOL · MANTENIMIENTO INDUSTRIAL', headerTextX, 8.8)

  doc.setFontSize(10.2)
  doc.setTextColor(255, 255, 255)
  doc.text(
    m.esTercero ? 'ORDEN DE TRABAJO — SERVICIO A TERCERO' : 'ORDEN DE TRABAJO DE MANTENIMIENTO',
    headerTextX,
    14.4
  )

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.setTextColor(203, 213, 225)
  doc.text('Documento oficial de solicitud, envío y validación de servicio', headerTextX, 19.2)

  const otBoxW = 48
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

  y = 29

  const drawSectionTitle = (title) => {
    ensureSpace(8)
    doc.setFillColor(241, 245, 249)
    doc.rect(margin, y, contentW, 5.8, 'F')
    doc.setFillColor(2, 132, 199)
    doc.rect(margin, y, 2.2, 5.8, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.2)
    doc.setTextColor(9, 30, 58)
    doc.text(title.toUpperCase(), margin + 4.5, y + 4)
    y += 7.5
  }

  const drawTwoColBoxes = (leftLabel, leftVal, rightLabel, rightVal, leftRatio = 0.72) => {
    const gap = 3
    const leftW = (contentW - gap) * leftRatio
    const rightW = contentW - gap - leftW
    const lLines = doc.splitTextToSize(String(leftVal || '—'), leftW - 5)
    const rLines = doc.splitTextToSize(String(rightVal || '—'), rightW - 5)
    const boxH = Math.max(lLines.length, rLines.length) * 3.8 + 6.5
    ensureSpace(boxH + 2)

    doc.setDrawColor(203, 213, 225)
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(margin, y, leftW, boxH, 1.5, 1.5, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.5)
    doc.setTextColor(100, 116, 139)
    doc.text(leftLabel.toUpperCase(), margin + 2.5, y + 3.5)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.6)
    doc.setTextColor(15, 23, 42)
    doc.text(lLines, margin + 2.5, y + 7.5)

    const rx = margin + leftW + gap
    doc.setDrawColor(203, 213, 225)
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(rx, y, rightW, boxH, 1.5, 1.5, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.5)
    doc.setTextColor(100, 116, 139)
    doc.text(rightLabel.toUpperCase(), rx + 2.5, y + 3.5)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.6)
    doc.setTextColor(15, 23, 42)
    doc.text(rLines, rx + 2.5, y + 7.5)

    y += boxH + 2.8
  }

  // ---- 1. EMPRESA SOLICITANTE ----
  drawSectionTitle('1. Empresa Solicitante')
  drawTwoColBoxes('Razón Social Solicitante', m.solicitanteEmpresa, 'RUT Solicitante', m.solicitanteRut, 0.72)

  // ---- 2. DATOS DEL PROVEEDOR / TERCERO ----
  drawSectionTitle('2. Datos del Proveedor / Tercero')
  const provExtra = [m.tipoServicio, m.terceroContacto].filter(Boolean).join(' · ')
  const provDisplay = provExtra ? `${m.terceroNombre}\n${provExtra}` : m.terceroNombre
  drawTwoColBoxes('Nombre / Razón Social Proveedor', provDisplay, 'RUT Proveedor', m.terceroRut, 0.72)

  // ---- 3. TRABAJO SOLICITADO (sin datos internos de máquinas) ----
  drawSectionTitle('3. Trabajo Solicitado')

  const drawCompactBlock = (label, text, minH = 14) => {
    const lines = doc.splitTextToSize(String(text || '—'), contentW - 6)
    const boxH = Math.max(minH, lines.length * 4 + 6)
    ensureSpace(boxH + 4)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.8)
    doc.setTextColor(71, 85, 105)
    doc.text(label.toUpperCase(), margin, y + 2.5)
    y += 3.8
    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(203, 213, 225)
    doc.roundedRect(margin, y, contentW, boxH, 1.5, 1.5, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.8)
    doc.setTextColor(15, 23, 42)
    doc.text(lines, margin + 3, y + 4.5)
    y += boxH + 2.8
  }

  drawCompactBlock('Descripción del Trabajo / Necesidad', m.trabajo, 16)
  if (m.alcance) {
    drawCompactBlock('Alcance Técnico / Condiciones de Ejecución', m.alcance, 13)
  }
  if (m.solucion) {
    drawCompactBlock('Reparación / Trabajo Realizado', m.solucion, 13)
  }

  y += 1.5

  // ---- 4. TIMBRES DE VALIDACIÓN (ENVÍO A REPARACIÓN + V°B° RECEPCIÓN) Y FIRMAS ----
  drawSectionTitle('4. Validación de Envío a Reparación y V°B° de Recepción')

  const stampGap = 4
  const stampCardW = (contentW - stampGap) / 2
  const hasAnyObs = Boolean(m.envioObservacion || m.vbObservacion)
  const stampCardH = hasAnyObs ? 44 : 39
  ensureSpace(stampCardH + 28)

  const drawStampCard = (x, cfg) => {
    if (cfg.approved) {
      doc.setFillColor(...cfg.bgRgb)
      doc.setDrawColor(...cfg.borderRgb)
      doc.setLineWidth(0.65)
      doc.roundedRect(x, y, stampCardW, stampCardH, 2, 2, 'FD')

      // Sello visual centrado arriba
      const sealW = stampCardW - 10
      const sealH = 14.5
      const sealX = x + 5
      const sealY = y + 3
      doc.setFillColor(255, 255, 255)
      doc.setDrawColor(...cfg.sealRgb)
      doc.setLineWidth(0.75)
      doc.roundedRect(sealX, sealY, sealW, sealH, 1.6, 1.6, 'FD')
      doc.setLineWidth(0.25)
      doc.roundedRect(sealX + 1, sealY + 1, sealW - 2, sealH - 2, 1.1, 1.1, 'S')

      doc.setTextColor(...cfg.sealRgb)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.2)
      doc.text(cfg.sealTitle, sealX + sealW / 2, sealY + 6.2, { align: 'center' })
      doc.setFontSize(6.6)
      doc.text(cfg.sealSub, sealX + sealW / 2, sealY + 10, { align: 'center' })
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(5.8)
      doc.text('AGUACOL · MANTENIMIENTO', sealX + sealW / 2, sealY + 13.1, { align: 'center' })

      // Datos auditables debajo del sello
      doc.setTextColor(...cfg.titleRgb)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.text(`${cfg.firmante} (${cfg.email})`, x + 4, y + 22.5)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.4)
      doc.setTextColor(15, 23, 42)
      doc.text(`Fecha timbre: ${cfg.fecha}`, x + 4, y + 26.8)
      doc.setFont('courier', 'bold')
      doc.setFontSize(7.1)
      doc.setTextColor(...cfg.sealRgb)
      doc.text(`Cód: ${cfg.codigo}`, x + 4, y + 31.2)

      if (cfg.obs) {
        doc.setFont('helvetica', 'italic')
        doc.setFontSize(7)
        doc.setTextColor(30, 41, 59)
        const obsLine = doc.splitTextToSize(`Obs: ${cfg.obs}`, stampCardW - 8)[0] || ''
        doc.text(obsLine, x + 4, y + 36)
      }
      doc.setLineWidth(0.2)
    } else {
      doc.setFillColor(248, 250, 252)
      doc.setDrawColor(148, 163, 184)
      doc.setLineWidth(0.35)
      doc.roundedRect(x, y, stampCardW, stampCardH, 2, 2, 'FD')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7.8)
      doc.setTextColor(51, 65, 85)
      doc.text(cfg.pendingTitle, x + stampCardW / 2, y + 14, { align: 'center' })

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.2)
      doc.setTextColor(100, 116, 139)
      doc.text(cfg.pendingSub, x + stampCardW / 2, y + 20.5, { align: 'center' })
      doc.text('Exclusivo Jefatura de Mantenimiento', x + stampCardW / 2, y + 25.5, { align: 'center' })
      doc.setLineWidth(0.2)
    }
  }

  // Izquierda: Timbre de Validación Envío a Reparación (Azul corporativo)
  drawStampCard(margin, {
    approved: m.envioAprobado,
    bgRgb: [239, 246, 255],
    borderRgb: [2, 132, 199],
    sealRgb: [3, 105, 161],
    titleRgb: [7, 89, 133],
    sealTitle: 'ENVÍO AUTORIZADO',
    sealSub: 'VALIDACIÓN ENVÍO A REPARACIÓN',
    firmante: m.envioFirmante,
    email: m.envioEmail,
    fecha: m.envioFecha,
    codigo: m.envioCodigo,
    obs: m.envioObservacion,
    pendingTitle: 'VALIDACIÓN ENVÍO A REPARACIÓN',
    pendingSub: 'Pendiente de timbre de autorización',
  })

  // Derecha: Timbre V°B° Reparación Conforme (Verde esmeralda)
  drawStampCard(margin + stampCardW + stampGap, {
    approved: m.vbAprobado,
    bgRgb: [236, 253, 245],
    borderRgb: [5, 150, 105],
    sealRgb: [4, 120, 87],
    titleRgb: [6, 95, 70],
    sealTitle: 'V°B° APROBADO',
    sealSub: 'REPARACIÓN CONFORME',
    firmante: m.vbFirmante,
    email: m.vbEmail,
    fecha: m.vbFecha,
    codigo: m.vbCodigo,
    obs: m.vbObservacion,
    pendingTitle: 'V°B° RECEPCIÓN DE REPARACIÓN',
    pendingSub: 'Pendiente de timbre de conformidad',
  })

  y += stampCardH + 4

  // 3 Casillas compactas de firma (23 mm)
  ensureSpace(25)
  const sigGap = 3.5
  const sigW = (contentW - sigGap * 2) / 3
  const sigH = 22.5
  const sigItems = [
    {
      role: 'ENVÍO A REPARACIÓN (AGUACOL)',
      line1: m.envioAprobado ? `${m.envioFirmante} (Timbre Digital)` : m.solicitante,
      line2: m.envioAprobado ? `Autorizado: ${m.envioFecha}` : `AGUACOL · ${m.fechaEmisionCorta}`,
    },
    {
      role: 'RECIBIDO / EJECUTADO (TERCERO)',
      line1: 'Nombre y Firma:',
      line2: 'RUT / Fecha:',
    },
    {
      role: 'V°B° RECEPCIÓN REPARACIÓN',
      line1: m.vbAprobado ? `${m.vbFirmante} (Timbre Digital)` : 'Nombre y Firma:',
      line2: m.vbAprobado ? `Aprobado: ${m.vbFecha}` : 'Fecha Recepción:',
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

  // ---- ÍNDICE COMPACTO DE ARCHIVOS ADJUNTOS EN LA MISMA HOJA ----
  if (m.adjuntos.length > 0) {
    const adjSummaryText = m.adjuntos
      .map((a, idx) => {
        const tag = isAdjuntoPdf(a) ? 'PDF anexado' : isAdjuntoImagen(a) ? 'Foto anexa' : 'Ref. ERP'
        return `${idx + 1}. ${a.nombre_archivo} (${formatBytesLegible(a.tamano_bytes)} · ${tag})`
      })
      .join('   |   ')
    const adjLines = doc.splitTextToSize(adjSummaryText, contentW - 6)
    const adjH = adjLines.length * 3.5 + 6.5
    ensureSpace(adjH + 1)
    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(203, 213, 225)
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

  const basePageCount = doc.getNumberOfPages()
  for (let p = 1; p <= basePageCount; p++) {
    doc.setPage(p)
    doc.setDrawColor(226, 232, 240)
    doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(100, 116, 139)
    doc.text(`AGUACOL · mantenimiento.aguacol.cl · ${m.codigo}`, margin, pageHeight - 6)
    doc.text(`Hoja ${p} de ${basePageCount}`, pageWidth - margin, pageHeight - 6, { align: 'right' })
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
 * Construye el HTML imprimible compacto en 1 hoja A4 (sin máquina interna y con ambos timbres).
 */
export function buildOtDocumentoTerceroHtml(ot, equiposList = [], issuerName = '', adjuntos = []) {
  const m = resolveDocModel(ot, equiposList, issuerName, adjuntos)
  const tituloDoc = m.esTercero
    ? 'ORDEN DE TRABAJO — SERVICIO A TERCERO'
    : 'ORDEN DE TRABAJO DE MANTENIMIENTO'

  const envioCardHtml = m.envioAprobado
    ? `
      <div class="stamp-card stamp-card-envio">
        <div class="stamp-seal stamp-seal-envio">
          <div class="stamp-title">ENVÍO AUTORIZADO</div>
          <div class="stamp-sub">VALIDACIÓN ENVÍO A REPARACIÓN</div>
          <div class="stamp-org">AGUACOL · MANTENIMIENTO</div>
        </div>
        <div class="stamp-meta">
          <strong>${escapeHtml(m.envioFirmante)}</strong> (${escapeHtml(m.envioEmail)})<br />
          Fecha: <strong>${escapeHtml(m.envioFecha)}</strong><br />
          Cód: <code>${escapeHtml(m.envioCodigo)}</code>
          ${m.envioObservacion ? `<div class="stamp-obs">Obs: ${escapeHtml(m.envioObservacion)}</div>` : ''}
        </div>
      </div>`
    : `<div class="stamp-pending"><strong>VALIDACIÓN ENVÍO A REPARACIÓN</strong><span>Pendiente de timbre de autorización</span></div>`

  const vbCardHtml = m.vbAprobado
    ? `
      <div class="stamp-card stamp-card-vb">
        <div class="stamp-seal stamp-seal-vb">
          <div class="stamp-title">V°B° APROBADO</div>
          <div class="stamp-sub">REPARACIÓN CONFORME</div>
          <div class="stamp-org">AGUACOL · MANTENIMIENTO</div>
        </div>
        <div class="stamp-meta">
          <strong>${escapeHtml(m.vbFirmante)}</strong> (${escapeHtml(m.vbEmail)})<br />
          Fecha: <strong>${escapeHtml(m.vbFecha)}</strong><br />
          Cód: <code>${escapeHtml(m.vbCodigo)}</code>
          ${m.vbObservacion ? `<div class="stamp-obs">Obs: ${escapeHtml(m.vbObservacion)}</div>` : ''}
        </div>
      </div>`
    : `<div class="stamp-pending"><strong>V°B° RECEPCIÓN DE REPARACIÓN</strong><span>Pendiente de timbre de conformidad</span></div>`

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
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand-logo-img { height: 42px; width: auto; display: block; border-radius: 6px; background: #fff; padding: 2px; border: 1px solid #cbd5e1; }
    .brand-kicker { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #0369a1; }
    .brand-title { margin: 1px 0 0; font-size: 15px; font-weight: 800; color: #091e3a; }
    .ot-box { text-align: right; background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 7px 12px; min-width: 170px; }
    .ot-code { font-size: 16px; font-weight: 800; color: #091e3a; }
    .ot-meta { font-size: 10.5px; color: #475569; margin-top: 2px; }
    .section { margin-bottom: 11px; }
    .section-title { font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #091e3a; background: #f1f5f9; border-left: 3.5px solid #0284c7; padding: 4px 8px; border-radius: 0 5px 5px 0; margin: 0 0 6px; }
    .grid-pair { display: grid; grid-template-columns: 7fr 3fr; gap: 8px; }
    .field { border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 9px; background: #fff; }
    .field-label { font-size: 9.5px; font-weight: 700; text-transform: uppercase; color: #64748b; }
    .field-value { font-size: 12px; font-weight: 700; color: #0f172a; margin-top: 2px; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10.5px; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; }
    .text-block { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; background: #f8fafc; white-space: pre-wrap; margin-bottom: 6px; }
    .stamps-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px; }
    .stamp-card { border-radius: 8px; padding: 10px; }
    .stamp-card-envio { border: 1.5px solid #0284c7; background: #eff6ff; }
    .stamp-card-vb { border: 1.5px solid #059669; background: #ecfdf5; }
    .stamp-seal { background: #fff; border-radius: 6px; padding: 6px 8px; text-align: center; margin-bottom: 8px; }
    .stamp-seal-envio { border: 2.5px double #0369a1; color: #0369a1; }
    .stamp-seal-vb { border: 2.5px double #047857; color: #047857; }
    .stamp-title { font-size: 12.5px; font-weight: 900; }
    .stamp-sub { font-size: 9px; font-weight: 800; }
    .stamp-org { font-size: 8px; font-weight: 700; border-top: 1px solid #cbd5e1; margin-top: 3px; padding-top: 2px; }
    .stamp-meta { font-size: 10.8px; color: #0f172a; line-height: 1.4; }
    .stamp-obs { font-style: italic; color: #334155; margin-top: 3px; }
    .stamp-pending { border: 1px dashed #94a3b8; background: #f8fafc; color: #64748b; border-radius: 8px; padding: 16px 10px; text-align: center; display: flex; flex-direction: column; justify-content: center; gap: 4px; font-size: 10.5px; }
    .signatures { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
    .sig-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 8px; min-height: 76px; display: flex; flex-direction: column; justify-content: space-between; }
    .sig-role { font-size: 9.5px; font-weight: 800; color: #091e3a; text-transform: uppercase; }
    .sig-line { border-top: 1px solid #64748b; margin-top: 26px; padding-top: 4px; font-size: 10px; color: #475569; }
    .adj-inline-box { border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 6px; padding: 6px 9px; font-size: 11px; color: #334155; }
    .doc-footer { margin-top: 10px; padding-top: 6px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
    @media print { body { background: #fff; padding: 0; } .toolbar { display: none !important; } .sheet { box-shadow: none; border-radius: 0; padding: 0; max-width: none; } }
    @media (max-width: 640px) { .doc-header { flex-direction: column; align-items: stretch; } .ot-box { text-align: left; } .grid-pair, .stamps-grid, .signatures { grid-template-columns: 1fr; } }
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
        <img src="${AGUACOL_LOGO_DATA_URL}" alt="AGUACOL" class="brand-logo-img" />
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
      <h2 class="section-title">3. Trabajo Solicitado</h2>
      <div class="field-label" style="margin-bottom:3px;">Descripción del Trabajo / Necesidad</div>
      <div class="text-block">${escapeHtml(m.trabajo)}</div>
      ${m.alcance ? `<div class="field-label" style="margin-bottom:3px;">Alcance Técnico / Condiciones</div><div class="text-block">${escapeHtml(m.alcance)}</div>` : ''}
      ${m.solucion ? `<div class="field-label" style="margin-bottom:3px;">Reparación / Trabajo Realizado</div><div class="text-block">${escapeHtml(m.solucion)}</div>` : ''}
    </section>

    <section class="section">
      <h2 class="section-title">4. Validación de Envío a Reparación y V°B° de Recepción</h2>
      <div class="stamps-grid">
        ${envioCardHtml}
        ${vbCardHtml}
      </div>
      <div class="signatures">
        <div class="sig-box"><div class="sig-role">Envío a Reparación (AGUACOL)</div><div class="sig-line">${m.envioAprobado ? `<strong>${escapeHtml(m.envioFirmante)} (Timbre Digital)</strong><br />Autorizado: ${escapeHtml(m.envioFecha)}` : `<strong>${escapeHtml(m.solicitante)}</strong><br />AGUACOL · ${escapeHtml(m.fechaEmisionCorta)}`}</div></div>
        <div class="sig-box"><div class="sig-role">Recibido / Ejecutado (Tercero)</div><div class="sig-line">Nombre y Firma: _________________<br />RUT / Fecha: ____________________</div></div>
        <div class="sig-box"><div class="sig-role">V°B° Recepción Reparación</div><div class="sig-line">${m.vbAprobado ? `<strong>${escapeHtml(m.vbFirmante)} (Timbre Digital)</strong><br />Aprobado: ${escapeHtml(m.vbFecha)}` : 'Nombre y Firma: _________________<br />Fecha Recepción: ________________'}</div></div>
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
