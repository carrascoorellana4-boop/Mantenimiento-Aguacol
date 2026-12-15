-- ============================================================================
-- Migración 89: Incorporar horas perdidas por falla en Extrusión (30 nov – 11 dic 2026)
-- Fuente: tabla "2. Detalle de fallas cuantificadas" (11 eventos)
--   - M1 (AGL-PLA-GPL-M01): 3 eventos = 1,85 h (1 h 51 min)
--   - M2 (AGL-PLA-GPL-M02): 3 eventos = 3,98 h (3 h 59 min)
--   - M3 (AGL-PLA-GPL-M03): 3 eventos = 5,68 h (5 h 41 min)
--   - M4 (AGL-PLA-GPL-M04): 2 eventos = 7,65 h (7 h 39 min)
--   - Total: 19,16 h (1.150 min = 19 h 10 min exactos; 19 h 11 min referencial por segundos)
--
-- Idempotente: solo reemplaza filas con el mismo origen_importacion,
-- sin alterar horas_disponibles ni registros previos.
-- ============================================================================

BEGIN;

DELETE FROM public.registro_disponibilidad
WHERE origen_importacion = 'Registro Fallas Cuantificadas Extrusión (30 nov–11 dic 2026)';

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
  d.duracion_texto,
  0,
  ROUND((d.horas_mantencion / 8.0)::numeric, 2),
  d.horas_mantencion,
  0,
  0.00,
  'Validada',
  'Registro Fallas Cuantificadas Extrusión (30 nov–11 dic 2026)',
  'media_1797337308334_5bdfcb3a.png',
  'Jefe de Mantenimiento',
  d.observaciones
FROM (
  VALUES
    ('2026-11-30'::date, '14–30 nov', 'AGL-PLA-GPL-M02', 1.63::numeric(6,2), '1 h 38 min', 'Rosca dañada en bypass',              'Falla cuantificada M2 del 30/11/2026: Rosca dañada en bypass (1 h 38 min = 1,63 h).'),
    ('2026-12-04'::date, '01–04 dic', 'AGL-PLA-GPL-M04', 7.43::numeric(6,2), '7 h 26 min', 'Corrección altura cavidad N.° 4',     'Falla cuantificada M4 del 04/12/2026: Corrección altura cavidad N.° 4 (7 h 26 min = 7,43 h).'),
    ('2026-12-04'::date, '01–04 dic', 'AGL-PLA-GPL-M03', 1.17::numeric(6,2), '1 h 10 min', 'Robot golpea molde derecho',          'Falla cuantificada M3 del 04/12/2026: Robot golpea molde derecho (1 h 10 min = 1,17 h).'),
    ('2026-12-05'::date, '05–11 dic', 'AGL-PLA-GPL-M04', 0.22::numeric(6,2), '13 min',     'Ajuste de moledora',                  'Falla cuantificada M4 del 05/12/2026: Ajuste de moledora (13 min = 0,22 h).'),
    ('2026-12-07'::date, '05–11 dic', 'AGL-PLA-GPL-M03', 0.38::numeric(6,2), '23 min',     'Falta de llaves de refrigeración',    'Falla cuantificada M3 del 07/12/2026: Falta de llaves de refrigeración (23 min = 0,38 h).'),
    ('2026-12-07'::date, '05–11 dic', 'AGL-PLA-GPL-M02', 2.07::numeric(6,2), '2 h 04 min', 'Problemas con cuchillos',             'Falla cuantificada M2 del 07/12/2026: Problemas con cuchillos (2 h 04 min = 2,07 h).'),
    ('2026-12-07'::date, '05–11 dic', 'AGL-PLA-GPL-M01', 0.37::numeric(6,2), '22 min',     'Falla de moledora',                   'Falla cuantificada M1 del 07/12/2026: Falla de moledora (22 min = 0,37 h).'),
    ('2026-12-07'::date, '05–11 dic', 'AGL-PLA-GPL-M02', 0.28::numeric(6,2), '17 min',     'Cinta trabada',                       'Falla cuantificada M2 del 07/12/2026: Cinta trabada (17 min = 0,28 h).'),
    ('2026-12-07'::date, '05–11 dic', 'AGL-PLA-GPL-M01', 0.75::numeric(6,2), '45 min',     'Cortante superior suelto',            'Falla cuantificada M1 del 07/12/2026: Cortante superior suelto (45 min = 0,75 h).'),
    ('2026-12-07'::date, '05–11 dic', 'AGL-PLA-GPL-M01', 0.73::numeric(6,2), '44 min',     'Cortante de mangas trabado',          'Falla cuantificada M1 del 07/12/2026: Cortante de mangas trabado (44 min = 0,73 h).'),
    ('2026-12-11'::date, '05–11 dic', 'AGL-PLA-GPL-M03', 4.13::numeric(6,2), '4 h 08 min', 'Pernos rodados de cuchillo derecho',  'Falla cuantificada M3 del 11/12/2026: Pernos rodados de cuchillo derecho (4 h 08 min = 4,13 h).')
) AS d(fecha, periodo, codigo_equipo, horas_mantencion, duracion_texto, motivo, observaciones)
JOIN public.equipo e ON e.codigo = d.codigo_equipo;

COMMIT;

NOTIFY pgrst, 'reload schema';
