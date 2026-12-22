-- ============================================================================
-- Migración 104: Registro de tiempos de detención Extrusión (12–18 dic 2026)
--                M1: 8 h 17 min (8,28 h)
--                M2: 7 h 22 min (7,37 h)
--                M3: 8 h 31 min (8,52 h)
--                M5: 9 h 23 min (9,38 h)
--                TOTAL: 33 h 33 min (33,55 h)
--                Idempotente: verifica antes de insertar para evitar duplicados.
-- ============================================================================

BEGIN;

WITH datos(equipo_id, codigo_equipo, nombre_equipo, horas_det, texto_duracion) AS (
  VALUES
    ('f3391b9c-1b29-4dab-9038-03feb1f0e258'::uuid, 'AGL-PLA-GPL-M01', 'Extrusora M1', 8.28, '8 h 17 min'),
    ('0a48f66e-fcec-446d-a10e-0293df79ef25'::uuid, 'AGL-PLA-GPL-M02', 'Extrusora M2', 7.37, '7 h 22 min'),
    ('4dd7f22f-0d8e-491d-bf96-1bcf86f8e749'::uuid, 'AGL-PLA-GPL-M03', 'Extrusora M3', 8.52, '8 h 31 min'),
    ('37599bdc-7394-45cb-9d5e-77b5d06745cc'::uuid, 'AGL-PLA-GPL-M05', 'Extrusora M5', 9.38, '9 h 23 min')
)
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
  archivo_origen,
  registrado_por,
  observaciones
)
SELECT
  '2026-12-18'::date,
  d.equipo_id,
  d.codigo_equipo,
  d.nombre_equipo,
  'Plásticos / Extrusión',
  NULL,
  0.00,
  d.horas_det,
  d.horas_det,
  'Falla / Mantenimiento Correctivo',
  'Tiempo perdido consolidado semana 12–18 dic (' || d.texto_duracion || ')',
  d.texto_duracion,
  '12–18 dic',
  '2026-12-18'::date,
  'Validada',
  'Registro Tiempos Perdidos Extrusión M1-M2-M3-M5 (12–18 dic 2026)',
  'media_1797949518681_483c00b7.png',
  'Álvaro Carrasco',
  'Tiempo perdido validado ' || d.nombre_equipo || ' semana 12–18 dic 2026: ' || d.texto_duracion || ' (' || d.horas_det::text || ' h).'
FROM datos d
WHERE NOT EXISTS (
  SELECT 1
  FROM public.registro_disponibilidad rd
  WHERE rd.equipo_id = d.equipo_id
    AND rd.origen_importacion = 'Registro Tiempos Perdidos Extrusión M1-M2-M3-M5 (12–18 dic 2026)'
);

COMMIT;

NOTIFY pgrst, 'reload schema';
