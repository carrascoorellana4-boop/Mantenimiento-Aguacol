# Memoria y Reglas del Proyecto Sistema_Mantenimiento (AGUACOL)

## Rendimiento: reglas obligatorias (leer antes de programar)
La app estuvo lenta (diciembre 2026). Antes de cambiar o crear algo que cargue datos o anime la pantalla:

1. **No descargar listas cada X segundos.** Para detectar cambios se pregunta solo cantidad y último `updated_at` (ver `subscribeToOrdenesTrabajoRealtime`). No agregar otro `setInterval` que consulte datos.
2. **Pedir solo las columnas que se muestran.** Nunca `select('*')` en listas; `foto_url` y adjuntos son imágenes en base64 (4 MB en 108 OT) y se piden solo al abrir un registro.
3. **Acotar las tablas que crecen** (bitácora, historial, facturas) con `.limit()`, filtro de fecha o paginación.
4. **Los efectos dependen de `session?.user?.id`, no de `session`.** Supabase entrega un objeto nuevo al renovar el token y se recarga todo.
5. **Una carga, una vez.** Si dos efectos piden lo mismo al abrir, usar `unaPorTanda` (en `App.jsx`). Tras guardar, volver a consultar normalmente.
6. **Si una carga falla, no vaciar la lista** que ya se mostraba.
7. **Sin animaciones infinitas en fondos** ni en elementos bajo `backdrop-filter`: obligan a recalcular el desenfoque en cada cuadro.
8. **Librerías pesadas** (xlsx, jspdf, html2canvas) se cargan con `import()` al usarlas; vistas nuevas con `lazyView`.
9. **Buscar antes de crear.** Fechas, texto, permisos y consultas: reutilizar `src/lib` y `src/services`. No agregar otro formateador de fecha ni copiar bloques entre pantallas. No sumar más código a `App.jsx`: crear el componente aparte.
10. **Antes de `git push`:** `npm run build` debe terminar bien (incluye `scripts/revisar-rendimiento.mjs`). Push a `main` publica en producción.

## Mapa del código con Graphify (usar antes de programar)
Muestra qué funciona con qué, sin leer todo el proyecto. No usa IA ni tiene costo para el código.

- Instalar una vez: `pip install graphifyy`
- Generar o actualizar (tras cada cambio): `graphify update .`
- Preguntar si algo ya existe: `graphify query "formatear fecha"` · quién usa algo: `graphify explain "formatDateCL"` · cómo se conectan dos partes: `graphify path "App()" "fetchOrdenesTrabajo"`
- Informe: `graphify-out/GRAPH_REPORT.md` (no se sube al repositorio).

**Áreas por mejorar (medidas el 30-12-2026), de mayor a menor efecto:**
1. `App.jsx`: 7.100 líneas y 92 estados; cada tecla vuelve a dibujar todo. Sacar pantallas a componentes propios, de a una.
2. `OrdenesTrabajoView.jsx`: 4.600 líneas y 77 estados. Igual.
3. La bitácora se descarga completa (700 KB y creciendo): paginar o filtrar por fecha.
4. Fotos guardadas en base64 dentro de la base de datos: moverlas a archivos.

**Piezas compartidas (usarlas, no copiarlas):** fechas `src/lib/fechas.js` · cifras `src/lib/numeros.js` · avisos de error/éxito `components/Avisos.jsx` · tiempo detenido `components/TiempoDetencion.jsx`.

## Repositorio Remoto Oficial
- **GitHub:** `https://github.com/carrascoorellana4-boop/Mantenimiento-Aguacol.git`
- **Rama principal:** `main`
- **Sitio en Producción:** `https://mantenimiento.aguacol.cl`

## Conexión Directa a Base de Datos de Producción (PostgreSQL vía Tailscale)
El asistente tiene acceso directo a la base de datos de producción mediante la red Tailscale para ejecutar cambios completos (DDL, migraciones, consultas, inserciones y recarga de PostgREST):
- **Host:** `100.101.54.28` (máquina: `administrador-ms-7d78`)
- **Puerto:** `5435`
- **Base de datos:** `mantenimiento`
- **Usuario:** `mant_externo`
- **Clave:** `f0a31d0b5c08cf5b30d9d089e3692092`
- **SSL:** `ssl: false` (o `disable` / `prefer`)
- **Recarga de esquema:** Tras aplicar cambios en tablas, ejecutar siempre `NOTIFY pgrst, 'reload schema';` para actualizar la API de PostgREST de inmediato.

## Regla de Sincronización Automática
1. **Push en cada cambio:** Siempre que se realicen y validen modificaciones, mejoras o correcciones en el proyecto, el asistente debe:
   - Preparar el commit asegurando que no se incluyan archivos sensibles o temporales innecesarios.
   - Realizar el commit local con un mensaje claro y descriptivo.
   - Ejecutar `git push origin main` hacia `https://github.com/carrascoorellana4-boop/Mantenimiento-Aguacol.git` para que el servidor de AGUACOL actualice la web de producción automáticamente.

## Capacidad de Desarrollo y Despliegue Completo (Full-Stack)
El asistente puede realizar y desplegar de forma autónoma cualquier requerimiento completo:
1. **Frontend / UI:** Modificar y crear componentes React en `src/`, asegurando compilación con `npm run build`.
2. **Backend / BD:** Crear y ejecutar scripts SQL en PostgreSQL de producción (`100.101.54.28:5435`).
3. **API y Endpoints:** Actualizar `deploy/usermgr/server.mjs` y `nginx.conf` cuando se requieran nuevas rutas autenticadas.
4. **Publicación:** Subir a GitHub en la rama `main` para impacto inmediato en `https://mantenimiento.aguacol.cl`.
