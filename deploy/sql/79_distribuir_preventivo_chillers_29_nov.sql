-- ============================================================================
-- Migración 79: Distribuir revisión preventiva de estanques de chillers (29-11-2026)
-- 1 registro preventivo por cada Chiller oficial (Extrusión, Inyección y PET/Soplado = 7 chillers)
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
  '2026-11-29T03:00:00Z'::timestamptz,
  e.id,
  'Maximiliano Badilla',
  false,
  'Preventiva',
  NULL,
  'Se revisan niveles de estanques de chillers de Extrusión, Inyección y PET antes de la partida nocturna. PREVENTIVO.',
  'Operativo',
  e.area,
  NULL,
  'Validación de importación',
  '844a63b6-84ff-497b-ab07-b4ae2a12cd52'::uuid,
  '658930a1-e88f-4b8a-9aa5-99ab22cdb663'::uuid
FROM public.equipo e
WHERE e.codigo IN (
  'AGL-PLA-REF-CH-01',
  'AGL-PLA-REF-CH-02',
  'AGL-PLA-GPL-INY-02-CH-01',
  'AGL-PLA-GPL-INY-BOR-CH-01',
  'AGL-PLA-GPL-INY-PREF-CH-01',
  'AGL-PLA-GPL-INY-PREF-02-CH',
  'AGL-SOP-CH-01'
)
AND NOT EXISTS (
  SELECT 1
  FROM public.bitacora_mantenimiento bm
  WHERE bm.equipo_id = e.id
    AND (bm.fecha_hora AT TIME ZONE 'America/Santiago')::date = DATE '2026-11-29'
    AND bm.trabajo_realizado = 'Se revisan niveles de estanques de chillers de Extrusión, Inyección y PET antes de la partida nocturna. PREVENTIVO.'
);

UPDATE public.bitacora_importacion_pendiente
SET
  estado = 'Resuelto',
  motivo_pendiente = 'Resuelto y distribuido a los 7 chillers (Extrusión, Inyección y PET)',
  resolved_at = now()
WHERE id = 'c75789c4-13a3-4db7-bd1d-cb36d4839b7c';

NOTIFY pgrst, 'reload schema';
