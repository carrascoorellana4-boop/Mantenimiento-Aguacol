-- ============================================================================
-- Migración 82: Asignar cambio de aceite (29-07-2026, Elias Gonzalez)
-- a los 2 compresores de pistón PET (SHANGAIR 34SH y SHANGAIR 09WM)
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
WHERE bip.id = 'f9c0b694-f9cf-4879-9b03-54dceb849f2f'::uuid
  AND e.codigo IN ('AGL-SOP-COMP-PIS-01', 'AGL-SOP-COMP-PIS-02')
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
  motivo_pendiente = 'Resuelto y asignado a Compresor Pistón SHANGAIR 34SH y Compresor Pistón SHANGAIR 09WM',
  resolved_at = now()
WHERE id = 'f9c0b694-f9cf-4879-9b03-54dceb849f2f'::uuid;

NOTIFY pgrst, 'reload schema';
