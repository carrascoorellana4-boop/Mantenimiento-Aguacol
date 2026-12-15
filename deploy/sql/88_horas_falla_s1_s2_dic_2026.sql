-- ============================================================================
-- Migración 88: Incorporar horas perdidas por falla en S1 y S2 (03–12 dic 2026)
-- Fuente: tabla "Horas perdidas actualizadas por falla" (6 eventos)
--   - S1 (AGL-SOP-S01): 5 eventos = 29,04 h (03/12, 10/12 x2, 11/12, 12/12)
--   - S2 (AGL-SOP-S02): 1 evento  =  1,86 h (09/12)
--   - Total: 30,90 h (suma exacta de los 6 valores redondeados; 30,89 h sin redondeo intermedio)
--
-- Idempotente: solo reemplaza filas con el mismo origen_importacion,
-- sin modificar horas_disponibles, períodos previos ni validaciones de OTs.
-- ============================================================================

BEGIN;

DELETE FROM public.registro_disponibilidad
WHERE origen_importacion = 'Registro Horas Perdidas por Falla S1-S2 (dic 2026)';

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
  d.rango_horario,
  0,
  ROUND((d.horas_mantencion / 8.0)::numeric, 2),
  d.horas_mantencion,
  0,
  0.00,
  'Validada',
  'Registro Horas Perdidas por Falla S1-S2 (dic 2026)',
  'media_1797336897972_c6775c6f.png',
  'Jefe de Mantenimiento',
  d.observaciones
FROM (
  VALUES
    ('2026-12-03'::date, '01–04 dic', 'AGL-SOP-S01',  1.39::numeric(6,2), '17:16:46 – 18:40:05', 'Detención por falla S1 (17:16:46 a 18:40:05)', 'Horas perdidas por falla S1 del 03/12/2026: 1,39 h (17:16:46 – 18:40:05).'),
    ('2026-12-09'::date, '05–11 dic', 'AGL-SOP-S02',  1.86::numeric(6,2), '17:37:40 – 19:28:58*', 'Detención por falla S2 (17:37:40 a 19:28:58*)', 'Horas perdidas por falla S2 del 09/12/2026: 1,86 h (17:37:40 – 19:28:58*).'),
    ('2026-12-10'::date, '05–11 dic', 'AGL-SOP-S01',  1.47::numeric(6,2), '08:41:12 – 10:09:16', 'Detención por falla S1 (08:41:12 a 10:09:16)', 'Horas perdidas por falla S1 del 10/12/2026 (evento 1): 1,47 h (08:41:12 – 10:09:16).'),
    ('2026-12-10'::date, '05–11 dic', 'AGL-SOP-S01', 12.02::numeric(6,2), '11:12:22 – 23:13:43', 'Detención por falla S1 (11:12:22 a 23:13:43)', 'Horas perdidas por falla S1 del 10/12/2026 (evento 2): 12,02 h (11:12:22 – 23:13:43).'),
    ('2026-12-11'::date, '05–11 dic', 'AGL-SOP-S01',  9.28::numeric(6,2), '09:49:00 – 19:05:48', 'Detención por falla S1 (09:49:00 a 19:05:48)', 'Horas perdidas por falla S1 del 11/12/2026: 9,28 h (09:49:00 – 19:05:48).'),
    ('2026-12-12'::date, '12–18 dic', 'AGL-SOP-S01',  4.88::numeric(6,2), '08:35:51 – 13:28:23', 'Detención por falla S1 (08:35:51 a 13:28:23)', 'Horas perdidas por falla S1 del 12/12/2026: 4,88 h (08:35:51 – 13:28:23).')
) AS d(fecha, periodo, codigo_equipo, horas_mantencion, rango_horario, motivo, observaciones)
JOIN public.equipo e ON e.codigo = d.codigo_equipo;

COMMIT;

NOTIFY pgrst, 'reload schema';
