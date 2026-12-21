/**
 * Arquitectura modular del ERP de Mantenimiento Industrial AGUACOL.
 * Agrupa las funcionalidades existentes y futuras en cuatro módulos principales:
 *   1. Planificación de mantenimiento (PM) — Azul
 *   2. Gestión de materiales (MM) — Verde
 *   3. Indicadores KPI — Naranja
 *   4. Usuarios y roles — Morado
 *
 * Esta capa es puramente estructural y de navegación: no altera permisos,
 * políticas RLS, base de datos ni lógica de negocio existente.
 */

export const ERP_MODULES = [
  {
    id: 'modulo-pm',
    code: 'PM',
    name: 'Planificación de mantenimiento',
    shortName: 'Planificación (PM)',
    colorKey: 'blue',
    icon: 'tools',
    tagline: 'Activos, componentes, solicitudes, órdenes de trabajo, preventivo y bitácora.',
    summaryItems: [
      'Árbol de activos',
      'Gestión de componentes',
      'Solicitudes de mantenimiento',
      'Órdenes de trabajo (Kanban)',
      'Mantenimiento preventivo',
      'Bitácora de mantenimiento',
    ],
    requiredAnyViews: [
      'arbol-activos',
      'solicitud-mantenimiento',
      'ordenes-trabajo',
      'mantenimiento-preventivo',
      'bitacora',
    ],
    submodules: [
      {
        id: 'arbol-activos',
        view: 'arbol-activos',
        title: 'Árbol de activos',
        icon: 'tree',
        status: 'operativo',
        description:
          'Jerarquía oficial de planta AGUACOL con equipos, áreas, ubicaciones técnicas, fichas e historial de fallas.',
        features: ['Equipos y relaciones jerárquicas', 'Ficha técnica e historial', 'Identificadores oficiales'],
      },
      {
        id: 'gestion-componentes',
        view: 'gestion-componentes',
        title: 'Gestión de componentes',
        icon: 'cog',
        status: 'pendiente',
        requiredView: 'arbol-activos',
        description:
          'Estructura jerárquica de profundidad variable (Equipo → Sistema → Subsistema → Conjunto → Componente → Subcomponente) para registro individual de piezas.',
        features: ['Eléctricos, mecánicos e hidráulicos', 'Neumáticos, electrónicos y refrigeración', 'Motores, PLC, rodamientos, válvulas y más'],
      },
      {
        id: 'solicitud-mantenimiento',
        view: 'solicitud-mantenimiento',
        title: 'Solicitudes de mantenimiento',
        icon: 'plus',
        status: 'operativo',
        description:
          'Ventana operativa y acceso QR en planta para levantar fallas, requerimientos y paradas asociadas a equipos.',
        features: ['Levantamiento en planta / QR', 'Asignación directa a equipos', 'Ingreso automático al Kanban'],
      },
      {
        id: 'ordenes-trabajo',
        view: 'ordenes-trabajo',
        title: 'Órdenes de trabajo',
        icon: 'list',
        status: 'operativo',
        description:
          'Tablero Kanban completo con estados Pendiente, En curso y Finalizada, responsables, prioridades, historial y consumo de repuestos.',
        features: ['Tablero Kanban y drag & drop', 'Prioridades, responsables e historial', 'Filtros y cierre trazable'],
      },
      {
        id: 'mantenimiento-preventivo',
        view: 'mantenimiento-preventivo',
        title: 'Mantenimiento preventivo',
        icon: 'calendar-check',
        status: 'operativo',
        badgeText: 'Operativo · En expansión',
        description:
          'Ejecución de pautas preventivas actuales y base para futura administración de planes, frecuencias, calendario, programación de OT y repuestos.',
        features: ['Pautas preventivas activas', 'Cumplimiento de actividades', 'Escalable a calendario y planes'],
      },
      {
        id: 'bitacora',
        view: 'bitacora',
        title: 'Bitácora de mantenimiento',
        icon: 'book',
        status: 'operativo',
        description:
          'Registro histórico completo de intervenciones técnicas, fallas, validaciones de importación y trazabilidad por equipo.',
        features: ['Historial completo de planta', 'Validación de registros', 'Filtros por técnico, equipo y fecha'],
      },
    ],
  },
  {
    id: 'modulo-mm',
    code: 'MM',
    name: 'Gestión de materiales',
    shortName: 'Materiales (MM)',
    colorKey: 'green',
    icon: 'box',
    tagline: 'Inventario maestro, bodega, movimientos, compras y proveedores con valorización a precio real.',
    summaryItems: [
      'Inventario maestro de repuestos',
      'Bodega y movimientos de stock',
      'Compras y órdenes de compra',
      'Proveedores e historial real de precios',
    ],
    requiredAnyViews: [
      'repuestos',
      'dashboard-inventario',
      'compras',
      'proveedores',
      'facturas-mantenimiento',
      'centros-costo',
      'propuestas-repuestos',
      'solicitudes-mejora-erp',
    ],
    noteBanner:
      'Criterio obligatorio de valorización: los materiales se valorizan exclusivamente con el precio real de compra registrado, sin emplear costos promedio. Las facturas históricas no modifican el stock actual.',
    submodules: [
      {
        id: 'inventario',
        view: 'repuestos',
        title: 'Inventario',
        icon: 'box',
        status: 'operativo',
        description:
          'Maestro de repuestos con especificaciones técnicas, códigos internos, clasificación, stock actual, mínimo, máximo, criticidad y valorización real.',
        features: ['Maestro de repuestos y códigos', 'Stock actual, mínimo y máximo', 'Criticidad y valorización real'],
        secondaryAction: {
          label: 'Ver resumen de inventario',
          view: 'dashboard-inventario',
        },
      },
      {
        id: 'bodega',
        view: 'bodega',
        title: 'Bodega',
        icon: 'folder',
        status: 'parcial',
        requiredView: 'repuestos',
        badgeText: 'Control de bodega',
        description:
          'Entradas, salidas, movimientos de inventario, retiros asociados a órdenes de trabajo y trazabilidad de usuarios responsables (movimientos restringidos a jefatura).',
        features: ['Entradas y salidas de materiales', 'Retiros vinculados a OT', 'Trazabilidad y ubicaciones físicas'],
      },
      {
        id: 'proveedores',
        view: 'proveedores',
        title: 'Proveedores',
        icon: 'link',
        status: 'operativo',
        requiredView: 'proveedores',
        description:
          'Maestro comercial de proveedores con código interno, RUT, categorías múltiples, contactos, repuestos suministrados, adjuntos e historial cronológico de precios reales.',
        features: ['Maestro comercial y categorías', 'Relación N:M con repuestos', 'Historial de compras, facturas y precios'],
      },
      {
        id: 'compras',
        view: 'compras',
        title: 'Compras',
        icon: 'cart',
        status: 'operativo',
        badgeText: 'Ciclo completo V1',
        description:
          'Solicitudes de compra, cotizaciones, comparador de ofertas, órdenes de compra V1 en PDF corporativo, seguimiento de pedidos, recepción e historial.',
        features: ['Solicitudes y cotizaciones', 'Comparador de ofertas y OC V1 PDF', 'Seguimiento, recepción e historial'],
      },
      {
        id: 'facturas-mantenimiento',
        view: 'facturas-mantenimiento',
        title: 'Facturas de mantenimiento',
        icon: 'file-text',
        status: 'operativo',
        requiredView: 'facturas-mantenimiento',
        description:
          'Registro de facturas históricas y futuras con ítems detallados, distribución por centro de costo, respaldo PDF y control de duplicados sin alterar stock.',
        features: ['Multi-ítem y multi-centro de costo', 'Estados de clasificación y validación', 'Respaldo PDF y cero impacto en stock'],
      },
      {
        id: 'centros-costo',
        view: 'centros-costo',
        title: 'Centros de costo',
        icon: 'target',
        status: 'operativo',
        requiredView: 'centros-costo',
        description:
          'Maestro de centros de costo de mantenimiento (Refrigeración, Plásticos, Inyección, Soplado) con historial de gastos, facturas y OC relacionadas.',
        features: ['CC-MTO-001 a CC-MTO-004 activos', 'Historial de gastos por moneda', 'Escalable a Producción JJV y más áreas'],
      },
      {
        id: 'propuestas-repuestos',
        view: 'propuestas-repuestos',
        title: 'Codificación y propuestas de repuestos',
        icon: 'cog',
        status: 'operativo',
        requiredView: 'propuestas-repuestos',
        description:
          'Normalización de repuestos detectados en facturas, validación anti-duplicados con nomenclatura REP-XXX y aprobación por jefatura sin modificar stock.',
        features: ['Nomenclatura REP-NEU / ELE / MEC', 'Detección de posibles duplicados', 'Flujo de aprobación por jefatura'],
      },
      {
        id: 'solicitudes-mejora-erp',
        view: 'solicitudes-mejora-erp',
        title: 'Solicitudes de mejora del ERP',
        icon: 'edit',
        status: 'operativo',
        requiredView: 'solicitudes-mejora-erp',
        badgeText: 'Canal independiente de OT',
        description:
          'Registro formal de propuestas funcionales, nuevos campos, validaciones o reportes para el desarrollo evolutivo del ERP (separado del Kanban de mantenimiento).',
        features: ['Separado de órdenes de trabajo', 'Prioridad, evidencia y trazabilidad', 'Estados de revisión e implementación'],
      },
    ],
  },
  {
    id: 'modulo-kpi',
    code: 'KPI',
    name: 'Indicadores KPI',
    shortName: 'Indicadores KPI',
    colorKey: 'orange',
    icon: 'chart',
    tagline: 'Indicadores reales centralizados de mantenimiento, gestión de materiales y compras.',
    summaryItems: [
      'Gestión de mantenimiento (Disponibilidad, MTBF, MTTR)',
      'Gestión de materiales (Inventario y stock crítico)',
      'Gestión de compras (Abastecimiento y cumplimiento)',
    ],
    requiredAnyViews: ['disponibilidad', 'dashboard', 'dashboard-inventario', 'kpi-compras'],
    noteBanner:
      'Solo se presentan indicadores calculados desde registros reales de AGUACOL. Los indicadores aún no implementados se señalan explícitamente sin datos simulados.',
    categories: [
      {
        id: 'kpi-cat-mantenimiento',
        title: 'Gestión de mantenimiento',
        icon: 'tools',
        description: 'Disponibilidad operacional, confiabilidad, fallas, cumplimiento y carga de mantenimiento.',
        cards: [
          {
            id: 'kpi-disponibilidad',
            view: 'disponibilidad',
            title: 'KPI de Disponibilidad Operacional',
            icon: 'target',
            status: 'operativo',
            description:
              'Selector independiente para Mantenimiento de Plásticos (M1–M5, S1–S2, Inyección) y Producción JJV (Líneas 1–10 y Cloro).',
            metrics: ['Disponibilidad de equipos (%)', 'Horas programadas vs detención validada', 'Evolución por período y línea'],
          },
          {
            id: 'kpi-dashboard-mant',
            view: 'dashboard',
            title: 'Dashboard de Mantenimiento',
            icon: 'chart',
            status: 'operativo',
            description:
              'Indicadores consolidados de órdenes de trabajo, frecuencia de fallas, ranking de equipos críticos e historial de intervenciones.',
            metrics: ['MTBF y MTTR (registros reales)', 'Frecuencia de fallas y ranking crítico', 'Cumplimiento de órdenes de trabajo'],
          },
        ],
        plannedMetrics: [
          'Fallas por componente (requiere Gestión de componentes)',
          'Cumplimiento preventivo consolidado por plan',
          'Backlog de mantenimiento',
          'Horas hombre ejecutadas vs planificadas',
          'Costos totales de mantenimiento',
        ],
      },
      {
        id: 'kpi-cat-materiales',
        title: 'Gestión de materiales',
        icon: 'box',
        description: 'Valorización real del stock, alertas de reposición y comportamiento de consumos.',
        cards: [
          {
            id: 'kpi-dashboard-inv',
            view: 'dashboard-inventario',
            title: 'Dashboard de Inventario y Stock',
            icon: 'box',
            status: 'operativo',
            description:
              'Panel real de existencias, valor total del inventario, materiales bajo stock mínimo y repuestos críticos sin stock.',
            metrics: ['Valor total del inventario', 'Repuestos críticos sin stock', 'Materiales bajo stock mínimo'],
          },
        ],
        plannedMetrics: [
          'Consumo mensual de repuestos valorizados a precio real',
          'Rotación de inventario por categoría y criticidad',
        ],
      },
      {
        id: 'kpi-cat-compras',
        title: 'Gestión de compras',
        icon: 'cart',
        description: 'Seguimiento de abastecimiento, órdenes de compra, plazos y desempeño de proveedores.',
        cards: [
          {
            id: 'kpi-compras-panel',
            view: 'kpi-compras',
            requiredView: 'kpi-compras',
            title: 'Indicadores de Gestión de Compras',
            icon: 'cart',
            status: 'operativo',
            description:
              'Panel real de abastecimiento: gastos por centro de costo y mes, facturas pendientes de clasificación, top proveedores, repuestos más comprados, variación de precios y estado de OC.',
            metrics: [
              'Gasto total por período y centro de costo',
              'Facturas pendientes y distribución por estado',
              'Solicitudes, OC activas y tiempos de atención',
              'Top proveedores y variación real de precios',
            ],
          },
        ],
        plannedMetrics: [
          'Solicitudes de compra pendientes',
          'Órdenes de compra pendientes',
          'Tiempo de abastecimiento (lead time)',
          'Cumplimiento de proveedores',
          'Gastos reales por período',
        ],
      },
    ],
  },
  {
    id: 'modulo-usuarios',
    code: 'ADM',
    name: 'Usuarios y roles',
    shortName: 'Usuarios y roles',
    colorKey: 'purple',
    icon: 'shield',
    tagline: 'Administración de cuentas, perfiles operativos, permisos granulares y registro de actividad.',
    summaryItems: [
      'Administración de usuarios',
      'Administración de roles',
      'Permisos por módulo y funcionalidad',
      'Registro de actividad y trazabilidad',
    ],
    adminOnly: true,
    requiredAnyViews: ['usuarios'],
    noteBanner:
      'La autenticación actual y las políticas RLS de PostgreSQL se mantienen íntegramente sin modificaciones ni ampliación de privilegios en esta etapa.',
    submodules: [
      {
        id: 'admin-usuarios',
        view: 'usuarios',
        title: 'Administración de usuarios',
        icon: 'user',
        status: 'operativo',
        description:
          'Gestión operativa actual de cuentas de usuario, credenciales, perfiles activos y control de acceso del sistema AGUACOL.',
        features: ['Alta y gestión de cuentas', 'Perfiles activos de planta', 'Autenticación vigente intacta'],
      },
      {
        id: 'admin-roles-permisos',
        view: 'usuarios-roles-estructura',
        title: 'Roles, permisos y auditoría',
        icon: 'shield',
        status: 'pendiente',
        requiredView: 'usuarios',
        description:
          'Estructura planificada para administrar los 8 perfiles corporativos, permisos por módulo/funcionalidad y registro centralizado de actividad.',
        features: [
          '8 perfiles propuestos (Admin, Jefe, Planificador, Técnico, Bodeguero, Comprador, Producción, Gerencia)',
          'Matriz de permisos por módulo y funcionalidad',
          'Registro centralizado de actividad',
        ],
      },
    ],
  },
]

