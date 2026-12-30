import { jsPDF } from 'jspdf'
import { AGUACOL_LOGO_DATA_URL } from './aguacolLogoData'
import { formatMoney, formatDateCL } from './comprasUtils'
import { formatFechaHora } from './fechas.js'

/**
 * Genera el PDF corporativo de la Orden de Compra de Mantenimiento V1 — AGUACOL.
 * - Incluye logotipo corporativo, encabezado, proveedor, detalle, totales y trazabilidad.
 * - Si la OC es Borrador o Pendiente de aprobación, imprime una marca destacada
 *   "BORRADOR — DOCUMENTO NO AUTORIZADO".
 */
export function descargarOrdenCompraPdf({
  oc,
  items = [],
  proveedor = null,
  centroCosto = null,
  solicitud = null,
  cotizacion = null,
  equipo = null,
  ordenTrabajo = null,
}) {
  if (!oc) return
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const margin = 12
  const contentW = pageW - margin * 2
  const isNoAutorizado = ['Borrador', 'Pendiente de aprobación', 'Cancelada'].includes(oc.estado)

  // Encabezado corporativo azul
  doc.setFillColor(10, 37, 64)
  doc.rect(0, 0, pageW, 28, 'F')

  try {
    doc.addImage(AGUACOL_LOGO_DATA_URL, 'PNG', margin, 4.5, 42, 18.5)
  } catch {
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(14)
    doc.text('AGUACOL', margin, 16)
  }

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('ORDEN DE COMPRA DE MANTENIMIENTO', pageW - margin, 11.5, { align: 'right' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.text(`N.° ${oc.codigo || 'BORRADOR'}   |   Emisión: ${formatDateCL(oc.fecha_emision)}`, pageW - margin, 18, { align: 'right' })
  doc.setFontSize(8.5)
  doc.text(`Estado: ${oc.estado || 'Borrador'}   |   Moneda: ${oc.moneda || 'CLP'}`, pageW - margin, 23.5, { align: 'right' })

  let y = 33

  // Franja de advertencia obligatoria para borradores no autorizados
  if (isNoAutorizado) {
    doc.setFillColor(254, 226, 226)
    doc.setDrawColor(220, 38, 38)
    doc.roundedRect(margin, y, contentW, 10, 2, 2, 'FD')
    doc.setTextColor(185, 28, 28)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.text(
      oc.estado === 'Cancelada'
        ? 'DOCUMENTO CANCELADO — SIN VALIDEZ COMERCIAL'
        : 'BORRADOR NO AUTORIZADO — NO VÁLIDO PARA ENVÍO A PROVEEDOR',
      pageW / 2,
      y + 6.5,
      { align: 'center' }
    )
    y += 13
  }

  // Bloques: Datos del Proveedor (izquierda) y Datos de Compra (derecha)
  const colW = (contentW - 4) / 2
  doc.setDrawColor(203, 213, 225)
  doc.setFillColor(248, 250, 252)
  doc.roundedRect(margin, y, colW, 34, 2, 2, 'FD')
  doc.roundedRect(margin + colW + 4, y, colW, 34, 2, 2, 'FD')

  doc.setTextColor(10, 37, 64)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.text('PROVEEDOR', margin + 3, y + 5.5)
  doc.text('CONDICIONES Y DESTINO', margin + colW + 7, y + 5.5)

  doc.setFont('helvetica', 'normal')
  doc.setTextColor(30, 41, 59)
  doc.setFontSize(8)
  const provLines = [
    `Razón social: ${proveedor?.razon_social || '—'}`,
    `RUT: ${proveedor?.rut_identificador || '—'}`,
    `Contacto: ${proveedor?.contacto || '—'}`,
    `Teléfono: ${proveedor?.telefono || '—'}`,
    `Correo: ${proveedor?.email || '—'}`,
  ]
  provLines.forEach((line, i) => {
    doc.text(doc.splitTextToSize(line, colW - 6)[0] || '', margin + 3, y + 11 + i * 4.5)
  })

  const condLines = [
    `Solicitante: ${oc.solicitante_nombre || '—'}`,
    `Centro de costo: ${centroCosto ? `${centroCosto.codigo} — ${centroCosto.nombre}` : '—'}`,
    `Condición de pago: ${oc.condicion_pago || '—'}`,
    `Entrega requerida: ${formatDateCL(oc.fecha_entrega_requerida)}`,
    `Dirección: ${oc.direccion_entrega || 'Planta AGUACOL'}`,
  ]
  condLines.forEach((line, i) => {
    doc.text(doc.splitTextToSize(line, colW - 6)[0] || '', margin + colW + 7, y + 11 + i * 4.5)
  })

  y += 39

  // Tabla de detalle
  doc.setFillColor(15, 23, 42)
  doc.rect(margin, y, contentW, 7, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.8)

  const cols = [
    { label: 'Código', x: margin + 2, w: 26 },
    { label: 'Descripción', x: margin + 29, w: 68 },
    { label: 'Cant.', x: margin + 98, w: 14, align: 'right' },
    { label: 'Und.', x: margin + 114, w: 12 },
    { label: 'P. Unitario', x: margin + 127, w: 23, align: 'right' },
    { label: 'Desc.', x: margin + 151, w: 15, align: 'right' },
    { label: 'Subtotal', x: margin + 167, w: 19, align: 'right' },
  ]
  cols.forEach((c) => {
    doc.text(c.label, c.align === 'right' ? c.x + c.w : c.x, y + 4.8, { align: c.align || 'left' })
  })
  y += 7

  doc.setFont('helvetica', 'normal')
  doc.setTextColor(30, 41, 59)
  doc.setFontSize(7.8)

  if (items.length === 0) {
    doc.text('Sin ítems registrados.', margin + 3, y + 5.5)
    y += 8
  } else {
    items.forEach((it, idx) => {
      if (y > pageH - 55) {
        doc.addPage()
        y = 18
      }
      const descLines = doc.splitTextToSize(String(it.descripcion || '—'), 66)
      const rowH = Math.max(6.5, descLines.length * 4 + 2.5)
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252)
        doc.rect(margin, y, contentW, rowH, 'F')
      }
      doc.setDrawColor(226, 232, 240)
      doc.line(margin, y + rowH, margin + contentW, y + rowH)

      doc.text(String(it.codigo_repuesto || '—').slice(0, 16), cols[0].x, y + 4.5)
      doc.text(descLines, cols[1].x, y + 4.5)
      doc.text(String(it.cantidad ?? 0), cols[2].x + cols[2].w, y + 4.5, { align: 'right' })
      doc.text(String(it.unidad_medida || 'UND'), cols[3].x, y + 4.5)
      doc.text(formatMoney(it.precio_unitario, oc.moneda).replace(` ${oc.moneda}`, ''), cols[4].x + cols[4].w, y + 4.5, { align: 'right' })
      doc.text(formatMoney(it.descuento || 0, oc.moneda).replace(` ${oc.moneda}`, ''), cols[5].x + cols[5].w, y + 4.5, { align: 'right' })
      doc.text(formatMoney(it.subtotal, oc.moneda).replace(` ${oc.moneda}`, ''), cols[6].x + cols[6].w, y + 4.5, { align: 'right' })
      y += rowH
    })
  }

  y += 5

  // Totales a la derecha y Observaciones a la izquierda
  const totBoxW = 68
  const obsBoxW = contentW - totBoxW - 4
  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(203, 213, 225)
  doc.roundedRect(margin, y, obsBoxW, 25, 2, 2, 'FD')
  doc.roundedRect(margin + obsBoxW + 4, y, totBoxW, 25, 2, 2, 'FD')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(10, 37, 64)
  doc.text('OBSERVACIONES', margin + 3, y + 5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(51, 65, 85)
  const obsLines = doc.splitTextToSize(oc.observaciones || 'Sin observaciones adicionales.', obsBoxW - 6)
  doc.text(obsLines.slice(0, 4), margin + 3, y + 10)

  const txLabel = margin + obsBoxW + 7
  const txVal = margin + contentW - 3
  doc.setFontSize(8.2)
  doc.setTextColor(51, 65, 85)
  doc.text('Valor neto:', txLabel, y + 6)
  doc.text(formatMoney(oc.valor_neto, oc.moneda), txVal, y + 6, { align: 'right' })
  doc.text('Descuentos:', txLabel, y + 11)
  doc.text(formatMoney(oc.descuentos || 0, oc.moneda), txVal, y + 11, { align: 'right' })
  doc.text('Impuestos (IVA):', txLabel, y + 16)
  doc.text(formatMoney(oc.impuestos || 0, oc.moneda), txVal, y + 16, { align: 'right' })

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(10, 37, 64)
  doc.text('VALOR TOTAL:', txLabel, y + 22.5)
  doc.text(formatMoney(oc.valor_total, oc.moneda), txVal, y + 22.5, { align: 'right' })

  y += 30

  // Bloque de Trazabilidad y Aprobación
  doc.setFillColor(241, 245, 249)
  doc.roundedRect(margin, y, contentW, 26, 2, 2, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(10, 37, 64)
  doc.text('TRAZABILIDAD Y AUTORIZACIÓN', margin + 3, y + 5.5)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.8)
  doc.setTextColor(30, 41, 59)
  doc.text(`Solicitud compra: ${solicitud?.codigo || '—'}`, margin + 3, y + 11)
  doc.text(`Cotización selecc.: ${cotizacion?.numero_cotizacion || '—'}`, margin + 3, y + 15.5)
  doc.text(`Equipo asociado: ${equipo?.nombre || '—'}`, margin + 3, y + 20)
  doc.text(`OT asociada: ${ordenTrabajo ? (ordenTrabajo.codigo_ot || `OT-${ordenTrabajo.numero_ot}`) : '—'}`, margin + 3, y + 24)

  const midX = margin + contentW / 2 + 2
  doc.text(`Creado por: ${oc.creado_por_nombre || '—'}`, midX, y + 11)
  doc.text(
    `Aprobado por: ${oc.aprobado_por_nombre || (isNoAutorizado ? 'PENDIENTE DE APROBACIÓN' : 'Jefatura Mantenimiento')}`,
    midX,
    y + 15.5
  )
  doc.text(`Fecha aprobación: ${oc.fecha_aprobacion ? formatDateCL(oc.fecha_aprobacion) : '—'}`, midX, y + 20)
  if (oc.observaciones_aprobacion) {
    doc.text(doc.splitTextToSize(`Nota aprob.: ${oc.observaciones_aprobacion}`, contentW / 2 - 5)[0] || '', midX, y + 24)
  }

  // Marca de agua diagonal para borradores
  if (isNoAutorizado) {
    doc.setTextColor(220, 38, 38)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(26)
    doc.text('BORRADOR - NO AUTORIZADO', pageW / 2, pageH / 2 + 25, { align: 'center', angle: 32 })
  }

  // Pie de página
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.2)
  doc.setTextColor(100, 116, 139)
  doc.text(
    `ERP Mantenimiento AGUACOL · Documento ${oc.codigo || 'BORRADOR'} · Generado el ${formatFechaHora(new Date())}`,
    pageW / 2,
    pageH - 7,
    { align: 'center' }
  )

  const safeCode = String(oc.codigo || 'BORRADOR').replace(/[^A-Z0-9_-]/gi, '-')
  const suffix = isNoAutorizado ? '-BORRADOR' : ''
  doc.save(`${safeCode}${suffix}.pdf`)
}
