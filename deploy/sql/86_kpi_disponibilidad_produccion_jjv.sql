-- ============================================================================
-- Migración 86: Estructura independiente para KPI de Disponibilidad Producción JJV
--
-- Principios de diseño y protección de datos:
-- 1. Separación estricta del KPI de Plásticos: NO modifica registro_disponibilidad,
--    equipo, orden_trabajo, bitacora_mantenimiento ni vistas existentes.
-- 2. Define las 11 unidades productivas oficiales de Producción JJV:
--    JJV Línea 1..10 (vinculadas a sus UUID reales en public.equipo) y Cloro
--    (unidad lógica agrupando los activos de Galpón de Cloro sin duplicar equipos).
-- 3. No inserta horas ficticias: planificación y detenciones comienzan vacías.
-- 4. 100% idempotente y con RLS + permisos estrictos (mant_admin escribe,
--    mant_authenticated solo lectura, mant_anon sin acceso).
-- ============================================================================

BEGIN;

-- 1. Catálogo oficial de las 11 unidades productivas KPI de Producción JJV
CREATE TABLE IF NOT EXISTS public.kpi_unidad_jjv (
  codigo text PRIMARY KEY,
  nombre text NOT NULL UNIQUE,
  orden integer NOT NULL UNIQUE,
  tipo_unidad text NOT NULL CHECK (tipo_unidad IN ('linea_equipo', 'agrupacion_logica')),
  equipo_id uuid REFERENCES public.equipo(id) ON DELETE RESTRICT,
  ubicacion_tecnica_id uuid REFERENCES public.ubicacion_tecnica(id) ON DELETE SET NULL,
  descripcion text,
  activa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.kpi_unidad_jjv IS
  'Unidades productivas oficiales para KPI de Disponibilidad de Producción JJV (JJV Líneas 1-10 y unidad lógica Cloro).';

-- 2. Relación explícita de activos reales (y sus componentes) con cada unidad KPI JJV
CREATE TABLE IF NOT EXISTS public.kpi_unidad_jjv_equipo (
  unidad_codigo text NOT NULL REFERENCES public.kpi_unidad_jjv(codigo) ON DELETE CASCADE,
  equipo_id uuid NOT NULL REFERENCES public.equipo(id) ON DELETE CASCADE,
  es_principal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (unidad_codigo, equipo_id)
);

CREATE INDEX IF NOT EXISTS idx_kpi_unidad_jjv_equipo_eq
  ON public.kpi_unidad_jjv_equipo (equipo_id);

-- 3. Planificación operacional diaria por unidad JJV y turno (sin datos inventados)
CREATE TABLE IF NOT EXISTS public.jjv_planificacion_diaria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unidad_codigo text NOT NULL REFERENCES public.kpi_unidad_jjv(codigo) ON DELETE RESTRICT,
  fecha date NOT NULL,
  turno text NOT NULL DEFAULT 'Jornada completa'
    CHECK (turno IN ('Mañana', 'Tarde', 'Noche', 'Jornada completa')),
  horas_programadas numeric(6,2) NOT NULL DEFAULT 0
    CHECK (horas_programadas >= 0 AND horas_programadas <= 24),
  sin_produccion boolean NOT NULL DEFAULT false,
  observaciones text,
  origen text NOT NULL DEFAULT 'Manual'
    CHECK (origen IN ('Manual', 'Excel')),
  registrado_por uuid DEFAULT public.app_uid(),
  registrado_por_nombre text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT jjv_plan_sin_prod_check CHECK (NOT sin_produccion OR horas_programadas = 0),
  CONSTRAINT jjv_plan_obs_len CHECK (length(COALESCE(observaciones, '')) <= 1000),
  CONSTRAINT jjv_plan_unidad_fecha_turno_uq UNIQUE (unidad_codigo, fecha, turno)
);

CREATE INDEX IF NOT EXISTS idx_jjv_plan_fecha_unidad
  ON public.jjv_planificacion_diaria (fecha DESC, unidad_codigo);

-- 4. Detenciones validadas de Producción JJV (vinculables a OT sin modificar orden_trabajo)
CREATE TABLE IF NOT EXISTS public.jjv_detencion_validada (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unidad_codigo text NOT NULL REFERENCES public.kpi_unidad_jjv(codigo) ON DELETE RESTRICT,
  fecha date NOT NULL,
  turno text NOT NULL DEFAULT 'Jornada completa'
    CHECK (turno IN ('Mañana', 'Tarde', 'Noche', 'Jornada completa')),
  duracion_horas numeric(6,2) NOT NULL
    CHECK (duracion_horas > 0 AND duracion_horas <= 24),
  impacto_productivo_confirmado boolean NOT NULL DEFAULT true,
  estado_validacion text NOT NULL DEFAULT 'Validada'
    CHECK (estado_validacion IN ('Validada', 'Omitida')),
  causa text NOT NULL DEFAULT 'Falla mecánica',
  orden_trabajo_id uuid REFERENCES public.orden_trabajo(id) ON DELETE SET NULL,
  equipo_afectado_id uuid REFERENCES public.equipo(id) ON DELETE SET NULL,
  descripcion text,
  observaciones text,
  validado_por uuid DEFAULT public.app_uid(),
  validado_por_nombre text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT jjv_det_desc_len CHECK (length(COALESCE(descripcion, '')) <= 1000),
  CONSTRAINT jjv_det_obs_len CHECK (length(COALESCE(observaciones, '')) <= 1000)
);

