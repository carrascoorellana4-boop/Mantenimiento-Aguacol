// Único lugar para mostrar fechas (dd-mm-aaaa, hora de Chile). No crear otro formateador: usar estos.
const OPCIONES_FECHA = { timeZone: 'America/Santiago', day: '2-digit', month: '2-digit', year: 'numeric' }
const FECHA = new Intl.DateTimeFormat('es-CL', OPCIONES_FECHA)
const FECHA_HORA = new Intl.DateTimeFormat('es-CL', { ...OPCIONES_FECHA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

const formatear = (formato, val, vacio) => {
  if (!val) return vacio
  const d = new Date(val)
  return isNaN(d.getTime()) ? String(val) : formato.format(d)
}

// Un texto que empieza con aaaa-mm-dd se toma tal cual: convertirlo a Date en Chile mostraba el día anterior.
export function formatFecha(val, vacio = '—') {
  const m = typeof val === 'string' && /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim())
  return m ? `${m[3]}-${m[2]}-${m[1]}` : formatear(FECHA, val, vacio)
}

export function formatFechaHora(val, vacio = '—') {
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) return formatFecha(val, vacio)
  return formatear(FECHA_HORA, val, vacio)
}