export const ERP_MODULE_MAP = Object.fromEntries(ERP_MODULES.map((m) => [m.id, m]))

/**
 * Mapa de vista -> jerarquía para generar breadcrumbs consistentes:
 * Inicio / <Módulo> / <Submódulo>
 */
export const VIEW_BREADCRUMB_META = {
  // Hubs de los 4 módulos principales
  'modulo-pm': { moduleId: 'modulo-pm', label: 'Planificación de mantenimiento', isModuleHub: true },
  'modulo-mm': { moduleId: 'modulo-mm', label: 'Gestión de materiales', isModuleHub: true },
  'modulo-kpi': { moduleId: 'modulo-kpi', label: 'Indicadores KPI', isModuleHub: true },
  'modulo-usuarios': { moduleId: 'modulo-usuarios', label: 'Usuarios y roles', isModuleHub: true },

  // Submódulos PM
  'arbol-activos': { moduleId: 'modulo-pm', label: 'Árbol de activos' },
  'gestion-componentes': { moduleId: 'modulo-pm', label: 'Gestión de componentes' },
  'solicitud-mantenimiento': { moduleId: 'modulo-pm', label: 'Solicitudes de mantenimiento' },
  'ordenes-trabajo': { moduleId: 'modulo-pm', label: 'Órdenes de trabajo' },
  'mantenimiento-preventivo': { moduleId: 'modulo-pm', label: 'Mantenimiento preventivo' },
  bitacora: { moduleId: 'modulo-pm', label: 'Bitácora de mantenimiento' },

  // Submódulos MM
  repuestos: { moduleId: 'modulo-mm', label: 'Inventario de repuestos' },
  'nuevo-repuesto': { moduleId: 'modulo-mm', parentView: 'bodega', parentLabel: 'Bodega', label: 'Nuevo repuesto / Entrada' },
  retiro: { moduleId: 'modulo-mm', parentView: 'bodega', parentLabel: 'Bodega', label: 'Retiro de repuestos' },
  bodega: { moduleId: 'modulo-mm', label: 'Bodega' },
  proveedores: { moduleId: 'modulo-mm', label: 'Proveedores' },
  compras: { moduleId: 'modulo-mm', label: 'Compras' },
  'facturas-mantenimiento': { moduleId: 'modulo-mm', label: 'Facturas de mantenimiento' },
  'centros-costo': { moduleId: 'modulo-mm', label: 'Centros de costo' },
  'propuestas-repuestos': { moduleId: 'modulo-mm', label: 'Codificación y propuestas de repuestos' },
  'solicitudes-mejora-erp': { moduleId: 'modulo-mm', label: 'Solicitudes de mejora del ERP' },

  // Submódulos KPI
  disponibilidad: { moduleId: 'modulo-kpi', label: 'KPI de Disponibilidad' },
  dashboard: { moduleId: 'modulo-kpi', label: 'Dashboard de Mantenimiento' },
  'dashboard-inventario': { moduleId: 'modulo-kpi', label: 'Dashboard de Inventario' },
  'kpi-compras': { moduleId: 'modulo-kpi', label: 'KPI Gestión de compras' },

  // Submódulos Usuarios y roles
  usuarios: { moduleId: 'modulo-usuarios', label: 'Administración de usuarios' },
  'usuarios-roles-estructura': { moduleId: 'modulo-usuarios', label: 'Roles, permisos y auditoría' },
  'push-iphone': { moduleId: null, label: 'Notificaciones' },
}

