-- ============================================================================
-- Migración 78: Distribuir trabajos preventivos de Extrusión (22-11-2026) a cada Extrusora (M1..M5)
-- 1) "Se rellenan bombas de lubricación de las extrusoras que se encontraban con bajo nivel. PREVENTIVO"
-- 2) "Se rellena depósito del sistema hidráulico de las extrusoras. PREVENTIVO"
-- ============================================================================

-- 1. Insertar 1 registro por cada extrusora (M1..M5) para ambos trabajos preventivos, evitando duplicados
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
  '2026-11-22T03:00:00Z'::timestamptz,
  e.id,
  'Leonel Carreño',
  false,
  'Preventiva',
  NULL,
  t.trabajo,
  'Operativo',
  'Plásticos / Extrusión',
  NULL,
  'Validación de importación',
  '844a63b6-84ff-497b-ab07-b4ae2a12cd52'::uuid,
  '658930a1-e88f-4b8a-9aa5-99ab22cdb663'::uuid
FROM public.equipo e
CROSS JOIN (
  VALUES
    ('Se rellenan bombas de lubricación de las extrusoras que se encontraban con bajo nivel. PREVENTIVO'),
    ('Se rellena depósito del sistema hidráulico de las extrusoras. PREVENTIVO')
) AS t(trabajo)
WHERE e.codigo IN (
  'AGL-PLA-GPL-M01',
  'AGL-PLA-GPL-M02',
  'AGL-PLA-GPL-M03',
  'AGL-PLA-GPL-M04',
  'AGL-PLA-GPL-M05'
)
AND NOT EXISTS (
  SELECT 1
  FROM public.bitacora_mantenimiento bm
  WHERE bm.equipo_id = e.id
    AND (bm.fecha_hora AT TIME ZONE 'America/Santiago')::date = DATE '2026-11-22'
    AND bm.trabajo_realizado = t.trabajo
);

-- 2. Asegurar que todos los registros de ambos trabajos queden clasificados como Preventiva (no falla)
UPDATE public.bitacora_mantenimiento
SET
  es_falla = false,
  tipo_intervencion = 'Preventiva',
  falla_motivo = NULL,
  tipo_falla = NULL
WHERE (fecha_hora AT TIME ZONE 'America/Santiago')::date = DATE '2026-11-22'
  AND trabajo_realizado IN (
    'Se rellenan bombas de lubricación de las extrusoras que se encontraban con bajo nivel. PREVENTIVO',
    'Se rellena depósito del sistema hidráulico de las extrusoras. PREVENTIVO'
  );

-- 3. Marcar ambos registros en bitacora_importacion_pendiente como Resuelto
UPDATE public.bitacora_importacion_pendiente
SET
  estado = 'Resuelto',
  motivo_pendiente = 'Resuelto y distribuido a Extrusoras M1, M2, M3, M4 y M5',
  resolved_at = now()
WHERE id IN (
  '2039b5ca-3318-4431-862a-921ed52bbfa9',
  '9e7769bb-1268-4f0d-96d5-bcd79eef16c5'
);

NOTIFY pgrst, 'reload schema';
