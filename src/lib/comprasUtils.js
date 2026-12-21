/**
 * Utilidades y catálogos compartidos del Módulo de Gestión de Materiales y Compras — AGUACOL.
 * Regla obligatoria: valorización exclusivamente a precio real de compra (cero costo promedio)
 * y monedas siempre diferenciadas sin mezclar ni convertir sin respaldo.
 */

export const CATEGORIAS_PROVEEDOR = [
  'Mecánica',
  'Electricidad',
  'Electrónica',
  'Automatización',
  'Neumática',
  'Hidráulica',
  'Refrigeración',
  'Ferretería industrial',
  'Lubricantes',
  'Servicios técnicos',
  'Fabricación y mecanizado',
  'Otros',
]

export const MONEDAS = ['CLP', 'USD', 'EUR']

export const UNIDADES_MEDIDA = ['UND', 'PAR', 'JGO', 'MT', 'KG', 'LT', 'CAJA', 'ROLLO', 'SERV', 'HR']

export const TIPOS_DOC_FACTURA = [
  'Factura',
  'Factura exenta',
  'Boleta',
  'Nota de crédito',
  'Nota de débito',
  'Otro',
]

export const ESTADOS_FACTURA = [
  'Pendiente de clasificación',
  'En revisión',
  'Clasificada',
  'Validada',
]

export const ESTADOS_SOLICITUD_COMPRA = [
  'Borrador',
  'Pendiente de cotización',
  'En cotización',
  'Pendiente de aprobación',
  'Aprobada',
  'Rechazada',
  'Cancelada',
  'Convertida en orden de compra',
]

export const ESTADOS_ORDEN_COMPRA = [
  'Borrador',
  'Pendiente de aprobación',
  'Aprobada',
  'Enviada al proveedor',
  'En preparación',
  'En tránsito',
  'Recepción parcial',
  'Recepción completa',
  'Cerrada',
  'Cancelada',
]

export const ESTADOS_PROPUESTA_REPUESTO = [
  'Pendiente de revisión',
  'Observada',
  'Aprobada',
  'Rechazada',
]

export const CRITICIDADES = ['Baja', 'Media', 'Alta', 'Crítica']
export const PRIORIDADES_COMPRA = ['Baja', 'Media', 'Alta', 'Urgente']

export const TIPOS_MEJORA_ERP = [
  'Nuevo campo',
  'Validación',
  'Flujo',
  'Reporte',
  'Error',
  'Mejora visual',
]

export const ESTADOS_MEJORA_ERP = [
  'Propuesta',
  'En revisión',
  'Aprobada',
  'En desarrollo',
  'Implementada',
  'Rechazada',
]

export const MODULOS_MEJORA_ERP = [
  'Facturas de mantenimiento',
  'Centros de costo',
  'Maestro de proveedores',
  'Maestro y propuestas de repuestos',
  'Solicitudes de compra',
  'Cotizaciones y comparación',
  'Órdenes de compra',
  'Seguimiento y recepción',
  'Indicadores de compras',
  'Inventario / Bodega',
  'Otro',
]

export const NOMENCLATURA_PREFIJOS = [
  { familia: 'Neumática', prefijo: 'REP-NEU', ejemplos: 'EV (Electroválvula), CIL (Cilindro), REG (Regulador), MAN (Manguera)' },
  { familia: 'Electricidad', prefijo: 'REP-ELE', ejemplos: 'PB (Pulsador), CON (Contactor), REL (Relé), VDF (Variador)' },
  { familia: 'Electrónica', prefijo: 'REP-ELN', ejemplos: 'SEN (Sensor), PLC (Módulo PLC), FUE (Fuente)' },
  { familia: 'Mecánica', prefijo: 'REP-MEC', ejemplos: 'ROD (Rodamiento), COR (Correa), GL (Guía lineal), SEL (Sello)' },
  { familia: 'Hidráulica', prefijo: 'REP-HID', ejemplos: 'MAN (Manguera), VAL (Válvula), BOM (Bomba), FIL (Filtro)' },
  { familia: 'Refrigeración', prefijo: 'REP-REF', ejemplos: 'CHI (Chiller), BOM (Bomba), TER (Termostato), VAL (Válvula)' },
  { familia: 'Lubricación', prefijo: 'REP-LUB', ejemplos: 'ACE (Aceite), GRA (Grasa), FIL (Filtro)' },
]

export function formatMoney(amount, currency = 'CLP') {
  const n = Number(amount)
  if (!Number.isFinite(n)) return '—'
  const cur = MONEDAS.includes(currency) ? currency : 'CLP'
  const decimals = cur === 'CLP' ? 0 : 2
  const formatted = new Intl.NumberFormat('es-CL', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n)
  return cur === 'CLP' ? `$${formatted} CLP` : `${formatted} ${cur}`
}

export function sumByCurrency(items, getAmount, getCurrency = (x) => x.moneda || 'CLP') {
  const map = {}
  for (const it of items || []) {
    const cur = getCurrency(it) || 'CLP'
    const val = Number(getAmount(it)) || 0
    map[cur] = (map[cur] || 0) + val
  }
  return Object.entries(map)
    .filter(([, total]) => total !== 0 || Object.keys(map).length === 1)
    .sort(([a], [b]) => a.localeCompare(b))
}

export function formatDateCL(iso) {
  if (!iso) return '—'
  const s = String(iso).slice(0, 10)
  const parts = s.split('-')
  if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`
  return s
}

export function todayISO() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function readAttachmentFile(file, maxMb = 5) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve(null)
    if (file.size > maxMb * 1024 * 1024) {
      return reject(new Error(`El archivo "${file.name}" supera el límite de ${maxMb} MB.`))
    }
    const reader = new FileReader()
    reader.onload = () => {
      resolve({
        nombre: file.name,
        tipo: file.type || 'application/octet-stream',
        tamano: file.size,
        data: String(reader.result || ''),
        fecha: new Date().toISOString(),
      })
    }
    reader.onerror = () => reject(new Error('No se pudo leer el archivo adjunto.'))
    reader.readAsDataURL(file)
  })
}

export function downloadBase64File(filename, dataUrl) {
  if (!dataUrl) return
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = filename || 'documento'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export function badgeToneForStatus(status) {
  const s = String(status || '').toLowerCase()
  if (
    s.includes('aprobada') ||
    s.includes('validada') ||
    s.includes('completa') ||
    s.includes('implementada') ||
    s === 'activo' ||
    s === 'cerrada' ||
    s === 'clasificada'
  ) {
    return 'ok'
  }
  if (s.includes('rechazada') || s.includes('cancelada') || s === 'inactivo') {
    return 'danger'
  }
  if (s.includes('pendiente') || s.includes('revisión') || s.includes('observada') || s.includes('parcial') || s.includes('cotización')) {
    return 'warn'
  }
  return 'info'
}
