-- ============================================================================
-- Migración 74: Registrar planificación de producción y turnos (14–30 nov 2026)
-- Consolidación de 3.736 horas productivas (467 turnos-máquina) y 3 cambios de molde
-- ============================================================================

-- 1. Normalizar registros de OT previas con origen 'ot_tiempo_detencion' para que
-- no imputen 24 horas disponibles por evento, asegurando que las horas de funcionamiento
-- provengan 100% de la planificación oficial de producción.
UPDATE public.registro_disponibilidad
SET horas_disponibles = 0.00
WHERE origen_importacion = 'ot_tiempo_detencion'
  AND horas_disponibles > 0;

-- 2. Eliminar registros previos del período '14–30 nov' si existieran (idempotencia)
DELETE FROM public.registro_disponibilidad
WHERE periodo = '14–30 nov';

-- 3. Insertar las 11 máquinas productivas oficiales con el desglose de producción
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
) VALUES
-- M1 (Extrusora M1): 400 h, 50 turnos, 0 cambios de molde
(
  '2026-11-14',
  '2026-11-30',
  '14–30 nov',
  'f3391b9c-1b29-4dab-9038-03feb1f0e258',
  'AGL-PLA-GPL-M01',
  'Extrusora M1',
  'Plásticos / Extrusión',
  400.00,
  0.00,
  'Sin detención',
  NULL,
  '50 turnos prod',
  50,
  0,
  0.00,
  0,
  0.00,
  'Planificada y validada',
  'Planilla Consolidada Producción (14–30 nov)',
  'media_1796063889438_f6a407f8.jpg',
  'Planificación Producción',
  'Planificación 14–30 nov: 400 h productivas programadas (50 turnos de 8 h). Sin cambios de molde.'
),

-- M2 (Extrusora M2): 384 h, 48 turnos, 2 cambios de molde (16 h)
(
  '2026-11-14',
  '2026-11-30',
  '14–30 nov',
  '0a48f66e-fcec-446d-a10e-0293df79ef25',
  'AGL-PLA-GPL-M02',
  'Extrusora M2',
  'Plásticos / Extrusión',
  384.00,
  0.00,
  'Sin detención',
  NULL,
  '48 turnos prod',
  48,
  0,
  0.00,
  2,
  16.00,
  'Planificada y validada',
  'Planilla Consolidada Producción (14–30 nov)',
  'media_1796063889438_f6a407f8.jpg',
  'Planificación Producción',
  'Planificación 14–30 nov: 384 h productivas programadas (48 turnos de 8 h). 2 cambios de molde identificados: 17/11 Mañana (8 h) y 25/11 Mañana (8 h). Excluido turno 20/11 NEW NEGRO por confirmar.'
),

-- M3 (Extrusora M3): 480 h, 60 turnos, 0 cambios de molde
(
  '2026-11-14',
  '2026-11-30',
  '14–30 nov',
  '4dd7f22f-0d8e-491d-bf96-1bcf86f8e749',
  'AGL-PLA-GPL-M03',
  'Extrusora M3',
  'Plásticos / Extrusión',
  480.00,
  0.00,
  'Sin detención',
  NULL,
  '60 turnos prod',
  60,
  0,
  0.00,
  0,
  0.00,
  'Planificada y validada',
  'Planilla Consolidada Producción (14–30 nov)',
  'media_1796063889438_f6a407f8.jpg',
  'Planificación Producción',
  'Planificación 14–30 nov: 480 h productivas programadas (60 turnos de 8 h). Operación continua.'
),

-- M4 (Extrusora M4): 168 h, 21 turnos, 0 cambios de molde
(
  '2026-11-14',
  '2026-11-30',
  '14–30 nov',
  '8584e91c-9d3b-4c04-8c1a-3c5f006ddd3f',
  'AGL-PLA-GPL-M04',
  'Extrusora M4',
  'Plásticos / Extrusión',
  168.00,
  0.00,
  'Sin detención',
  NULL,
  '21 turnos prod',
  21,
  0,
  0.00,
  0,
  0.00,
  'Planificada y validada',
  'Planilla Consolidada Producción (14–30 nov)',
  'media_1796063889438_f6a407f8.jpg',
  'Planificación Producción',
  'Planificación 14–30 nov: 168 h productivas programadas (21 turnos de 8 h).'
),

-- M5 (Extrusora M5): 520 h, 65 turnos, 0 cambios de molde
(
  '2026-11-14',
  '2026-11-30',
  '14–30 nov',
  '37599bdc-7394-45cb-9d5e-77b5d06745cc',
  'AGL-PLA-GPL-M05',
  'Extrusora M5',
  'Plásticos / Extrusión',
  520.00,
  0.00,
  'Sin detención',
  NULL,
  '65 turnos prod',
  65,
  0,
  0.00,
  0,
  0.00,
  'Planificada y validada',
  'Planilla Consolidada Producción (14–30 nov)',
  'media_1796063889438_f6a407f8.jpg',
  'Planificación Producción',
  'Planificación 14–30 nov: 520 h productivas programadas (65 turnos de 8 h). Operación reforzada.'
),

