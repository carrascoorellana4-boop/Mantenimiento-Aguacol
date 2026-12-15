-- ============================================================================
-- Migración 87: Registrar planificación de producción Plásticos (12–18 dic 2026)
-- Período: sábado 12/12/2026 al viernes 18/12/2026
-- Consolidación oficial:
--   - Extrusión (M1–M5): 736 h (92 turnos) + 1 cambio de molde (8 h en M2)
--   - Inyección (Inyectora 2, Preformas 1 y 2): 304 h (38 turnos)
--   - Total: 1.040 h productivas (130 turnos), 0 h mantención programada
--
-- Idempotente: solo reemplaza registros del mismo período y origen_importacion,
-- sin afectar períodos anteriores (noviembre, 05–11 dic) ni detenciones OT.
-- ============================================================================

BEGIN;

DELETE FROM public.registro_disponibilidad
WHERE periodo = '12–18 dic'
  AND origen_importacion = 'Planilla Consolidada Producción (12–18 dic)';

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
  '2026-12-12'::date,
  '2026-12-18'::date,
  '12–18 dic',
  e.id,
  e.codigo,
  e.nombre,
  e.area,
  d.horas_disponibles,
  0.00,
  'Sin detención',
  NULL,
  d.turnos_produccion || ' turnos prod',
  d.turnos_produccion,
  0,
  0.00,
  d.cambios_molde,
  d.horas_cambio_molde,
  'Planificada y validada',
  'Planilla Consolidada Producción (12–18 dic)',
  'media_1797334545838_3030436f.png',
  'Planificación Producción',
  d.observaciones
FROM (
  VALUES
    ('AGL-PLA-GPL-M01',         168.00, 21, 0, 0.00, 'Planificación 12–18 dic 2026: 168 h productivas (21 turnos). Sin horas sin programación ni cambios de molde.'),
    ('AGL-PLA-GPL-M02',         160.00, 20, 1, 8.00, 'Planificación 12–18 dic 2026: 160 h productivas (20 turnos). 1 cambio de molde programado (8 h); no se imputa como tiempo de mantención.'),
    ('AGL-PLA-GPL-M03',         136.00, 17, 0, 0.00, 'Planificación 12–18 dic 2026: 136 h productivas (17 turnos). 32 h sin programación (no imputadas como falla).'),
    ('AGL-PLA-GPL-M04',         136.00, 17, 0, 0.00, 'Planificación 12–18 dic 2026: 136 h productivas (17 turnos). 32 h sin programación (no imputadas como falla).'),
    ('AGL-PLA-GPL-M05',         136.00, 17, 0, 0.00, 'Planificación 12–18 dic 2026: 136 h productivas (17 turnos). 32 h sin programación (no imputadas como falla).'),
    ('AGL-PLA-GPL-INY-02',      136.00, 17, 0, 0.00, 'Planificación 12–18 dic 2026: 136 h productivas (17 turnos). 32 h sin programación (no imputadas como falla).'),
    ('AGL-PLA-GPL-INY-PREF',    168.00, 21, 0, 0.00, 'Planificación 12–18 dic 2026: 168 h productivas (21 turnos). Sin horas sin programación.'),
    ('AGL-PLA-GPL-INY-PREF-02',   0.00,  0, 0, 0.00, 'Planificación 12–18 dic 2026: 0 h productivas (0 turnos). 160 h sin programación (no imputadas como falla ni mantención).')
) AS d(codigo_equipo, horas_disponibles, turnos_produccion, cambios_molde, horas_cambio_molde, observaciones)
JOIN public.equipo e ON e.codigo = d.codigo_equipo;

COMMIT;

NOTIFY pgrst, 'reload schema';
