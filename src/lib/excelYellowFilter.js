/**
 * Utilidad liviana (sin importar xlsx en el bundle principal) para detectar filas
 * destacadas en amarillo en planillas Excel (.xlsx / .xls) leídas con SheetJS
 * (`XLSX.read(data, { type: 'array', cellStyles: true })`).
 */

// Índices de la paleta estándar de Excel (BIFF/OOXML) correspondientes a tonos amarillos / dorados
const EXCEL_YELLOW_INDEXED_COLORS = new Set([5, 13, 26, 34, 43, 44, 51])

/**
 * Convierte índice de columna base 0 (0 -> "A", 25 -> "Z", 26 -> "AA") + fila base 0 a dirección A1.
 */
function encodeCellA1(rowIdx, colIdx) {
  let col = ''
  let n = colIdx + 1
  while (n > 0) {
    const rem = (n - 1) % 26
    col = String.fromCharCode(65 + rem) + col
    n = Math.floor((n - 1) / 26)
  }
  return `${col}${rowIdx + 1}`
}

/**
 * Determina si un código hexadecimal RGB/ARGB corresponde visualmente a un tono amarillo/dorado de resaltado.
 * Acepta formatos "FFFF00", "#FFFF00", "FFFFFF00", "FFF2CC", "FFE699", "FFD966", "FFC000", etc.
 */
export function isYellowRgbHex(rawHex) {
  if (!rawHex || typeof rawHex !== 'string') return false
  let hex = rawHex.trim().replace(/^#/, '').toUpperCase()

  // Si incluye canal alfa (AARRGGBB)
  if (hex.length === 8) {
    const alpha = hex.slice(0, 2)
    if (alpha === '00') return false // totalmente transparente
    hex = hex.slice(2)
  }

  if (!/^[0-9A-F]{6}$/.test(hex)) return false

  const r = parseInt(hex.slice(0, 2), 16)
  const g = parseInt(hex.slice(2, 4), 16)
  const b = parseInt(hex.slice(4, 6), 16)

  // Un amarillo de resaltado en Excel siempre tiene rojo y verde altos, y azul significativamente menor
  if (r < 180 || g < 150) return false
  if (r - b < 35 || g - b < 25) return false

  // Conversión a HSL para validar matiz amarillo/dorado (38° a 72°), saturación y luminosidad
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const delta = max - min

  if (delta === 0) return false

  let hue = 0
  if (max === rn) {
    hue = ((gn - bn) / delta) % 6
  } else if (max === gn) {
    hue = (bn - rn) / delta + 2
  } else {
    hue = (rn - gn) / delta + 4
  }
  hue = Math.round(hue * 60)
  if (hue < 0) hue += 360

  const lightness = (max + min) / 2
  const saturation = delta / (1 - Math.abs(2 * lightness - 1))

  return hue >= 38 && hue <= 72 && saturation >= 0.35 && lightness >= 0.35 && lightness <= 0.96
}

/**
 * Evalúa un objeto de color de SheetJS ({ rgb, indexed, theme, tint }).
 */
export function isColorObjYellow(colorObj) {
  if (!colorObj || typeof colorObj !== 'object') return false
  if (colorObj.rgb && isYellowRgbHex(colorObj.rgb)) return true
  if (typeof colorObj.indexed === 'number' && EXCEL_YELLOW_INDEXED_COLORS.has(colorObj.indexed)) {
    return true
  }
  return false
}

/**
 * Determina si una celda individual de SheetJS tiene relleno amarillo.
 */
export function isCellHighlightedYellow(cell) {
  if (!cell || !cell.s) return false

  const style = cell.s
  const fill = style.fill || style
  const patternType = fill.patternType

  // Sin relleno explícito
  if (patternType === 'none') return false

  if (isColorObjYellow(fill.fgColor)) return true

  // En algunos formatos .xls / LibreOffice el color de fondo sólido puede venir en bgColor
  if (patternType && patternType !== 'none' && isColorObjYellow(fill.bgColor)) {
    return true
  }

  return false
}

/**
 * Determina si una fila de la hoja de Excel (índice base 0 en la hoja) está destacada en amarillo.
 * Revisa todas las celdas dentro del rango de columnas de la tabla.
 */
export function isWorksheetRowHighlightedYellow(sheet, wsRowIdx, colStart = 0, colEnd = 15) {
  if (!sheet || wsRowIdx < 0) return false

  const safeEnd = Math.min(Math.max(colEnd, colStart), colStart + 30)
  for (let c = colStart; c <= safeEnd; c++) {
    const addr = encodeCellA1(wsRowIdx, c)
    const cell = sheet[addr]
    if (isCellHighlightedYellow(cell)) {
      return true
    }
  }
  return false
}