/**
 * Construye la ruta de navegación jerárquica para cualquier vista activa.
 * Ejemplo: [{ label: 'Inicio', view: 'home' }, { label: 'Planificación de mantenimiento', view: 'modulo-pm' }, { label: 'Órdenes de trabajo', view: 'ordenes-trabajo' }]
 */
export function getBreadcrumbTrail(activeView, isViewAllowedFn = () => true) {
  if (!activeView || activeView === 'home' || activeView === 'login') return []
  const meta = VIEW_BREADCRUMB_META[activeView]
  if (!meta) return []

  const trail = []
  if (isViewAllowedFn('home')) {
    trail.push({ label: 'Inicio', view: 'home' })
  }

  if (meta.isModuleHub) {
    trail.push({ label: meta.label, view: activeView })
    return trail
  }

  if (meta.moduleId && ERP_MODULE_MAP[meta.moduleId] && isViewAllowedFn(meta.moduleId)) {
    trail.push({
      label: ERP_MODULE_MAP[meta.moduleId].name,
      view: meta.moduleId,
    })
  }

  if (meta.parentView && isViewAllowedFn(meta.parentView)) {
    trail.push({
      label: meta.parentLabel,
      view: meta.parentView,
    })
  }

  trail.push({ label: meta.label, view: activeView })
  return trail
}

