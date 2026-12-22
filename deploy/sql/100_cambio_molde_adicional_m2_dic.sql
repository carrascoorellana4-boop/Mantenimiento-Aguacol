-- ============================================================================
-- Migración 100: Sumar 1 cambio de molde adicional en Extrusora M2 (+1 cambio, +8 h)
--                Confirmado por Jefatura de Mantenimiento (Álvaro Carrasco).
--                No resta disponibilidad ni duplica horas productivas.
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
  turnos_produccion,
  turnos_mantencion,
  cambios_molde,
  horas_cambio_molde,
  cobertura,
  origen_importacion,
  registrado_por,
  observaciones
)
SELECT
  '2026-12-18'::date,
  '0a48f66e-fcec-446d-a10e-0293df79ef25'::uuid,
  'AGL-PLA-GPL-M02',
  'Extrusora M2',
  'Plásticos / Extrusión',
  NULL,
  0.00,
  0.00,
  0.00,
  'Sin detención',
  'Cambio de molde adicional Extrusora M2 (8 h)',
  '1 cambio de molde',
  '12–18 dic',
  '2026-12-18'::date,
  0,
  0,
  1,
  8.00,
  'Validada',
  'Registro Cambio de Molde Adicional M2 (dic 2026)',
  'Álvaro Carrasco',
  'Cambio de molde adicional en Extrusora M2 confirmado por jefatura (+1 cambio de molde, +8,00 h; registro operativo aparte, no resta disponibilidad).'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.registro_disponibilidad rd
  WHERE rd.equipo_id = '0a48f66e-fcec-446d-a10e-0293df79ef25'::uuid
    AND rd.origen_importacion = 'Registro Cambio de Molde Adicional M2 (dic 2026)'
);

COMMIT;

NOTIFY pgrst, 'reload schema';
