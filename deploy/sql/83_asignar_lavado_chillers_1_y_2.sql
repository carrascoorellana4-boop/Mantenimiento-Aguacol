-- ============================================================================
-- Migración 83: Asignar lavado preventivo de chillers de Extrusión (22-11-2026, Leonel Carreño)
-- a Chiller de Refrigeración 1 -- ANGES y Chiller de Refrigeración 2 -- ANGES
-- ============================================================================

INSERT INTO public.bitacora_mantenimiento (
  fecha_hora,
  equipo_id,
  tecnico,
  es_falla,
  tipo_intervencion,
  falla_motivo,
  trabajo_realizado,
  estado_final,
  area,
  tipo_falla,
  origen,
  import_batch_id,
  created_by
)
SELECT
  bip.fecha_hora,
  e.id,
  bip.tecnico,
  false,
  'Preventiva',
  NULL,
  bip.trabajo_realizado,
  'Operativo',
  e.area,
  NULL,
  'Validación de importación',
  bip.import_batch_id,
  bip.created_by
FROM public.bitacora_importacion_pendiente bip
CROSS JOIN public.equipo e
WHERE bip.id = 'd6b56a86-df1b-4e42-9411-6602c03521bc'::uuid
  AND e.codigo IN ('AGL-PLA-REF-CH-01', 'AGL-PLA-REF-CH-02')
  AND NOT EXISTS (
    SELECT 1
    FROM public.bitacora_mantenimiento bm
    WHERE bm.equipo_id = e.id
      AND (bm.fecha_hora AT TIME ZONE 'America/Santiago')::date = (bip.fecha_hora AT TIME ZONE 'America/Santiago')::date
      AND bm.trabajo_realizado = bip.trabajo_realizado
  );

UPDATE public.bitacora_importacion_pendiente
SET
  estado = 'Resuelto',
  motivo_pendiente = 'Resuelto y asignado a Chiller de Refrigeración 1 -- ANGES y Chiller de Refrigeración 2 -- ANGES',
  resolved_at = now()
WHERE id = 'd6b56a86-df1b-4e42-9411-6602c03521bc'::uuid;

NOTIFY pgrst, 'reload schema';
