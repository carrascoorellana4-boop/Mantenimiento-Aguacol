-- ============================================================================
-- Migración 85: Incorporar horas operacionales programadas (05/12/2026 al 11/12/2026)
-- Planificación oficial de producción de Plásticos (11 máquinas productivas)
-- Base: 8 horas por turno productivo | Total: 1.208 horas (151 turnos productivos)
-- Extrusión: 720 h (90 turnos) | Soplado PET e Inyección: 488 h (61 turnos)
--
-- Reglas estrictas:
-- - Registros diarios por máquina (sin resumen semanal duplicado).
-- - Idempotente por (fecha, equipo_id, origen_importacion) sin borrar ni alterar
--   registros históricos ni detenciones validadas.
-- - No imputa horas de mantención por cambios de molde, turnos vacíos ni "DETENIDA".
-- ============================================================================

BEGIN;

WITH datos_planificacion (
  fecha,
  codigo_equipo,
  horas_disponibles,
  turnos_produccion,
  cambios_molde,
  horas_cambio_molde,
  cobertura,
  observaciones
) AS (
  VALUES
  -- ===================== 05/12/2026 (Total: 160 h / 20 turnos) =====================
  ('2026-12-05'::date, 'AGL-PLA-GPL-M01',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-05'::date, 'AGL-PLA-GPL-M02',         16.00, 2, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 2 turnos productivos (16 h).'),
  ('2026-12-05'::date, 'AGL-PLA-GPL-M03',         16.00, 2, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 2 turnos productivos (16 h).'),
  ('2026-12-05'::date, 'AGL-PLA-GPL-M04',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-05'::date, 'AGL-PLA-GPL-M05',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-05'::date, 'AGL-SOP-S01',              8.00, 1, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 1 turno productivo (8 h).'),
  ('2026-12-05'::date, 'AGL-SOP-S02',             16.00, 2, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 2 turnos productivos (16 h).'),
  ('2026-12-05'::date, 'AGL-PLA-GPL-INY-BOR',     16.00, 2, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 2 turnos productivos (16 h).'),
  ('2026-12-05'::date, 'AGL-PLA-GPL-INY-02',       0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: sin turnos productivos programados.'),
  ('2026-12-05'::date, 'AGL-PLA-GPL-INY-PREF',     0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: sin turnos productivos programados.'),
  ('2026-12-05'::date, 'AGL-PLA-GPL-INY-PREF-02', 16.00, 2, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 2 turnos productivos (16 h).'),

  -- ===================== 06/12/2026 (Total: 72 h / 9 turnos) =======================
  ('2026-12-06'::date, 'AGL-PLA-GPL-M01',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-06'::date, 'AGL-PLA-GPL-M02',          0.00, 0, 0, 0.00, 'Pendiente de verificación', 'Planificación 06/12 muestra fabricación esperada, pero las casillas de turnos no indican productos asignados. Se mantienen 0 h provisionalmente; verificación pendiente (no se inventan turnos).'),
  ('2026-12-06'::date, 'AGL-PLA-GPL-M03',          0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: sin turnos productivos programados.'),
  ('2026-12-06'::date, 'AGL-PLA-GPL-M04',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-06'::date, 'AGL-PLA-GPL-M05',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-06'::date, 'AGL-SOP-S01',              0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: sin turnos productivos programados.'),
  ('2026-12-06'::date, 'AGL-SOP-S02',              0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: sin turnos productivos programados.'),
  ('2026-12-06'::date, 'AGL-PLA-GPL-INY-BOR',      0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: sin turnos productivos programados.'),
  ('2026-12-06'::date, 'AGL-PLA-GPL-INY-02',       0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: sin turnos productivos programados.'),
  ('2026-12-06'::date, 'AGL-PLA-GPL-INY-PREF',     0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: sin turnos productivos programados.'),
  ('2026-12-06'::date, 'AGL-PLA-GPL-INY-PREF-02',  0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: sin turnos productivos programados.'),

  -- ===================== 07/12/2026 (Total: 216 h / 27 turnos) =====================
  ('2026-12-07'::date, 'AGL-PLA-GPL-M01',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-07'::date, 'AGL-PLA-GPL-M02',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-07'::date, 'AGL-PLA-GPL-M03',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-07'::date, 'AGL-PLA-GPL-M04',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-07'::date, 'AGL-PLA-GPL-M05',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-07'::date, 'AGL-SOP-S01',              8.00, 1, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 1 turno productivo (8 h).'),
  ('2026-12-07'::date, 'AGL-SOP-S02',             16.00, 2, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 2 turnos productivos (16 h).'),
  ('2026-12-07'::date, 'AGL-PLA-GPL-INY-BOR',     24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-07'::date, 'AGL-PLA-GPL-INY-02',      24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-07'::date, 'AGL-PLA-GPL-INY-PREF',    24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-07'::date, 'AGL-PLA-GPL-INY-PREF-02',  0.00, 0, 0, 0.00, 'Pendiente de validación detención', 'Planificación 07/12 indica «DETENIDA». Registrada con 0 h productivas y 0 h de mantención; no se imputan horas de falla automáticamente sin fuente de detención validada.'),

  -- ===================== 08/12/2026 (Total: 72 h / 9 turnos) =======================
  ('2026-12-08'::date, 'AGL-PLA-GPL-M01',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: jornada destacada en rojo con 3 turnos productivos asignados (24 h conservadas).'),
  ('2026-12-08'::date, 'AGL-PLA-GPL-M02',          0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: jornada destacada en rojo sin turnos productivos asignados.'),
  ('2026-12-08'::date, 'AGL-PLA-GPL-M03',          0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: jornada destacada en rojo sin turnos productivos asignados.'),
  ('2026-12-08'::date, 'AGL-PLA-GPL-M04',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: jornada destacada en rojo con 3 turnos productivos asignados (24 h conservadas).'),
  ('2026-12-08'::date, 'AGL-PLA-GPL-M05',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: jornada destacada en rojo con 3 turnos productivos asignados (24 h conservadas).'),
  ('2026-12-08'::date, 'AGL-SOP-S01',              0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: jornada destacada en rojo sin turnos productivos asignados.'),
  ('2026-12-08'::date, 'AGL-SOP-S02',              0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: jornada destacada en rojo sin turnos productivos asignados.'),
  ('2026-12-08'::date, 'AGL-PLA-GPL-INY-BOR',      0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: jornada destacada en rojo sin turnos productivos asignados.'),
  ('2026-12-08'::date, 'AGL-PLA-GPL-INY-02',       0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: jornada destacada en rojo sin turnos productivos asignados.'),
  ('2026-12-08'::date, 'AGL-PLA-GPL-INY-PREF',     0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: jornada destacada en rojo sin turnos productivos asignados.'),
  ('2026-12-08'::date, 'AGL-PLA-GPL-INY-PREF-02',  0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: jornada destacada en rojo sin turnos productivos asignados.'),

  -- ===================== 09/12/2026 (Total: 232 h / 29 turnos) =====================
  ('2026-12-09'::date, 'AGL-PLA-GPL-M01',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-09'::date, 'AGL-PLA-GPL-M02',         16.00, 2, 1, 0.00, 'Planificada y validada', 'Planificación 09/12: turno noche (8 h) + turno tarde (8 h) = 16 h productivas. Turno mañana con cambio de molde programado (ventana asignada 8 h; duración efectiva del cambio pendiente de validación, no imputada como mantención ni duración real).'),
  ('2026-12-09'::date, 'AGL-PLA-GPL-M03',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-09'::date, 'AGL-PLA-GPL-M04',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-09'::date, 'AGL-PLA-GPL-M05',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-09'::date, 'AGL-SOP-S01',              8.00, 1, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 1 turno productivo (8 h).'),
  ('2026-12-09'::date, 'AGL-SOP-S02',             16.00, 2, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 2 turnos productivos (16 h).'),
  ('2026-12-09'::date, 'AGL-PLA-GPL-INY-BOR',     24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-09'::date, 'AGL-PLA-GPL-INY-02',      24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-09'::date, 'AGL-PLA-GPL-INY-PREF',    24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-09'::date, 'AGL-PLA-GPL-INY-PREF-02', 24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),

  -- ===================== 10/12/2026 (Total: 240 h / 30 turnos) =====================
  ('2026-12-10'::date, 'AGL-PLA-GPL-M01',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-10'::date, 'AGL-PLA-GPL-M02',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-10'::date, 'AGL-PLA-GPL-M03',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-10'::date, 'AGL-PLA-GPL-M04',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-10'::date, 'AGL-PLA-GPL-M05',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-10'::date, 'AGL-SOP-S01',              8.00, 1, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 1 turno productivo (8 h).'),
  ('2026-12-10'::date, 'AGL-SOP-S02',             16.00, 2, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 2 turnos productivos (16 h).'),
  ('2026-12-10'::date, 'AGL-PLA-GPL-INY-BOR',     24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-10'::date, 'AGL-PLA-GPL-INY-02',      24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-10'::date, 'AGL-PLA-GPL-INY-PREF',    24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-10'::date, 'AGL-PLA-GPL-INY-PREF-02', 24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),

  -- ===================== 11/12/2026 (Total: 216 h / 27 turnos) =====================
  ('2026-12-11'::date, 'AGL-PLA-GPL-M01',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-11'::date, 'AGL-PLA-GPL-M02',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-11'::date, 'AGL-PLA-GPL-M03',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-11'::date, 'AGL-PLA-GPL-M04',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-11'::date, 'AGL-PLA-GPL-M05',         24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-11'::date, 'AGL-SOP-S01',              8.00, 1, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 1 turno productivo (8 h).'),
  ('2026-12-11'::date, 'AGL-SOP-S02',             16.00, 2, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 2 turnos productivos (16 h).'),
  ('2026-12-11'::date, 'AGL-PLA-GPL-INY-BOR',     24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-11'::date, 'AGL-PLA-GPL-INY-02',      24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-11'::date, 'AGL-PLA-GPL-INY-PREF',    24.00, 3, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: 3 turnos productivos (24 h).'),
  ('2026-12-11'::date, 'AGL-PLA-GPL-INY-PREF-02',  0.00, 0, 0, 0.00, 'Planificada y validada', 'Planificación oficial 05–11 dic: sin turnos productivos programados.')
)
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
  '05–11 dic',
  e.id,
  e.codigo,
  e.nombre,
  e.area,
  d.horas_disponibles,
  0.00,
  'Sin detención',
  CASE
    WHEN d.fecha = '2026-12-09'::date AND d.codigo_equipo = 'AGL-PLA-GPL-M02'
      THEN 'Cambio de molde programado en turno mañana (ventana 8 h; duración real pendiente de validación)'
    WHEN d.fecha = '2026-12-07'::date AND d.codigo_equipo = 'AGL-PLA-GPL-INY-PREF-02'
      THEN 'Planificación indica DETENIDA (duración real pendiente de fuente validada)'
    WHEN d.fecha = '2026-12-06'::date AND d.codigo_equipo = 'AGL-PLA-GPL-M02'
      THEN 'Fabricación esperada sin productos asignados en turnos (verificación pendiente)'
    ELSE NULL
  END,
  d.turnos_produccion::text || CASE WHEN d.turnos_produccion = 1 THEN ' turno prod' ELSE ' turnos prod' END,
  d.turnos_produccion,
  0,
  0.00,
  d.cambios_molde,
  d.horas_cambio_molde,
  d.cobertura,
  'Planificación Oficial Producción (05–11 dic 2026)',
  'Planificacion_05_11_dic_2026',
  'Planificación Producción',
  d.observaciones
FROM datos_planificacion d
JOIN public.equipo e ON e.codigo = d.codigo_equipo
WHERE NOT EXISTS (
  SELECT 1
  FROM public.registro_disponibilidad rd
  WHERE rd.fecha = d.fecha
    AND rd.equipo_id = e.id
    AND rd.origen_importacion = 'Planificación Oficial Producción (05–11 dic 2026)'
);

COMMIT;

NOTIFY pgrst, 'reload schema';
