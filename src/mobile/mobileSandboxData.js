/**
 * Almacén de datos de prueba 100% AISLADO para el prototipo móvil (/preview/mobile).
 *
 * IMPORTANTE:
 * - NO importa ni consulta supabase.js.
 * - NO ejecuta escrituras ni lecturas sobre producción.
 * - Permite probar todos los formularios, flujos de aprobación, Kanban, retiros,
 *   proveedores, KPIs y usuarios de forma segura y reversible.
 */

export const MOBILE_SANDBOX_STORAGE_KEY = 'aguacol_mobile_preview_sandbox_v1'

export const SANDBOX_TECNICOS = [
  'Maximiliano Badilla',
  'Leonel Carreño',
  'Mauricio Riquelme',
  'Víctor Muñoz',
  'Willi Orellana',
]

export const SANDBOX_PRIORIDADES = ['Baja', 'Media', 'Alta', 'Crítica']
export const SANDBOX_ESTADOS_OT = ['Pendiente', 'En curso', 'Finalizada']

export function createInitialMobileSandbox() {
  return {
    meta: {
      usuarioConectado: {
        nombre: 'Álvaro Carrasco (Demo)',
        rol: 'Administrador · Modo Prototipo',
        email: 'preview@aguacol.local',
      },
      nextOtNum: 905,
    },

    activos: [
      { id: 'eq-m1', codigo: 'AGL-PLA-GPL-M01', nombre: 'Extrusora M1', area: 'Plásticos / Extrusión', ubicacion: 'Galpón Plásticos', estado: 'Operativo', criticidad: 'Alta', padreId: null },
      { id: 'eq-m2', codigo: 'AGL-PLA-GPL-M02', nombre: 'Extrusora M2', area: 'Plásticos / Extrusión', ubicacion: 'Galpón Plásticos', estado: 'Operativo', criticidad: 'Alta', padreId: null },
      { id: 'eq-m3', codigo: 'AGL-PLA-GPL-M03', nombre: 'Extrusora M3', area: 'Plásticos / Extrusión', ubicacion: 'Galpón Plásticos', estado: 'En observación', criticidad: 'Alta', padreId: null },
      { id: 'eq-m3-tst', codigo: 'AGL-PLA-GPL-EXT-M03-TST', nombre: 'Tester M3', area: 'Plásticos / Extrusión', ubicacion: 'Extrusión', estado: 'Operativo', criticidad: 'Media', padreId: 'eq-m3' },
      { id: 'eq-m4', codigo: 'AGL-PLA-GPL-M04', nombre: 'Extrusora M4', area: 'Plásticos / Extrusión', ubicacion: 'Galpón Plásticos', estado: 'Operativo', criticidad: 'Alta', padreId: null },
      { id: 'eq-m5', codigo: 'AGL-PLA-GPL-M05', nombre: 'Extrusora M5', area: 'Plásticos / Extrusión', ubicacion: 'Galpón Plásticos', estado: 'Operativo', criticidad: 'Alta', padreId: null },
      { id: 'eq-emb45', codigo: 'AGL-PLA-GPL-EXT-M45-EMB', nombre: 'Embolsadora M4-M5', area: 'Plásticos / Extrusión', ubicacion: 'Extrusión', estado: 'Operativo', criticidad: 'Media', padreId: null },
      { id: 'eq-s1', codigo: 'AGL-SOP-S01', nombre: 'Sopladora S1', area: 'Soplado', ubicacion: 'Nave Soplado', estado: 'Operativo', criticidad: 'Alta', padreId: null },
      { id: 'eq-s2', codigo: 'AGL-SOP-S02', nombre: 'Sopladora S2', area: 'Soplado', ubicacion: 'Nave Soplado', estado: 'Operativo', criticidad: 'Alta', padreId: null },
      { id: 'eq-iny2', codigo: 'AGL-PLA-GPL-INY-02', nombre: 'Inyectora 2 de Tapas/Manillas', area: 'Plásticos / Inyección', ubicacion: 'Inyección', estado: 'Operativo', criticidad: 'Alta', padreId: null },
      { id: 'eq-borche', codigo: 'AGL-PLA-GPL-INY-BOR', nombre: 'Inyectora BORCHE BS150-III', area: 'Plásticos / Inyección', ubicacion: 'Inyección', estado: 'Operativo', criticidad: 'Alta', padreId: null },
      { id: 'eq-pref1', codigo: 'AGL-PLA-GPL-INY-PREF', nombre: 'Inyectora de Preformas 1', area: 'Plásticos / Inyección', ubicacion: 'Inyección', estado: 'Operativo', criticidad: 'Alta', padreId: null },
      { id: 'eq-jjv1', codigo: 'AGL-JJV-PROD-L01', nombre: 'JJV Línea 1', area: 'Producción / JJV', ubicacion: 'Galpón Producción', estado: 'Operativo', criticidad: 'Alta', padreId: null },
      { id: 'eq-jjv2', codigo: 'AGL-JJV-PROD-L02', nombre: 'JJV Línea 2', area: 'Producción / JJV', ubicacion: 'Galpón Producción', estado: 'Operativo', criticidad: 'Alta', padreId: null },
      { id: 'eq-cloro-h', codigo: 'AGL-JJV-CLORO-HOR', nombre: 'Horno de Cloro', area: 'Producción / JJV', ubicacion: 'Galpón Cloro', estado: 'Operativo', criticidad: 'Alta', padreId: null },
      { id: 'eq-ref', codigo: 'AGL-REF-SALA', nombre: 'Sala de Refrigeración', area: 'Servicios Generales', ubicacion: 'Sala de Refrigeración', estado: 'Operativo', criticidad: 'Alta', padreId: null },
    ],

    ordenesTrabajo: [
      {
        id: 'ot-demo-901',
        codigo_ot: 'DEMO-OT-000901',
        equipo_id: 'eq-m5',
        equipo_nombre: 'Extrusora M5',
        equipo_solicitado: 'Robot izquierdo M5',
        area: 'Plásticos / Extrusión',
        estado: 'Pendiente',
        prioridad: 'Alta',
        origen: 'Inspección',
        tecnico: '',
        solicitante_nombre: 'Álvaro Carrasco',
        condicion_linea: 'Línea produciendo',
        fecha_reporte: '2026-12-16T09:15:00-03:00',
        trabajo: 'Reparar fijación de protección de cables del robot izquierdo M5. Riel de sujeción presenta holgura.',
        solucion_definitiva: '',
        adjuntos: [{ id: 'adj-1', nombre: 'foto_riel_m5_demo.jpg', tipo: 'image/jpeg', tamano: '420 KB' }],
        repuestosConsumidos: [],
        historial: [
          { fecha: '2026-12-16 09:15', estadoAnterior: null, estadoNuevo: 'Pendiente', usuario: 'Álvaro Carrasco', comentario: 'Solicitud ingresada (datos de prueba)' },
        ],
      },
      {
        id: 'ot-demo-902',
        codigo_ot: 'DEMO-OT-000902',
        equipo_id: 'eq-s1',
        equipo_nombre: 'Sopladora S1',
        equipo_solicitado: 'Refrigeración de estufas S1',
        area: 'Soplado',
        estado: 'En curso',
        prioridad: 'Alta',
        origen: 'Solicitud QR',
        tecnico: 'Víctor Muñoz',
        solicitante_nombre: 'Operador Soplado',
        condicion_linea: 'Línea detenida',
        fecha_reporte: '2026-12-16T11:30:00-03:00',
        trabajo: 'Fuga reiterada de agua en conexiones de tubos de refrigeración de estufas.',
        solucion_definitiva: '',
        adjuntos: [],
        repuestosConsumidos: [
          { id: 'cons-1', repuestoId: 'rep-02', codigo: 'REP-HID-014', nombre: 'Conector rápido 1/2" latón', cantidad: 2, precioReal: 6800, fecha: '2026-12-16 12:10', usuario: 'Víctor Muñoz' },
        ],
        historial: [
          { fecha: '2026-12-16 11:30', estadoAnterior: null, estadoNuevo: 'Pendiente', usuario: 'Operador Soplado', comentario: 'Ingreso por QR en planta' },
          { fecha: '2026-12-16 11:50', estadoAnterior: 'Pendiente', estadoNuevo: 'En curso', usuario: 'Víctor Muñoz', comentario: 'Trabajo iniciado por Víctor Muñoz' },
        ],
      },
      {
        id: 'ot-demo-903',
        codigo_ot: 'DEMO-OT-000903',
        equipo_id: 'eq-m2',
        equipo_nombre: 'Extrusora M2',
        equipo_solicitado: 'Tablero de control M2',
        area: 'Plásticos / Extrusión',
        estado: 'Pendiente',
        prioridad: 'Media',
        origen: 'Inspección',
        tecnico: 'Willi Orellana',
        solicitante_nombre: 'Álvaro Carrasco',
        condicion_linea: 'Línea produciendo',
        fecha_reporte: '2026-12-17T08:40:00-03:00',
        trabajo: 'Limpieza técnica de tablero de control con equipo desenergizado y revisión de sellado.',
        solucion_definitiva: '',
        adjuntos: [],
        repuestosConsumidos: [],
        historial: [
          { fecha: '2026-12-17 08:40', estadoAnterior: null, estadoNuevo: 'Pendiente', usuario: 'Álvaro Carrasco', comentario: 'Asignada a Willi Orellana para planificación' },
        ],
      },
      {
        id: 'ot-demo-904',
        codigo_ot: 'DEMO-OT-000904',
        equipo_id: 'eq-iny2',
        equipo_nombre: 'Inyectora 2 de Tapas/Manillas',
        equipo_solicitado: 'Cinta de salida tapas',
        area: 'Plásticos / Inyección',
        estado: 'Finalizada',
        prioridad: 'Media',
        origen: 'Manual',
        tecnico: 'Maximiliano Badilla',
        solicitante_nombre: 'Supervisor Plásticos',
        condicion_linea: 'Línea produciendo',
        fecha_reporte: '2026-12-15T14:00:00-03:00',
        trabajo: 'Revisión y reemplazo de potenciómetro de velocidad de cinta de tapas.',
        solucion_definitiva: 'Se reemplaza potenciómetro 10K y se calibra velocidad de cinta en operación normal.',
        adjuntos: [],
        repuestosConsumidos: [],
        historial: [
          { fecha: '2026-12-15 14:00', estadoAnterior: null, estadoNuevo: 'Pendiente', usuario: 'Supervisor Plásticos', comentario: 'Creación de OT' },
          { fecha: '2026-12-15 14:35', estadoAnterior: 'Pendiente', estadoNuevo: 'En curso', usuario: 'Maximiliano Badilla', comentario: 'Inicio de intervención' },
          { fecha: '2026-12-15 15:20', estadoAnterior: 'En curso', estadoNuevo: 'Finalizada', usuario: 'Maximiliano Badilla', comentario: 'Cierre con pruebas OK' },
        ],
      },
    ],

    preventivos: [
      {
        id: 'prev-1',
        equipo: 'Extrusora M1',
        area: 'Extrusión',
        pauta: 'Pauta semanal Extrusora M1',
        frecuencia: 'Semanal',
        estado: 'Pendiente',
        ultimaEjecucion: '2026-12-10',
        observaciones: '',
        tareas: [
          { id: 't1', texto: 'Verificar nivel de aceite hidráulico y temperatura', done: true },
          { id: 't2', texto: 'Inspeccionar correas y resguardos mecánicos', done: false },
          { id: 't3', texto: 'Revisar temperaturas de zonas de calefacción según estándar', done: false },
          { id: 't4', texto: 'Verificar presión de aire comprimido y ausencia de fugas', done: false },
        ],
      },
      {
        id: 'prev-2',
        equipo: 'Sopladora S2',
        area: 'Soplado',
        pauta: 'Inspección preventiva Soplado PET',
        frecuencia: 'Semanal',
        estado: 'En curso',
        ultimaEjecucion: '2026-12-12',
        observaciones: 'Revisar terminales motor principal en próxima detención.',
        tareas: [
          { id: 't5', texto: 'Inspeccionar circuitos de agua helada en estufas', done: true },
          { id: 't6', texto: 'Verificar lubricación de guías y levas', done: true },
          { id: 't7', texto: 'Comprobar estado de sensores fotoeléctricos de salida', done: false },
        ],
      },
      {
        id: 'prev-3',
        equipo: 'Inyectora BORCHE BS150-III',
        area: 'Inyección',
        pauta: 'Control preventivo Inyectora Borche',
        frecuencia: 'Quincenal',
        estado: 'Completada',
        ultimaEjecucion: '2026-12-16',
        observaciones: 'Todo conforme en turno mañana.',
        tareas: [
          { id: 't8', texto: 'Verificar filtros de chiller asociado', done: true },
          { id: 't9', texto: 'Controlar cierre de molde y seguridades de puerta', done: true },
          { id: 't10', texto: 'Inspeccionar tablero de fuerza y control', done: true },
        ],
      },
    ],

    bitacora: [
      {
        id: 'bit-1',
        fecha: '2026-12-16',
        equipo: 'Extrusora M3',
        area: 'Plásticos / Extrusión',
        tecnico: 'Leonel Carreño',
        tipo: 'Correctiva',
        esFalla: true,
        estadoValidacion: 'Validada',
        descripcion: 'Ajuste de pernos de cuchillo derecho y verificación de corte en producción.',
        estadoFinal: 'Operativo',
      },
      {
        id: 'bit-2',
        fecha: '2026-12-15',
        equipo: 'Sopladora S1',
        area: 'Soplado',
        tecnico: 'Mauricio Riquelme',
        tipo: 'Preventiva',
        esFalla: false,
        estadoValidacion: 'Validada',
        descripcion: 'Limpieza de filtros de aire y revisión de válvulas de alta presión.',
        estadoFinal: 'Operativo',
      },
      {
        id: 'bit-3',
        fecha: '2026-12-17',
        equipo: 'Extrusora M4 (por confirmar)',
        area: 'Plásticos / Extrusión',
        tecnico: 'Willi Orellana',
        tipo: 'Correctiva',
        esFalla: true,
        estadoValidacion: 'Pendiente',
        descripcion: 'Revisión de engrase posterior y limpieza preventiva en detención corta de turno.',
        estadoFinal: 'Operativo con seguimiento',
      },
    ],

    repuestos: [
      {
        id: 'rep-01',
        codigo: 'REP-MEC-001',
        nombre: 'Rodamiento SKF 6205-2RS',
        categoria: 'Mecánica',
        ubicacion: 'Estante A-02',
        stock: 12,
        stockMinimo: 6,
        stockMaximo: 24,
        criticidad: 'Alta',
        precioCompraReal: 8900,
        moneda: 'CLP',
        unidad: 'UND',
      },
      {
        id: 'rep-02',
        codigo: 'REP-HID-014',
        nombre: 'Conector rápido 1/2" latón',
        categoria: 'Hidráulica / Refrigeración',
        ubicacion: 'Estante B-04',
        stock: 3,
        stockMinimo: 6,
        stockMaximo: 20,
        criticidad: 'Alta',
        precioCompraReal: 6800,
        moneda: 'CLP',
        unidad: 'UND',
      },
      {
        id: 'rep-03',
        codigo: 'REP-ELE-032',
        nombre: 'Sensor inductivo M12 PNP',
        categoria: 'Eléctrica / Control',
        ubicacion: 'Gaveta E-01',
        stock: 0,
        stockMinimo: 4,
        stockMaximo: 10,
        criticidad: 'Crítica',
        precioCompraReal: 24500,
        moneda: 'CLP',
        unidad: 'UND',
      },
      {
        id: 'rep-04',
        codigo: 'REP-NEU-008',
        nombre: 'Electroválvula 5/2 24VDC SMC',
        categoria: 'Neumática',
        ubicacion: 'Gaveta N-03',
        stock: 5,
        stockMinimo: 3,
        stockMaximo: 10,
        criticidad: 'Media',
        precioCompraReal: 48900,
        moneda: 'CLP',
        unidad: 'UND',
      },
    ],

    movimientos: [
      { id: 'mov-1', fecha: '2026-12-16 12:10', tipo: 'Salida', repuestoCodigo: 'REP-HID-014', repuestoNombre: 'Conector rápido 1/2" latón', cantidad: 2, otCodigo: 'DEMO-OT-000902', usuario: 'Víctor Muñoz', observaciones: 'Retiro para fuga estufas S1' },
      { id: 'mov-2', fecha: '2026-12-14 09:30', tipo: 'Entrada', repuestoCodigo: 'REP-MEC-001', repuestoNombre: 'Rodamiento SKF 6205-2RS', cantidad: 10, otCodigo: null, usuario: 'Álvaro Carrasco', observaciones: 'Reposición stock bodega (precio real $8.900)' },
    ],

    proveedores: [
      {
        id: 'prov-1',
        rut: '76.123.456-7',
        razonSocial: 'Rodamientos y Transmisiones Industriales Ltda.',
        contacto: 'Carlos Méndez',
        telefono: '+56 9 8123 4567',
        correo: 'ventas@rodamientos-demo.cl',
        estado: 'Activo',
        repuestosAsociados: ['REP-MEC-001', 'REP-HID-014'],
      },
      {
        id: 'prov-2',
        rut: '77.654.321-K',
        razonSocial: 'Automatización y Control Eléctrico SpA',
        contacto: 'Andrea Silva',
        telefono: '+56 9 7654 3210',
        correo: 'contacto@automatizacion-demo.cl',
        estado: 'Activo',
        repuestosAsociados: ['REP-ELE-032', 'REP-NEU-008'],
      },
    ],

    comprasHistoricas: [
      { id: 'comp-1', proveedorId: 'prov-1', fecha: '2026-11-18', repuestoCodigo: 'REP-MEC-001', repuestoNombre: 'Rodamiento SKF 6205-2RS', cantidad: 10, precioUnitario: 8500, moneda: 'CLP', tipoDoc: 'Factura', numDoc: 'FAC-10421', observaciones: 'Compra histórica de referencia' },
      { id: 'comp-2', proveedorId: 'prov-1', fecha: '2026-12-10', repuestoCodigo: 'REP-MEC-001', repuestoNombre: 'Rodamiento SKF 6205-2RS', cantidad: 10, precioUnitario: 8900, moneda: 'CLP', tipoDoc: 'Factura', numDoc: 'FAC-10890', observaciones: 'Precio real actualizado' },
      { id: 'comp-3', proveedorId: 'prov-2', fecha: '2026-12-04', repuestoCodigo: 'REP-ELE-032', repuestoNombre: 'Sensor inductivo M12 PNP', cantidad: 4, precioUnitario: 24500, moneda: 'CLP', tipoDoc: 'Factura', numDoc: 'FAC-5531', observaciones: 'Stock crítico sensores' },
      { id: 'comp-4', proveedorId: 'prov-2', fecha: '2026-12-09', repuestoCodigo: 'REP-NEU-008', repuestoNombre: 'Electroválvula 5/2 24VDC SMC', cantidad: 2, precioUnitario: 52, moneda: 'USD', tipoDoc: 'Orden de Compra', numDoc: 'OC-2026-088', observaciones: 'Importación directa USD' },
    ],

    kpiPlasticos: [
      { codigo: 'AGL-PLA-GPL-M01', nombre: 'Extrusora M1', area: 'Extrusión', horasDisp: 2832, horasMant: 27.6 },
      { codigo: 'AGL-PLA-GPL-M02', nombre: 'Extrusora M2', area: 'Extrusión', horasDisp: 2568, horasMant: 23.75 },
      { codigo: 'AGL-PLA-GPL-M03', nombre: 'Extrusora M3', area: 'Extrusión', horasDisp: 2805, horasMant: 131.79 },
      { codigo: 'AGL-PLA-GPL-M04', nombre: 'Extrusora M4', area: 'Extrusión', horasDisp: 2232, horasMant: 297.65 },
      { codigo: 'AGL-PLA-GPL-M05', nombre: 'Extrusora M5', area: 'Extrusión', horasDisp: 2824, horasMant: 5.0 },
      { codigo: 'AGL-SOP-S01', nombre: 'Sopladora S1', area: 'Soplado', horasDisp: 1080, horasMant: 72.12 },
      { codigo: 'AGL-SOP-S02', nombre: 'Sopladora S2', area: 'Soplado', horasDisp: 1464, horasMant: 13.19 },
      { codigo: 'AGL-PLA-GPL-INY-BOR', nombre: 'Inyectora Borche', area: 'Inyección', horasDisp: 1446, horasMant: 90.0 },
      { codigo: 'AGL-PLA-GPL-INY-02', nombre: 'Inyectora 2', area: 'Inyección', horasDisp: 2064, horasMant: 30.0 },
      { codigo: 'AGL-PLA-GPL-INY-PREF', nombre: 'Preformas 1', area: 'Inyección', horasDisp: 2779.35, horasMant: 8.63 },
      { codigo: 'AGL-PLA-GPL-INY-PREF-02', nombre: 'Preformas 2', area: 'Inyección', horasDisp: 712, horasMant: 1.0 },
    ],

    kpiJjv: [
      { codigo: 'JJV-L01', nombre: 'JJV Línea 1', horasProgramadas: 16, horasDetenidas: 2, eventos: 1 },
      { codigo: 'JJV-L02', nombre: 'JJV Línea 2', horasProgramadas: 8, horasDetenidas: 0, eventos: 0 },
      { codigo: 'JJV-L03', nombre: 'JJV Línea 3', horasProgramadas: 0, horasDetenidas: 0, eventos: 0 },
      { codigo: 'JJV-L04', nombre: 'JJV Línea 4', horasProgramadas: 0, horasDetenidas: 0, eventos: 0 },
      { codigo: 'JJV-L05', nombre: 'JJV Línea 5', horasProgramadas: 0, horasDetenidas: 0, eventos: 0 },
      { codigo: 'JJV-L06', nombre: 'JJV Línea 6', horasProgramadas: 0, horasDetenidas: 0, eventos: 0 },
      { codigo: 'JJV-L07', nombre: 'JJV Línea 7', horasProgramadas: 0, horasDetenidas: 0, eventos: 0 },
      { codigo: 'JJV-L08', nombre: 'JJV Línea 8', horasProgramadas: 0, horasDetenidas: 0, eventos: 0 },
      { codigo: 'JJV-L09', nombre: 'JJV Línea 9', horasProgramadas: 0, horasDetenidas: 0, eventos: 0 },
      { codigo: 'JJV-L10', nombre: 'JJV Línea 10', horasProgramadas: 0, horasDetenidas: 0, eventos: 0 },
      { codigo: 'JJV-CLORO', nombre: 'Cloro', horasProgramadas: 8, horasDetenidas: 1, eventos: 1 },
    ],

    usuarios: [
      { id: 'usr-1', nombre: 'Álvaro Carrasco', usuario: 'acarrasco', rol: 'Administrador', area: 'Mantenimiento', activo: true },
      { id: 'usr-2', nombre: 'Víctor Muñoz', usuario: 'vmunoz', rol: 'Técnico de mantenimiento', area: 'Mantenimiento', activo: true },
      { id: 'usr-3', nombre: 'Willi Orellana', usuario: 'worellana', rol: 'Técnico de mantenimiento', area: 'Mantenimiento', activo: true },
      { id: 'usr-4', nombre: 'Bastián Oteiza', usuario: 'boteiza', rol: 'Supervisor Plásticos', area: 'Plásticos', activo: true },
      { id: 'usr-5', nombre: 'Lizette Donoso', usuario: 'ldonoso', rol: 'Visor OT Plásticos', area: 'Plásticos', activo: true },
    ],

    actividad: [
      { id: 'act-1', fecha: '2026-12-18 09:30', usuario: 'Álvaro Carrasco (Demo)', accion: 'Inicio de sesión en prototipo móvil (/preview/mobile)' },
      { id: 'act-2', fecha: '2026-12-16 12:10', usuario: 'Víctor Muñoz', accion: 'Retiro de 2 UND REP-HID-014 asociado a DEMO-OT-000902' },
      { id: 'act-3', fecha: '2026-12-16 11:50', usuario: 'Víctor Muñoz', accion: 'Cambio de estado DEMO-OT-000902: Pendiente → En curso' },
    ],
  }
}

export function loadMobileSandbox() {
  try {
    const raw = window.localStorage.getItem(MOBILE_SANDBOX_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && Array.isArray(parsed.ordenesTrabajo) && Array.isArray(parsed.repuestos)) {
        return parsed
      }
    }
  } catch {
    // Fallback a estado inicial limpio
  }
  return createInitialMobileSandbox()
}

export function saveMobileSandbox(state) {
  try {
    window.localStorage.setItem(MOBILE_SANDBOX_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignorar errores de cuota
  }
}
