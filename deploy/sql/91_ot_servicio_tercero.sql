-- ============================================================================
-- Migración 91: Órdenes de Trabajo con Necesidad de Servicio a Tercero
--               y soporte de asignación de múltiples equipos por OT
--
-- Idempotente y no destructiva:
--   - No modifica registros existentes de public.orden_trabajo.
--   - Mantiene equipo_id como equipo principal (compatibilidad 100% con KPI,
--     Árbol de Activos y filtros por área) y agrega equipos_adicionales (jsonb)
--     para asociar múltiples equipos a una misma OT.
--   - Agrega campos estructurados para necesidad de servicio externo y
--     generación del documento formal de respaldo para terceros.
-- ============================================================================

BEGIN;

ALTER TABLE public.orden_trabajo
  ADD COLUMN IF NOT EXISTS es_servicio_tercero boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS proveedor_id uuid REFERENCES public.proveedor(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tercero_nombre text,
  ADD COLUMN IF NOT EXISTS tercero_rut text,
  ADD COLUMN IF NOT EXISTS tercero_contacto text,
  ADD COLUMN IF NOT EXISTS tercero_tipo_servicio text,
  ADD COLUMN IF NOT EXISTS tercero_alcance text,
  ADD COLUMN IF NOT EXISTS tercero_fecha_requerida date,
  ADD COLUMN IF NOT EXISTS equipos_adicionales jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_orden_trabajo_servicio_tercero
  ON public.orden_trabajo (es_servicio_tercero)
  WHERE es_servicio_tercero = true;

CREATE INDEX IF NOT EXISTS idx_orden_trabajo_proveedor_id
  ON public.orden_trabajo (proveedor_id)
  WHERE proveedor_id IS NOT NULL;

COMMENT ON COLUMN public.orden_trabajo.es_servicio_tercero IS 'Indica si la OT corresponde a una necesidad de servicio a un tercero/contratista externo.';
COMMENT ON COLUMN public.orden_trabajo.proveedor_id IS 'Referencia opcional al maestro public.proveedor.';
COMMENT ON COLUMN public.orden_trabajo.tercero_nombre IS 'Razón social o nombre del contratista/proveedor externo.';
COMMENT ON COLUMN public.orden_trabajo.tercero_rut IS 'RUT o identificador tributario del tercero.';
COMMENT ON COLUMN public.orden_trabajo.tercero_contacto IS 'Contacto de referencia (nombre, teléfono o correo) del tercero.';
COMMENT ON COLUMN public.orden_trabajo.tercero_tipo_servicio IS 'Categoría del servicio externo solicitado.';
COMMENT ON COLUMN public.orden_trabajo.tercero_alcance IS 'Alcance técnico, condiciones de seguridad o entregables para el documento de respaldo.';
COMMENT ON COLUMN public.orden_trabajo.tercero_fecha_requerida IS 'Fecha requerida o comprometida para la ejecución del servicio externo.';
COMMENT ON COLUMN public.orden_trabajo.equipos_adicionales IS 'Lista JSON de equipos adicionales asignados a la OT ({id, codigo, nombre, area}).';

COMMIT;

-- Recargar caché de esquema de PostgREST de inmediato
NOTIFY pgrst, 'reload schema';
