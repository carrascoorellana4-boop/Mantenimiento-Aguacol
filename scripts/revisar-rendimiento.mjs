// Frena en la compilación los errores que ya hicieron lenta la app (ver GEMINI.md, "Rendimiento").
// Si falla, el autodeploy conserva la versión anterior. Uso: node scripts/revisar-rendimiento.mjs [carpeta]
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const raiz = resolve(process.argv[2] || '.', 'src')
const INTERVALOS = { 'services/ordenesTrabajoService.js': 1, 'components/UpdateBanner.jsx': 1, 'components/MantenimientoPreventivoView.jsx': 1 }
const fallas = []

for (const ruta of readdirSync(raiz, { recursive: true }).map((r) => r.replaceAll('\\', '/'))) {
  if (!/\.(jsx?|css)$/.test(ruta)) continue
  const texto = readFileSync(join(raiz, ruta), 'utf8')
  if (ruta.endsWith('.css')) {
    if (/::(before|after)[^{}]*\{[^}]*animation:[^;}]*infinite/.test(texto)) fallas.push(`${ruta}: animación infinita en un fondo (::before/::after)`)
    continue
  }
  if (ruta !== 'lib/fechas.js' && /new Intl\.DateTimeFormat/.test(texto)) fallas.push(`${ruta}: formateador de fecha repetido; use src/lib/fechas.js`)
  const intervalos = texto.match(/\bsetInterval\(/g)?.length || 0
  if (intervalos > (INTERVALOS[ruta] || 0)) fallas.push(`${ruta}: setInterval nuevo (consultar datos repetidamente)`)
  if (/\[[^\][]*(?<![.\w])session\s*(,[^\][]*)?\]\)/.test(texto) && /supabase\.from|fetch[A-Z]\w*\(\)/.test(texto) && ruta === 'App.jsx') fallas.push(`${ruta}: efecto que depende de "session" completa; use session?.user?.id`)
  if (/from\('orden_trabajo'\)\s*\.select\(\s*(\)|'\*')\s*\)\s*\.order/.test(texto)) fallas.push(`${ruta}: lista de OT con select('*') (trae las fotos, 4 MB)`)
}

if (fallas.length) {
  console.error('\nRendimiento: corrija antes de publicar (ver GEMINI.md)\n- ' + fallas.join('\n- ') + '\n')
  process.exit(1)
}
console.log('Rendimiento: sin problemas conocidos.')