CREATE INDEX IF NOT EXISTS idx_jjv_det_fecha_unidad
  ON public.jjv_detencion_validada (fecha DESC, unidad_codigo);

CREATE INDEX IF NOT EXISTS idx_jjv_det_ot
  ON public.jjv_detencion_validada (orden_trabajo_id)
  WHERE orden_trabajo_id IS NOT NULL;

-- Evitar descontar dos veces la misma OT sobre la misma unidad, fecha y turno
CREATE UNIQUE INDEX IF NOT EXISTS idx_jjv_det_ot_unidad_fecha_turno_uq
  ON public.jjv_detencion_validada (orden_trabajo_id, unidad_codigo, fecha, turno)
  WHERE orden_trabajo_id IS NOT NULL;

-- 5. Poblar idempotente de las 11 unidades productivas oficiales de Producción JJV
INSERT INTO public.kpi_unidad_jjv (codigo, nombre, orden, tipo_unidad, equipo_id, ubicacion_tecnica_id, descripcion)
SELECT
  u.codigo,
  u.nombre,
  u.orden,
  u.tipo_unidad,
  e.id,
  CASE WHEN u.codigo = 'JJV-CLORO' THEN ut.id ELSE e.ubicacion_tecnica_id END,
  u.descripcion
FROM (
  VALUES
    ('JJV-L01', 'JJV Línea 1',  1,  'linea_equipo',      'AGL-JJV-PROD-L01', 'Línea productiva 1 de Galpón Producción JJV'),
    ('JJV-L02', 'JJV Línea 2',  2,  'linea_equipo',      'AGL-JJV-PROD-L02', 'Línea productiva 2 de Galpón Producción JJV'),
    ('JJV-L03', 'JJV Línea 3',  3,  'linea_equipo',      'AGL-JJV-PROD-L03', 'Línea productiva 3 de Galpón Producción JJV'),
    ('JJV-L04', 'JJV Línea 4',  4,  'linea_equipo',      'AGL-JJV-PROD-L04', 'Línea productiva 4 de Galpón Producción JJV'),
    ('JJV-L05', 'JJV Línea 5',  5,  'linea_equipo',      'AGL-JJV-PROD-L05', 'Línea productiva 5 de Galpón Producción JJV'),
    ('JJV-L06', 'JJV Línea 6',  6,  'linea_equipo',      'AGL-JJV-PROD-L06', 'Línea productiva 6 de Galpón Producción JJV'),
    ('JJV-L07', 'JJV Línea 7',  7,  'linea_equipo',      'AGL-JJV-PROD-L07', 'Línea productiva 7 de Galpón Producción JJV'),
    ('JJV-L08', 'JJV Línea 8',  8,  'linea_equipo',      'AGL-JJV-PROD-L08', 'Línea productiva 8 de Galpón Producción JJV'),
    ('JJV-L09', 'JJV Línea 9',  9,  'linea_equipo',      'AGL-JJV-PROD-L09', 'Línea productiva 9 de Galpón Producción JJV'),
    ('JJV-L10', 'JJV Línea 10', 10, 'linea_equipo',      'AGL-JJV-PROD-L10', 'Línea productiva 10 de Galpón Producción JJV'),
    ('JJV-CLORO', 'Cloro',      11, 'agrupacion_logica', NULL,               'Unidad productiva lógica que agrupa activos operativos de Galpón de Cloro')
) AS u(codigo, nombre, orden, tipo_unidad, eq_codigo, descripcion)
LEFT JOIN public.equipo e ON e.codigo = u.eq_codigo
LEFT JOIN public.ubicacion_tecnica ut ON ut.codigo = 'AGL-JJV-CLORO'
ON CONFLICT (codigo) DO UPDATE
SET
  nombre = EXCLUDED.nombre,
  orden = EXCLUDED.orden,
  equipo_id = COALESCE(EXCLUDED.equipo_id, public.kpi_unidad_jjv.equipo_id),
  ubicacion_tecnica_id = COALESCE(EXCLUDED.ubicacion_tecnica_id, public.kpi_unidad_jjv.ubicacion_tecnica_id),
  descripcion = EXCLUDED.descripcion;

-- 6. Mapear los equipos principales de JJV Líneas 1..10
INSERT INTO public.kpi_unidad_jjv_equipo (unidad_codigo, equipo_id, es_principal)
SELECT codigo, equipo_id, true
FROM public.kpi_unidad_jjv
WHERE equipo_id IS NOT NULL
ON CONFLICT (unidad_codigo, equipo_id) DO NOTHING;

