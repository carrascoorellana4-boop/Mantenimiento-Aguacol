-- ============================================================================
-- Migración 99: Incorporación de horas operacionales faltantes semana 12–18 dic 2026
--               Equipos completados desde planilla oficial (sin duplicar M1–M5,
--               Inyectora 2, Preforma 1 ni Preforma 2 que ya estaban cargadas):
--                 - Sopladora 1 (S1 — PET Auto 5LT): 6 turnos = 48,00 h
--                 - Sopladora 2 (S2 — PET Auto Botella): 12 turnos = 96,00 h
--                 - Inyectora BORCHE BS150-III: 21 turnos = 168,00 h
--               Total incorporado: +312,00 h -> Total 12–18 dic Plásticos: 1.352,00 h
-- ============================================================================

BEGIN;

WITH datos(fecha, equipo_id, codigo_equipo, nombre_equipo, area, horas_disponibles, turnos_produccion, obs) AS (
  VALUES
    -- Sopladora 1 (S1 — PET Auto 5LT): 1 turno mañana (8 h) Sáb 12 y Lun 14..Vie 18; Dom 13 = 0 h
    ('2026-12-12'::date, 'bf955bcc-e66d-4d32-bcbf-5f181afa4841'::uuid, 'AGL-SOP-S01', 'S1', 'Soplado',  8.00, 1, 'Planificación 12–18 dic 2026 (PET Auto 5LT): 1 turno productivo (8 h).'),
    ('2026-12-13'::date, 'bf955bcc-e66d-4d32-bcbf-5f181afa4841'::uuid, 'AGL-SOP-S01', 'S1', 'Soplado',  0.00, 0, 'Planificación 12–18 dic 2026 (PET Auto 5LT): Domingo sin programación (0 h).'),
    ('2026-12-14'::date, 'bf955bcc-e66d-4d32-bcbf-5f181afa4841'::uuid, 'AGL-SOP-S01', 'S1', 'Soplado',  8.00, 1, 'Planificación 12–18 dic 2026 (PET Auto 5LT): 1 turno productivo (8 h).'),
    ('2026-12-15'::date, 'bf955bcc-e66d-4d32-bcbf-5f181afa4841'::uuid, 'AGL-SOP-S01', 'S1', 'Soplado',  8.00, 1, 'Planificación 12–18 dic 2026 (PET Auto 5LT): 1 turno productivo (8 h).'),
    ('2026-12-16'::date, 'bf955bcc-e66d-4d32-bcbf-5f181afa4841'::uuid, 'AGL-SOP-S01', 'S1', 'Soplado',  8.00, 1, 'Planificación 12–18 dic 2026 (PET Auto 5LT): 1 turno productivo (8 h).'),
    ('2026-12-17'::date, 'bf955bcc-e66d-4d32-bcbf-5f181afa4841'::uuid, 'AGL-SOP-S01', 'S1', 'Soplado',  8.00, 1, 'Planificación 12–18 dic 2026 (PET Auto 5LT): 1 turno productivo (8 h).'),
    ('2026-12-18'::date, 'bf955bcc-e66d-4d32-bcbf-5f181afa4841'::uuid, 'AGL-SOP-S01', 'S1', 'Soplado',  8.00, 1, 'Planificación 12–18 dic 2026 (PET Auto 5LT): 1 turno productivo (8 h).'),

    -- Sopladora 2 (S2 — PET Auto Botella): 2 turnos (mañana y tarde = 16 h) Sáb 12 y Lun 14..Vie 18; Dom 13 = 0 h
    ('2026-12-12'::date, '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado', 16.00, 2, 'Planificación 12–18 dic 2026 (PET Auto Botella): 2 turnos productivos (16 h).'),
    ('2026-12-13'::date, '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado',  0.00, 0, 'Planificación 12–18 dic 2026 (PET Auto Botella): Domingo sin programación (0 h).'),
    ('2026-12-14'::date, '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado', 16.00, 2, 'Planificación 12–18 dic 2026 (PET Auto Botella): 2 turnos productivos (16 h).'),
    ('2026-12-15'::date, '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado', 16.00, 2, 'Planificación 12–18 dic 2026 (PET Auto Botella): 2 turnos productivos (16 h).'),
    ('2026-12-16'::date, '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado', 16.00, 2, 'Planificación 12–18 dic 2026 (PET Auto Botella): 2 turnos productivos (16 h).'),
    ('2026-12-17'::date, '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado', 16.00, 2, 'Planificación 12–18 dic 2026 (PET Auto Botella): 2 turnos productivos (16 h).'),
    ('2026-12-18'::date, '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado', 16.00, 2, 'Planificación 12–18 dic 2026 (PET Auto Botella): 2 turnos productivos (16 h).'),

    -- Inyectora BORCHE BS150-III: 3 turnos diarios (24 h) Sáb 12..Vie 18 = 168 h
    ('2026-12-12'::date, 'd5164976-93fa-4076-b887-9ddf38854b00'::uuid, 'AGL-PLA-GPL-INY-BOR', 'Inyectora BORCHE BS150-III', 'Plásticos / Inyección', 24.00, 3, 'Planificación 12–18 dic 2026 (Iny Borche — Manilla Azul): 3 turnos productivos (24 h).'),
    ('2026-12-13'::date, 'd5164976-93fa-4076-b887-9ddf38854b00'::uuid, 'AGL-PLA-GPL-INY-BOR', 'Inyectora BORCHE BS150-III', 'Plásticos / Inyección', 24.00, 3, 'Planificación 12–18 dic 2026 (Iny Borche — Manilla Azul): 3 turnos productivos (24 h).'),
    ('2026-12-14'::date, 'd5164976-93fa-4076-b887-9ddf38854b00'::uuid, 'AGL-PLA-GPL-INY-BOR', 'Inyectora BORCHE BS150-III', 'Plásticos / Inyección', 24.00, 3, 'Planificación 12–18 dic 2026 (Iny Borche — Manilla Azul): 3 turnos productivos (24 h).'),
    ('2026-12-15'::date, 'd5164976-93fa-4076-b887-9ddf38854b00'::uuid, 'AGL-PLA-GPL-INY-BOR', 'Inyectora BORCHE BS150-III', 'Plásticos / Inyección', 24.00, 3, 'Planificación 12–18 dic 2026 (Iny Borche — Manilla Azul): 3 turnos productivos (24 h).'),
    ('2026-12-16'::date, 'd5164976-93fa-4076-b887-9ddf38854b00'::uuid, 'AGL-PLA-GPL-INY-BOR', 'Inyectora BORCHE BS150-III', 'Plásticos / Inyección', 24.00, 3, 'Planificación 12–18 dic 2026 (Iny Borche — Manilla Azul): 3 turnos productivos (24 h).'),
    ('2026-12-17'::date, 'd5164976-93fa-4076-b887-9ddf38854b00'::uuid, 'AGL-PLA-GPL-INY-BOR', 'Inyectora BORCHE BS150-III', 'Plásticos / Inyección', 24.00, 3, 'Planificación 12–18 dic 2026 (Iny Borche — Manilla Azul): 3 turnos productivos (24 h).'),
    ('2026-12-18'::date, 'd5164976-93fa-4076-b887-9ddf38854b00'::uuid, 'AGL-PLA-GPL-INY-BOR', 'Inyectora BORCHE BS150-III', 'Plásticos / Inyección', 24.00, 3, 'Planificación 12–18 dic 2026 (Iny Borche — Manilla Azul): 3 turnos productivos (24 h).')
)
INSERT INTO public.registro_disponibilidad (
  fecha,
  equipo_id,
  codigo_equipo,
  nombre_equipo,
  area,
  horas_disponibles,
  horas_mantencion,
  horas_efectivas_mantenimiento,
  tipo_detencion,
  turno,
  periodo,
  fecha_fin,
  turnos_produccion,
  turnos_mantencion,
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
  d.equipo_id,
  d.codigo_equipo,
  d.nombre_equipo,
  d.area,
  d.horas_disponibles,
  0.00,
  0.00,
  'Sin detención',
  d.turnos_produccion::text || CASE WHEN d.turnos_produccion = 1 THEN ' turno prod' ELSE ' turnos prod' END,
  '12–18 dic',
  '2026-12-18'::date,
  d.turnos_produccion,
  0,
  0,
  0.00,
  'Planificada y validada',
  'Planilla Producción S1/S2/Borche (12–18 dic 2026)',
  'media_1797899259441_408b9d65.jpg',
  'Planificación Producción',
  d.obs
FROM datos d
WHERE NOT EXISTS (
  SELECT 1
  FROM public.registro_disponibilidad rd
  WHERE rd.equipo_id = d.equipo_id
    AND rd.fecha = d.fecha
    AND rd.origen_importacion = 'Planilla Producción S1/S2/Borche (12–18 dic 2026)'
);

COMMIT;

NOTIFY pgrst, 'reload schema';