-- Sopladora 1 (S1): 280 h, 35 turnos, 0 cambios de molde
(
  '2026-11-14',
  '2026-11-30',
  '14–30 nov',
  'bf955bcc-e66d-4d32-bcbf-5f181afa4841',
  'AGL-SOP-S01',
  'S1',
  'Soplado',
  280.00,
  0.00,
  'Sin detención',
  NULL,
  '35 turnos prod',
  35,
  0,
  0.00,
  0,
  0.00,
  'Planificada y validada',
  'Planilla Consolidada Producción (14–30 nov)',
  'media_1796063889438_f6a407f8.jpg',
  'Planificación Producción',
  'Planificación 14–30 nov: 280 h productivas programadas (35 turnos de 8 h).'
),

-- Sopladora 2 (S2): 168 h, 21 turnos, 0 cambios de molde
(
  '2026-11-14',
  '2026-11-30',
  '14–30 nov',
  '2327f61c-e1d3-466d-967b-df3c67332edf',
  'AGL-SOP-S02',
  'S2',
  'Soplado',
  168.00,
  0.00,
  'Sin detención',
  NULL,
  '21 turnos prod',
  21,
  0,
  0.00,
  0,
  0.00,
  'Planificada y validada',
  'Planilla Consolidada Producción (14–30 nov)',
  'media_1796063889438_f6a407f8.jpg',
  'Planificación Producción',
  'Planificación 14–30 nov: 168 h productivas programadas (21 turnos de 8 h).'
),

-- Inyectora Borche (Inyectora BORCHE BS150-III): 296 h, 37 turnos, 0 cambios de molde
(
  '2026-11-14',
  '2026-11-30',
  '14–30 nov',
  'd5164976-93fa-4076-b887-9ddf38854b00',
  'AGL-PLA-GPL-INY-BOR',
  'Inyectora BORCHE BS150-III',
  'Plásticos / Inyección',
  296.00,
  0.00,
  'Sin detención',
  NULL,
  '37 turnos prod',
  37,
  0,
  0.00,
  0,
  0.00,
  'Planificada y validada',
  'Planilla Consolidada Producción (14–30 nov)',
  'media_1796063889438_f6a407f8.jpg',
  'Planificación Producción',
  'Planificación 14–30 nov: 296 h productivas programadas (37 turnos de 8 h).'
),

-- Inyectora 2 (Inyectora 2 de Tapas/Manillas): 296 h, 37 turnos, 0 cambios de molde
(
  '2026-11-14',
  '2026-11-30',
  '14–30 nov',
  'bec7a55c-bf6c-4060-82c4-a74d009ef4e7',
  'AGL-PLA-GPL-INY-02',
  'Inyectora 2 de Tapas/Manillas',
  'Plásticos / Inyección',
  296.00,
  0.00,
  'Sin detención',
  NULL,
  '37 turnos prod',
  37,
  0,
  0.00,
  0,
  0.00,
  'Planificada y validada',
  'Planilla Consolidada Producción (14–30 nov)',
  'media_1796063889438_f6a407f8.jpg',
  'Planificación Producción',
  'Planificación 14–30 nov: 296 h productivas programadas (37 turnos de 8 h).'
),

-- Inyectora Preformas 1 (Inyectora de preformas 1): 544 h, 68 turnos, 0 cambios de molde
(
  '2026-11-14',
  '2026-11-30',
  '14–30 nov',
  'b9a7accc-adf7-4203-84cf-c55e887bfab9',
  'AGL-PLA-GPL-INY-PREF',
  'Inyectora de preformas 1',
  'Plásticos / Inyección',
  544.00,
  0.00,
  'Sin detención',
  NULL,
  '68 turnos prod',
  68,
  0,
  0.00,
  0,
  0.00,
  'Planificada y validada',
  'Planilla Consolidada Producción (14–30 nov)',
  'media_1796063889438_f6a407f8.jpg',
  'Planificación Producción',
  'Planificación 14–30 nov: 544 h productivas programadas (68 turnos de 8 h).'
),

-- Inyectora Preformas 2 (Inyectora de preformas 2): 200 h, 25 turnos, 1 cambio de molde (8 h)
(
  '2026-11-14',
  '2026-11-30',
  '14–30 nov',
  '0335d2bf-5211-48b4-830f-20574c0cea2d',
  'AGL-PLA-GPL-INY-PREF-02',
  'Inyectora de preformas 2',
  'Plásticos / Inyección',
  200.00,
  0.00,
  'Sin detención',
  NULL,
  '25 turnos prod',
  25,
  0,
  0.00,
  1,
  8.00,
  'Planificada y validada',
  'Planilla Consolidada Producción (14–30 nov)',
  'media_1796063889438_f6a407f8.jpg',
  'Planificación Producción',
  'Planificación 14–30 nov: 200 h productivas programadas (25 turnos de 8 h). Cambio de molde: 23/11 Mañana (8 h).'
);

-- 4. Notificar a PostgREST para recargar el esquema
NOTIFY pgrst, 'reload schema';
