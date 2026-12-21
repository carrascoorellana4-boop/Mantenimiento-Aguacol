/**
 * Reconocimiento de Facturas Electrónicas emitidas en Chile desde fotografía.
 * Estrategia híbrida 100% en navegador (sin claves API externas):
 *   1. Intenta leer el Timbre Electrónico SII (PDF417 TED XML) vía BarcodeDetector nativo
 *      cuando el dispositivo/navegador lo soporta (precisión 100% en Folio, RUT, Fecha y Total).
 *   2. Ejecuta OCR en español (tesseract.js) sobre la imagen preprocesada (escala de grises y contraste)
 *      con parser especializado en formatos SII Chile (RUT Módulo 11, Folio, Fechas en español, Neto/IVA/Total e ítems).
 *   3. Informa explícitamente qué campos se detectaron y qué campos faltan para que la usuaria los complete.
 */

// RUTs conocidos del receptor (AGUACOL) para no confundirlos con el RUT del proveedor emisor
const AGUACOL_RUTS_NORM = new Set(['761555669'])

const MESES_ES = {
  ene: '01', enero: '01',
  feb: '02', febrero: '02',
  mar: '03', marzo: '03',
  abr: '04', abril: '04',
  may: '05', mayo: '05',
  jun: '06', junio: '06',
  jul: '07', julio: '07',
  ago: '08', agosto: '08',
  sep: '09', sept: '09', septiembre: '09', setiembre: '09',
  oct: '10', octubre: '10',
  nov: '11', noviembre: '11',
  dic: '12', diciembre: '12',
}

const SII_TD_MAP = {
  '33': 'Factura',
  '34': 'Factura exenta',
  '39': 'Boleta',
  '41': 'Boleta',
  '56': 'Nota de débito',
  '61': 'Nota de crédito',
}

export function normalizarRut(rut) {
  return String(rut || '').replace(/[^0-9kK]/g, '').toUpperCase()
}

