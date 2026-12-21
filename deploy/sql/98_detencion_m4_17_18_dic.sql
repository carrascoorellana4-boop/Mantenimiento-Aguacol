-- ============================================================================
-- Migración 98: Registro de detención Extrusora M4 — Jueves 17 y Viernes 18 dic 2026
--               Horario de mantención: 07:00 a 23:00 (16 h/día -> 32 h totales)
--               Idempotente: verifica antes de insertar para evitar duplicados.
-- ============================================================================

BEGIN;

INSERT INTO public.registro_disponibilidad (
  fecha,
  equipo_id,
  codigo_equipo,
  nombre_equipo,
  area,
  linea,
  horas_disponibles,
  horas_mantencion,
  horas_efectivas_mantenimiento,
  tipo_detencion,
  motivo,
  turno,
  periodo,
  fecha_fin,
  cobertura,
  origen_importacion,
  registrado_por,
  observaciones
)
SELECT
  v.fecha,
  '8584e91c-9d3b-4c04-8c1a-3c5f006ddd3f'::uuid,
  'AGL-PLA-GPL-M04',
  'Extrusora M4',
  'Plásticos / Extrusión',
  NULL,
  0.00,
  16.00,
  16.00,
  'Falla / Mantenimiento Correctivo',
  'Detención Extrusora M4 (horario mantención 07:00 a 23:00)',
  '07:00 – 23:00 (16 h)',
  '12–18 dic',
  '2026-12-18'::date,
  'Validada',
  'Registro Detención M4 (17–18 dic 2026)',
  'Álvaro Carrasco',
  v.obs
FROM (
  VALUES
    ('2026-12-17'::date, 'Detención Extrusora M4 jueves 17/12/2026 en horario de mantención 07:00 a 23:00 (16,00 h).'),
    ('2026-12-18'::date, 'Detención Extrusora M4 viernes 18/12/2026 en horario de mantención 07:00 a 23:00 (16,00 h).')
) AS v(fecha, obs)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.registro_disponibilidad rd
  WHERE rd.equipo_id = '8584e91c-9d3b-4c04-8c1a-3c5f006ddd3f'::uuid
    AND rd.fecha = v.fecha
    AND rd.origen_importacion = 'Registro Detención M4 (17–18 dic 2026)'
);

COMMIT;

NOTIFY pgrst, 'reload schema';
