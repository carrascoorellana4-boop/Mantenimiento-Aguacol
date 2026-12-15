-- ============================================================================
-- Migración 90: Incorporar horas perdidas por fallas — Inyección (30 nov – 05 dic 2026)
-- Fuente: tabla "Horas perdidas por fallas — Inyección" (4 eventos)
--   - Inyectora de preformas 1 (AGL-PLA-GPL-INY-PREF): 4 eventos = 6,36 h
--
-- Idempotente: solo reemplaza filas con el mismo origen_importacion,
-- sin alterar horas_disponibles ni registros previos.
-- ============================================================================

BEGIN;

DELETE FROM public.registro_disponibilidad
WHERE origen_importacion = 'Registro Horas Perdidas por Fallas Inyección (30 nov–05 dic 2026)';

INSERT INTO public.registro_disponibilidad (
  fecha,
  fecha_fin,
  periodo,
  equipo_id,
  codigo_equipo,
  nombre_equipo,
  area,
  horas_disponibles,
  horas_mantencion,
  tipo_detencion,
  motivo,
  turno,
  turnos_produccion,
  turnos_mantencion,
  horas_efectivas_mantenimiento,
  cambios_molde,
  horas_cambio_molde,
  cobertura,
  origen_importacion,
  archivo_origen,
  registrado_por,
  observaciones
)
SELECT
  d.fecha,
  d.fecha,
  d.periodo,
  e.id,
  e.codigo,
  e.nombre,
  e.area,
  0.00,
  d.horas_mantencion,
  'Falla / Mantenimiento Correctivo',
  d.motivo,
  NULL,
  0,
  ROUND((d.horas_mantencion / 8.0)::numeric, 2),
  d.horas_mantencion,
  0,
  0.00,
  'Validada',
  'Registro Horas Perdidas por Fallas Inyección (30 nov–05 dic 2026)',
  'media_1797338221724_fc579c14.png',
  'Jefe de Mantenimiento',
  d.observaciones
FROM (
  VALUES
    ('2026-11-30'::date, '14–30 nov', 'AGL-PLA-GPL-INY-PREF', 0.45::numeric(6,2), 'Falla cuantificada Preforma 1 (30/11)', 'Horas perdidas por falla Preforma 1 del 30/11/2026: 0,45 h.'),
    ('2026-12-02'::date, '01–04 dic', 'AGL-PLA-GPL-INY-PREF', 2.00::numeric(6,2), 'Falla cuantificada Preforma 1 (02/12)', 'Horas perdidas por falla Preforma 1 del 02/12/2026: 2,00 h.'),
    ('2026-12-04'::date, '01–04 dic', 'AGL-PLA-GPL-INY-PREF', 1.01::numeric(6,2), 'Falla cuantificada Preforma 1 (04/12)', 'Horas perdidas por falla Preforma 1 del 04/12/2026: 1,01 h.'),
    ('2026-12-05'::date, '05–11 dic', 'AGL-PLA-GPL-INY-PREF', 2.90::numeric(6,2), 'Falla cuantificada Preforma 1 (05/12)', 'Horas perdidas por falla Preforma 1 del 05/12/2026: 2,90 h.')
) AS d(fecha, periodo, codigo_equipo, horas_mantencion, motivo, observaciones)
JOIN public.equipo e ON e.codigo = d.codigo_equipo;

COMMIT;

NOTIFY pgrst, 'reload schema';