export function formatearRut(rut) {
  const clean = normalizarRut(rut)
  if (clean.length < 2) return String(rut || '').trim().toUpperCase()
  const cuerpo = clean.slice(0, -1)
  const dv = clean.slice(-1)
  const conPuntos = cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${conPuntos}-${dv}`
}

export function validarRutChileno(rut) {
  const clean = normalizarRut(rut)
  if (clean.length < 7 || clean.length > 9) return false
  const cuerpo = clean.slice(0, -1)
  const dv = clean.slice(-1)
  if (!/^\d+$/.test(cuerpo)) return false
  let suma = 0
  let mult = 2
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * mult
    mult = mult === 7 ? 2 : mult + 1
  }
  const resto = 11 - (suma % 11)
  const esperado = resto === 11 ? '0' : resto === 10 ? 'K' : String(resto)
  return dv === esperado
}

function parseMontoChileno(raw) {
  if (raw === null || raw === undefined) return null
  const cleaned = String(raw)
    .replace(/\$/g, '')
    .replace(/\s+/g, '')
    .replace(/O/gi, '0')
    .trim()
  if (!cleaned) return null
  // En Chile el punto separa miles (ej. 1.250.000) y la coma separa decimales (ej. 12.500,50)
  let norm = cleaned
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(norm)) {
    norm = norm.replace(/\./g, '').replace(',', '.')
  } else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(norm)) {
    norm = norm.replace(/,/g, '')
  } else {
    norm = norm.replace(/\./g, '').replace(',', '.')
  }
  const num = Number(norm)
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : null
}

function parseFechaChilena(text) {
  if (!text) return null
  const s = String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

  // YYYY-MM-DD
  const mIso = s.match(/\b(20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b/)
  if (mIso) {
    return `${mIso[1]}-${String(mIso[2]).padStart(2, '0')}-${String(mIso[3]).padStart(2, '0')}`
  }

  // DD-MM-YYYY o DD/MM/YYYY
  const mDmy = s.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2})\b/)
  if (mDmy) {
    return `${mDmy[3]}-${String(mDmy[2]).padStart(2, '0')}-${String(mDmy[1]).padStart(2, '0')}`
  }

  // "21 de diciembre de 2026" o "21 DIC 2026"
  const mEs = s.match(/\b(0?[1-9]|[12]\d|3[01])\s*(?:de\s+)?([a-z]{3,12})\.?\s*(?:de(?:l)?\s+)?(20\d{2})\b/i)
  if (mEs) {
    const mes = MESES_ES[mEs[2].toLowerCase()]
    if (mes) {
      return `${mEs[3]}-${mes}-${String(mEs[1]).padStart(2, '0')}`
    }
  }
  return null
}

function parseSiiTedXml(rawXml) {
  if (!rawXml || !/<DD>/i.test(rawXml)) return null
  const tag = (name) => {
    const m = rawXml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'i'))
    return m ? m[1].trim() : null
  }
  const td = tag('TD')
  const folio = tag('F')
  const rutEmisor = tag('RE')
  const fechaEmision = tag('FE')
  const montoTotal = tag('MNT')
  const primerItem = tag('IT1')
  return {
    origen: 'Timbre Electrónico SII (PDF417)',
    tipo_documento: (td && SII_TD_MAP[td]) || null,
    numero_documento: folio ? folio.replace(/\D/g, '') : null,
    rut_emisor: rutEmisor && validarRutChileno(rutEmisor) ? formatearRut(rutEmisor) : null,
    fecha_emision: fechaEmision ? parseFechaChilena(fechaEmision) : null,
    valor_total: montoTotal ? parseMontoChileno(montoTotal) : null,
    primer_item: primerItem || null,
  }
}

async function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('No se pudo cargar la fotografía seleccionada.'))
    }
    img.src = url
  })
}

function preprocessCanvasForOcr(img) {
  const maxW = 1800
  const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : Math.min(2, Math.max(1, 1400 / Math.max(1, img.naturalWidth)))
  const w = Math.round(img.naturalWidth * scale)
  const h = Math.round(img.naturalHeight * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)

  // Escala de grises + realce suave de contraste para mejorar OCR en boletas/facturas impresas
  const imgData = ctx.getImageData(0, 0, w, h)
  const d = imgData.data
  const contrast = 1.32
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    const adj = Math.max(0, Math.min(255, (gray - 128) * contrast + 128))
    d[i] = adj
    d[i + 1] = adj
    d[i + 2] = adj
  }
  ctx.putImageData(imgData, 0, 0)
  return canvas
}

function compressPhotoForAttachment(img, originalName) {
  const maxSide = 1600
  const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * ratio))
  const h = Math.max(1, Math.round(img.naturalHeight * ratio))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)
  const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
  const baseName = String(originalName || 'factura-foto').replace(/\.[^.]+$/, '')
  return {
    nombre: `${baseName}.jpg`,
    data: dataUrl,
  }
}

async function tryReadSiiBarcode(img) {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return null
  try {
    const formats = await window.BarcodeDetector.getSupportedFormats()
    if (!formats.includes('pdf417')) return null
    const detector = new window.BarcodeDetector({ formats: ['pdf417'] })
    const codes = await detector.detect(img)
    for (const c of codes || []) {
      const parsed = parseSiiTedXml(c.rawValue || '')
      if (parsed) return parsed
    }
  } catch {
    // Fallback silencioso a OCR
  }
  return null
}

/**
 * Parser especializado para texto OCR de facturas tributarias emitidas en Chile (SII).
 */
export function parseFacturaChilena(rawText, tedData = null, proveedores = []) {
  const text = String(rawText || '')
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const upperFull = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()

  // 1. Tipo de documento SII
  let tipo_documento = tedData?.tipo_documento || null
  if (!tipo_documento) {
    if (/NOTA\s+DE\s+CREDITO/.test(upperFull)) tipo_documento = 'Nota de crédito'
    else if (/NOTA\s+DE\s+DEBITO/.test(upperFull)) tipo_documento = 'Nota de débito'
    else if (/FACTURA\s+(?:NO\s+AFECTA|EXENTA)/.test(upperFull)) tipo_documento = 'Factura exenta'
    else if (/BOLETA\s+ELECTRONICA|BOLETA\s+DE\s+VENTA/.test(upperFull)) tipo_documento = 'Boleta'
    else if (/FACTURA\s+ELECTRONICA|FACTURA\s+AFECTA|FACTURA/.test(upperFull)) tipo_documento = 'Factura'
  }

  // 2. RUT Emisor (filtrando RUT receptor / AGUACOL y validando Módulo 11)
  let rut_emisor = tedData?.rut_emisor || null
  if (!rut_emisor) {
    const rutMatches = [...text.matchAll(/\b(\d{1,2}\.?\d{3}\.?\d{3}\s*[-–—]\s*[0-9kK])\b/g)]
    const validRuts = []
    for (const m of rutMatches) {
      const norm = normalizarRut(m[1])
      if (validarRutChileno(norm) && !AGUACOL_RUTS_NORM.has(norm)) {
        const formatted = formatearRut(norm)
        if (!validRuts.includes(formatted)) validRuts.push(formatted)
      }
    }
    if (validRuts.length > 0) {
      rut_emisor = validRuts[0]
    }
  }

  // 3. Folio / Número de documento
  let numero_documento = tedData?.numero_documento || null
  if (!numero_documento) {
    const folioPatterns = [
      /(?:FACTURA\s+ELECTRONICA|FACTURA\s+EXENTA|BOLETA\s+ELECTRONICA|NOTA\s+DE\s+CREDITO|NOTA\s+DE\s+DEBITO)[\s\S]{0,60}?N[°ºo.]\s*[:#]?\s*([0-9]{1,10})/i,
      /\bFOLIO\s*[:#N°º.]*\s*([0-9]{1,10})\b/i,
      /\bN[°º]\s*[:#]?\s*([0-9]{2,10})\b/i,
    ]
    for (const rx of folioPatterns) {
      const m = text.match(rx)
      if (m && m[1]) {
        numero_documento = m[1].replace(/\D/g, '')
        break
      }
    }
  }

  // 4. Fechas (emisión y vencimiento)
  let fecha_emision = tedData?.fecha_emision || null
  let fecha_vencimiento = null
  for (const line of lines) {
    const up = line.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    if (!fecha_vencimiento && /VENCIMIENTO|VENCE/.test(up)) {
      const fv = parseFechaChilena(line)
      if (fv) fecha_vencimiento = fv
    } else if (!fecha_emision && /FECHA\s*(?:DE\s*)?EMISION|EMITID|FECHA\s*:/.test(up)) {
      const fe = parseFechaChilena(line)
      if (fe) fecha_emision = fe
    }
  }
  if (!fecha_emision) {
    for (const line of lines.slice(0, 28)) {
      const fe = parseFechaChilena(line)
      if (fe && fe !== fecha_vencimiento) {
        fecha_emision = fe
        break
      }
    }
  }

  // 5. Razón social del emisor (encabezado superior)
  let razon_social_detectada = null
  const ignoreTop = /R\.?U\.?T\.?|FACTURA|ELECTRONICA|BOLETA|NOTA\s+DE|S\.?I\.?I\.?|FOLIO|N[°º]|FECHA|SEÑOR|SENOR|GIRO|DIRECCION|COMUNA|CIUDAD|TIMBRE/i
  for (const line of lines.slice(0, 10)) {
    if (line.length >= 4 && !ignoreTop.test(line) && /[A-Za-zÁÉÍÓÚÑ]{3,}/.test(line)) {
      razon_social_detectada = line.slice(0, 120)
      break
    }
  }

  // Coincidencia automática contra el maestro de proveedores
  let proveedor_match = null
  if (rut_emisor) {
    const targetRut = normalizarRut(rut_emisor)
    proveedor_match = proveedores.find((p) => normalizarRut(p.rut_identificador) === targetRut) || null
  }
  if (!proveedor_match && razon_social_detectada) {
    const rLow = razon_social_detectada.toLowerCase()
    proveedor_match =
      proveedores.find((p) => {
        const pn = String(p.razon_social || '').toLowerCase()
        return pn.length >= 4 && (rLow.includes(pn) || pn.includes(rLow.slice(0, 14)))
      }) || null
  }

  // 6. Montos (Neto, IVA 19%, Total)
  let valor_neto = null
  let iva = null
  let valor_total = tedData?.valor_total ?? null

  const extractLastAmount = (line) => {
    const matches = [...line.matchAll(/\$?\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{3,10})\b/g)]
    if (!matches.length) return null
    return parseMontoChileno(matches[matches.length - 1][1])
  }

  for (const line of lines) {
    const up = line.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    if (valor_neto === null && /\b(?:MONTO\s+)?NETO\b|\bMONTO\s+EXENTO\b|\bEXENTO\b/.test(up) && !/TOTAL/.test(up)) {
      const m = extractLastAmount(line)
      if (m !== null) valor_neto = m
    }
    if (iva === null && /\bI\.?\s*V\.?\s*A\.?\b/.test(up)) {
      // Evitar capturar el "19" de "19%" tomando el último monto de la línea
      const sinPct = line.replace(/19\s*%/g, '')
      const m = extractLastAmount(sinPct)
      if (m !== null) iva = m
    }
    if (/\b(?:MONTO\s+)?TOTAL\b/.test(up) && !/SUB\s*TOTAL/.test(up)) {
      const m = extractLastAmount(line)
      if (m !== null && (valor_total === null || m >= (valor_neto || 0))) {
        valor_total = m
      }
    }
  }

  // Recálculo asistido si falta 1 de los 3 montos en Factura afecta CLP
  let montosCalculados = false
  if (tipo_documento === 'Factura exenta' && valor_total !== null && valor_neto === null) {
    valor_neto = valor_total
    iva = 0
    montosCalculados = true
  } else if (valor_neto !== null && iva !== null && valor_total === null) {
    valor_total = valor_neto + iva
    montosCalculados = true
  } else if (valor_total !== null && valor_neto !== null && iva === null && valor_total >= valor_neto) {
    iva = valor_total - valor_neto
    montosCalculados = true
  } else if (valor_total !== null && valor_neto === null && iva === null && (!tipo_documento || tipo_documento === 'Factura')) {
    valor_neto = Math.round(valor_total / 1.19)
    iva = valor_total - valor_neto
    montosCalculados = true
  }

  // 7. Detección preliminar de ítems (líneas con cantidad + descripción + monto, o <IT1> del Timbre SII)
  const itemsDetectados = []
  const startIdx = lines.findIndex((l) => /DESCRIPCI[ÓO]N|DETALLE|GLOSA|CANTIDAD/i.test(l))
  const endIdx = lines.findIndex((l, i) => i > Math.max(0, startIdx) && /MONTO\s+NETO|SUBTOTAL|I\.?V\.?A\.?|SON\s*:|TIMBRE/i.test(l))
  if (startIdx >= 0) {
    const slice = lines.slice(startIdx + 1, endIdx > startIdx ? endIdx : startIdx + 15)
    for (const ln of slice) {
      // Patrón típico: "2 RODAMIENTO 6205 12.500 25.000" o "RODAMIENTO 6205 2 12.500 25.000"
      const m1 = ln.match(/^(\d+(?:[.,]\d+)?)\s+([A-Za-zÁÉÍÓÚÑ0-9/\-.,\s]{4,80}?)\s+\$?\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{3,9})(?:\s+\$?\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{3,9}))?$/)
      if (m1) {
        const cant = Number(m1[1].replace(',', '.')) || 1
        const desc = m1[2].trim()
        const p1 = parseMontoChileno(m1[3]) || 0
        const p2 = m1[4] ? parseMontoChileno(m1[4]) : null
        const pu = p2 !== null ? p1 : (cant > 0 ? Math.round(p1 / cant) : p1)
        if (desc.length >= 3 && pu >= 0) {
          itemsDetectados.push({
            descripcion_original: desc,
            cantidad: cant,
            precio_unitario: pu,
          })
        }
      }
    }
  }
  if (itemsDetectados.length === 0 && tedData?.primer_item) {
    itemsDetectados.push({
      descripcion_original: tedData.primer_item,
      cantidad: 1,
      precio_unitario: valor_neto ?? valor_total ?? 0,
    })
  }

  // 8. Balance explícito de campos encontrados vs faltantes (para que Ángela complete los faltantes)
  const found = []
  const missing = []

  if (tipo_documento) found.push(`Tipo: ${tipo_documento}`)
  else missing.push({ field: 'tipo_documento', label: 'Tipo de documento' })

  if (numero_documento) found.push(`Folio N.° ${numero_documento}`)
  else missing.push({ field: 'numero_documento', label: 'Número / Folio de factura' })

  if (rut_emisor) found.push(`RUT Emisor: ${rut_emisor}`)
  else missing.push({ field: 'rut_proveedor', label: 'RUT del proveedor emisor' })

  if (proveedor_match) found.push(`Proveedor en maestro: ${proveedor_match.razon_social}`)
  else missing.push({
    field: 'proveedor_id',
    label: razon_social_detectada
      ? `Proveedor no registrado aún ("${razon_social_detectada}") — selecciónalo o agrégalo con "+ Nuevo proveedor"`
      : 'Proveedor del maestro',
  })

  if (fecha_emision) found.push(`Fecha emisión: ${fecha_emision}`)
  else missing.push({ field: 'fecha_emision', label: 'Fecha de emisión' })

  if (valor_total !== null) {
    found.push(`Montos CLP${montosCalculados ? ' (verificar Neto/IVA)' : ''}: Total $${valor_total.toLocaleString('es-CL')}`)
  } else {
    missing.push({ field: 'valor_total', label: 'Montos (Neto, IVA y Total)' })
  }

  if (itemsDetectados.length > 0) {
    found.push(`${itemsDetectados.length} ítem(s) preliminar(es)`)
  } else {
    missing.push({ field: 'items', label: 'Detalle de ítems (descripción, cantidad y precio unitario)' })
  }

  // Centro de costo nunca se inventa automáticamente (regla de negocio)
  missing.push({ field: 'centro_costo', label: 'Centro de costo de cada ítem (clasificación manual)' })

  return {
    origen_ted: Boolean(tedData),
    tipo_documento,
    numero_documento,
    rut_emisor,
    razon_social_detectada,
    proveedor_match,
    fecha_emision,
    fecha_vencimiento,
    moneda: 'CLP',
    valor_neto,
    iva,
    valor_total,
    items: itemsDetectados,
    found,
    missing,
    rawText: text,
  }
}

/**
 * Ejecuta el reconocimiento completo desde un archivo de imagen (cámara o galería).
 */
export async function reconocerFacturaChilenaDesdeFoto(file, proveedores = [], onProgress = () => {}) {
  onProgress({ step: 'Preparando fotografía de factura chilena…', pct: 8 })
  const img = await loadImageFromFile(file)
  const attachment = compressPhotoForAttachment(img, file.name)

  onProgress({ step: 'Buscando Timbre Electrónico SII (PDF417)…', pct: 20 })
  const tedData = await tryReadSiiBarcode(img)

  onProgress({ step: 'Optimizando contraste para lectura OCR…', pct: 32 })
  const canvas = preprocessCanvasForOcr(img)

  let ocrText = ''
  try {
    onProgress({ step: 'Cargando motor OCR en español…', pct: 42 })
    const { createWorker } = await import('tesseract.js')
    const worker = await createWorker('spa', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text' && typeof m.progress === 'number') {
          onProgress({
            step: `Leyendo datos de la factura chilena… ${Math.round(m.progress * 100)}%`,
            pct: Math.min(95, 45 + Math.round(m.progress * 50)),
          })
        }
      },
    })
    const { data } = await worker.recognize(canvas)
    ocrText = data?.text || ''
    await worker.terminate()
  } catch (ocrErr) {
    if (!tedData) {
      throw new Error(`No se pudo leer el texto de la fotografía (${ocrErr.message || 'error OCR'}). La foto igual quedó adjunta para ingreso manual.`)
    }
  }

  onProgress({ step: 'Analizando campos tributarios SII Chile…', pct: 98 })
  const parsed = parseFacturaChilena(ocrText, tedData, proveedores)
  onProgress({ step: 'Reconocimiento finalizado', pct: 100 })

  return {
    ...parsed,
    attachment,
  }
}