-- 7. Mapear componentes hijos de JJV Líneas 1..10 hacia su línea principal
INSERT INTO public.kpi_unidad_jjv_equipo (unidad_codigo, equipo_id, es_principal)
SELECT u.codigo, child.id, false
FROM public.kpi_unidad_jjv u
JOIN public.equipo child ON child.equipo_padre_id = u.equipo_id
WHERE u.equipo_id IS NOT NULL
ON CONFLICT (unidad_codigo, equipo_id) DO NOTHING;

-- 8. Mapear todos los activos de Galpón de Cloro hacia la unidad lógica JJV-CLORO
INSERT INTO public.kpi_unidad_jjv_equipo (unidad_codigo, equipo_id, es_principal)
SELECT 'JJV-CLORO', e.id, false
FROM public.equipo e
JOIN public.ubicacion_tecnica ut ON ut.id = e.ubicacion_tecnica_id
WHERE ut.codigo = 'AGL-JJV-CLORO'
ON CONFLICT (unidad_codigo, equipo_id) DO NOTHING;

-- 9. Seguridad (RLS y privilegios por rol)
ALTER TABLE public.kpi_unidad_jjv ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpi_unidad_jjv_equipo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jjv_planificacion_diaria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jjv_detencion_validada ENABLE ROW LEVEL SECURITY;

-- Catálogos JJV: lectura autenticada; escritura solo admin
DROP POLICY IF EXISTS aguacol_jjv_unidad_select ON public.kpi_unidad_jjv;
CREATE POLICY aguacol_jjv_unidad_select ON public.kpi_unidad_jjv FOR SELECT
  TO mant_admin, mant_authenticated USING (true);

DROP POLICY IF EXISTS aguacol_jjv_unidad_eq_select ON public.kpi_unidad_jjv_equipo;
CREATE POLICY aguacol_jjv_unidad_eq_select ON public.kpi_unidad_jjv_equipo FOR SELECT
  TO mant_admin, mant_authenticated USING (true);

-- Planificación JJV: lectura autenticada; CRUD exclusivo mant_admin
DROP POLICY IF EXISTS aguacol_jjv_plan_select ON public.jjv_planificacion_diaria;
CREATE POLICY aguacol_jjv_plan_select ON public.jjv_planificacion_diaria FOR SELECT
  TO mant_admin, mant_authenticated USING (true);

DROP POLICY IF EXISTS aguacol_jjv_plan_insert ON public.jjv_planificacion_diaria;
CREATE POLICY aguacol_jjv_plan_insert ON public.jjv_planificacion_diaria FOR INSERT
  TO mant_admin WITH CHECK (true);

DROP POLICY IF EXISTS aguacol_jjv_plan_update ON public.jjv_planificacion_diaria;
CREATE POLICY aguacol_jjv_plan_update ON public.jjv_planificacion_diaria FOR UPDATE
  TO mant_admin USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS aguacol_jjv_plan_delete ON public.jjv_planificacion_diaria;
CREATE POLICY aguacol_jjv_plan_delete ON public.jjv_planificacion_diaria FOR DELETE
  TO mant_admin USING (true);

-- Detenciones validadas JJV: lectura autenticada; CRUD exclusivo mant_admin
DROP POLICY IF EXISTS aguacol_jjv_det_select ON public.jjv_detencion_validada;
CREATE POLICY aguacol_jjv_det_select ON public.jjv_detencion_validada FOR SELECT
  TO mant_admin, mant_authenticated USING (true);

DROP POLICY IF EXISTS aguacol_jjv_det_insert ON public.jjv_detencion_validada;
CREATE POLICY aguacol_jjv_det_insert ON public.jjv_detencion_validada FOR INSERT
  TO mant_admin WITH CHECK (true);

DROP POLICY IF EXISTS aguacol_jjv_det_update ON public.jjv_detencion_validada;
CREATE POLICY aguacol_jjv_det_update ON public.jjv_detencion_validada FOR UPDATE
  TO mant_admin USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS aguacol_jjv_det_delete ON public.jjv_detencion_validada;
CREATE POLICY aguacol_jjv_det_delete ON public.jjv_detencion_validada FOR DELETE
  TO mant_admin USING (true);

GRANT USAGE ON SCHEMA public TO mant_admin, mant_authenticated;
GRANT SELECT ON public.kpi_unidad_jjv, public.kpi_unidad_jjv_equipo, public.jjv_planificacion_diaria, public.jjv_detencion_validada
  TO mant_admin, mant_authenticated;
GRANT INSERT, UPDATE, DELETE ON public.jjv_planificacion_diaria, public.jjv_detencion_validada
  TO mant_admin;
REVOKE ALL ON public.kpi_unidad_jjv, public.kpi_unidad_jjv_equipo, public.jjv_planificacion_diaria, public.jjv_detencion_validada
  FROM mant_anon;
REVOKE INSERT, UPDATE, DELETE ON public.kpi_unidad_jjv, public.kpi_unidad_jjv_equipo, public.jjv_planificacion_diaria, public.jjv_detencion_validada
  FROM mant_authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
