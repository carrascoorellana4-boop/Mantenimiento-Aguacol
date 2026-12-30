// Formato de cifras de los tableros (es-CL). Vacío o no numérico se muestra como cero.
const esNumero = (val) => !(val === null || val === undefined || val === '' || isNaN(Number(val)))

export const formatEntero = (val) => (esNumero(val) ? Math.round(Number(val)).toLocaleString('es-CL') : '0')

export const formatPorcentaje = (val) =>
  esNumero(val) ? `${Number(val).toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : '0,0%'