/**
 * Datos estructurados para las interfaces iniciales de submódulos pendientes
 * (cero registros ficticios, cero cambios en BD).
 */
export const COMPONENTES_HIERARCHY_LEVELS = [
  { level: 1, name: 'Equipo', example: 'Máquina principal del maestro (ej. Extrusora M4, Sopladora S1)' },
  { level: 2, name: 'Sistema', example: 'Sistema motriz, eléctrico, hidráulico, neumático o de refrigeración' },
  { level: 3, name: 'Subsistema', example: 'Unidad de extrusión, cabezal, carro robot o circuito de agua helada' },
  { level: 4, name: 'Conjunto', example: 'Grupo motor-reductor, tablero VDF, bloque distribuidor de refrigeración' },
  { level: 5, name: 'Componente', example: 'Motor eléctrico, variador, PLC, válvula proporcional, rodamiento' },
  { level: 6, name: 'Subcomponente', example: 'Sello mecánico, terminal eléctrico, retén, sensor inductivo, perno' },
]

export const COMPONENTES_DISCIPLINAS = [
  { name: 'Eléctricos', items: ['Motores', 'Variadores', 'Relés', 'Contactores', 'Cables', 'Terminales'] },
  { name: 'Mecánicos', items: ['Reductores', 'Rodamientos', 'Pernos', 'Tuercas', 'Sellos'] },
  { name: 'Hidráulicos', items: ['Válvulas', 'Mangueras', 'Sellos', 'Actuadores'] },
  { name: 'Neumáticos', items: ['Válvulas', 'Mangueras', 'Reguladores', 'Sellos'] },
  { name: 'Electrónicos', items: ['PLC', 'Sensores', 'Módulos I/O', 'Controladores'] },
  { name: 'Refrigeración', items: ['Intercambiadores', 'Bombas', 'Válvulas', 'Mangueras', 'Sensores térmicos'] },
]

export const PERFILES_PROPUESTOS = [
  { name: 'Administrador', scope: 'Gobierno total de módulos, parámetros, usuarios, roles y auditoría.' },
  { name: 'Jefe de mantenimiento', scope: 'Planificación PM, aprobación de prioridades, validación KPI y supervisión general.' },
  { name: 'Planificador', scope: 'Programación de OT, planes preventivos, calendario y coordinación de repuestos.' },
  { name: 'Técnico de mantenimiento', scope: 'Ejecución de OT en Kanban, registro en bitácora y consulta de activos.' },
  { name: 'Bodeguero', scope: 'Control de entradas, salidas, ubicaciones físicas y retiros asociados a OT.' },
  { name: 'Comprador', scope: 'Solicitudes de compra, cotizaciones, proveedores, OC y seguimiento de pedidos.' },
  { name: 'Producción', scope: 'Levantamiento de solicitudes, consulta de estado de OT y planificación operacional.' },
  { name: 'Gerencia', scope: 'Visualización ejecutiva de Indicadores KPI de mantenimiento, materiales y compras.' },
]
