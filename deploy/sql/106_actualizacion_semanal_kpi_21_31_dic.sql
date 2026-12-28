-- ============================================================================
-- Migración 106: Actualización semanal de Indicadores KPI — Diciembre 2026
--   1. Horas programadas de producción (26 al 31 dic 2026), separadas por
--      período/semana (26–27 dic fin de semana y 28–31 dic lunes a jueves):
--        - Incluye las 132 h extras (33 h c/u en M1, M4, M5 y Preformas 2)
--          DENTRO del bloque 26–27 dic (sin duplicar).
--        - Descuenta 1 h de superposición del domingo 22:00–23:00 en 28–31 dic
--          para M1, M5 y Preformas 2 (95 h / 95 h / 87 h).
--        - M4: solo se confirman definitivamente las 33 h extras del 26–27 dic;
--          las 111 h adicionales (16 h fin de semana + 95 h lun–jue) quedan
--          registradas como PENDIENTES DE VALIDACIÓN (horas_disponibles = 0)
--          por posible error en fechas de encabezado.
--   2. Detenciones de mantenimiento (21 al 27 dic 2026):
--        - 33 eventos individuales = 3.062 min (51,0333 h exactas):
--          Extrusión 1.619 min (18), Soplado 634 min (6), Inyección 809 min (9).
--        - Minutos como unidad base; horas_mantencion = ROUND(min/60, 2) y
--          horas_efectivas_mantenimiento = ROUND(min/60, 4).
--        - Tester M4-M5 (48 min) en activo compartido AGL-PLA-GPL-EXT-M45-TST,
--          sin imputar simultáneamente a M4 ni M5.
--        - Inyectora por identificar (45 min) con equipo_id = NULL y código
--          lógico AGL-PLA-GPL-INY-PEND (sin crear equipos en el maestro).
--        - Tiempos marcados como preliminares para revisión/corrección posterior
--          (539 min reanudaciones, 219 min habilitaciones, 2.304 min estimaciones).
--   3. Cambios de molde (5 registros separados de fallas correctivas):
--        - 22/12 S2, 26/12 M2, 27/12 S2: ejecutados (duración pendiente = 0 h).
--        - 29/12 Preformas 2, 31/12 M2: programados futuros (cambios_molde = 0,
--          no registrados como ejecutados ni con duración inventada).
--
-- Idempotente: puede ejecutarse nuevamente sin duplicar registros.
-- No altera estructura de tablas, equipos, OTs ni bitácora histórica.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. HORAS PROGRAMADAS — FIN DE SEMANA 26–27 DIC 2026 (276 h conf. + 16 h M4 pend.)
-- ============================================================================
WITH prog_fds(equipo_id, codigo_equipo, nombre_equipo, area, horas_disp, turnos_prod, cobertura, motivo, obs) AS (
  VALUES
    ('f3391b9c-1b29-4dab-9038-03feb1f0e258'::uuid, 'AGL-PLA-GPL-M01', 'Extrusora M1', 'Plásticos / Extrusión',
      49.00, 6.00, 'Planificada y validada', NULL,
      'Fin de semana 26–27 dic 2026: 49 h totales (incluye 33 h extras: Sáb 14–22 8h, Sáb/Dom 22–06 8h, Dom 06–14 8h, Dom 14–23 9h). No duplicar turnos extras.'),
    ('0a48f66e-fcec-446d-a10e-0293df79ef25'::uuid, 'AGL-PLA-GPL-M02', 'Extrusora M2', 'Plásticos / Extrusión',
      8.00, 1.00, 'Planificada y validada', NULL,
      'Fin de semana 26–27 dic 2026: 8 h programadas (1 turno).'),
    ('4dd7f22f-0d8e-491d-bf96-1bcf86f8e749'::uuid, 'AGL-PLA-GPL-M03', 'Extrusora M3', 'Plásticos / Extrusión',
      16.00, 2.00, 'Planificada y validada', NULL,
      'Fin de semana 26–27 dic 2026: 16 h programadas (2 turnos).'),
    -- M4: 33 h extras confirmadas
    ('8584e91c-9d3b-4c04-8c1a-3c5f006ddd3f'::uuid, 'AGL-PLA-GPL-M04', 'Extrusora M4', 'Plásticos / Extrusión',
      33.00, 4.00, 'Planificada y validada', 'Turnos extras confirmados M4 (33 h)',
      'Fin de semana 26–27 dic 2026: 33 h extras confirmadas (Sáb 14–22 8h, Sáb/Dom 22–06 8h, Dom 06–14 8h, Dom 14–23 9h). Las 16 h adicionales del fin de semana quedan pendientes de validación.'),
    -- M4: 16 h adicionales pendientes de validación (no sumadas en horas_disponibles)
    ('8584e91c-9d3b-4c04-8c1a-3c5f006ddd3f'::uuid, 'AGL-PLA-GPL-M04', 'Extrusora M4', 'Plásticos / Extrusión',
      0.00, 0.00, 'Pendiente de validación', 'M4: 16 h fin de semana pendientes de validación (posible error encabezado)',
      'Programación M4 26–27 dic contiene posible error en fechas de encabezado. Las 16 h adicionales a las 33 h extras NO se suman definitivamente hasta validación.'),
    ('37599bdc-7394-45cb-9d5e-77b5d06745cc'::uuid, 'AGL-PLA-GPL-M05', 'Extrusora M5', 'Plásticos / Extrusión',
      49.00, 6.00, 'Planificada y validada', NULL,
      'Fin de semana 26–27 dic 2026: 49 h totales (incluye 33 h extras: Sáb 14–22 8h, Sáb/Dom 22–06 8h, Dom 06–14 8h, Dom 14–23 9h). No duplicar turnos extras.'),
    ('bf955bcc-e66d-4d32-bcbf-5f181afa4841'::uuid, 'AGL-SOP-S01', 'S1', 'Soplado',
      8.00, 1.00, 'Planificada y validada', NULL,
      'Fin de semana 26–27 dic 2026: 8 h programadas (1 turno).'),
    ('2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado',
      16.00, 2.00, 'Planificada y validada', NULL,
      'Fin de semana 26–27 dic 2026: 16 h programadas (2 turnos).'),
    ('d5164976-93fa-4076-b887-9ddf38854b00'::uuid, 'AGL-PLA-GPL-INY-BOR', 'Inyectora BORCHE BS150-III', 'Plásticos / Inyección',
      16.00, 2.00, 'Planificada y validada', NULL,
      'Fin de semana 26–27 dic 2026: 16 h programadas (2 turnos).'),
    ('bec7a55c-bf6c-4060-82c4-a74d009ef4e7'::uuid, 'AGL-PLA-GPL-INY-02', 'Inyectora 2 de Tapas/Manillas', 'Plásticos / Inyección',
      16.00, 2.00, 'Planificada y validada', NULL,
      'Fin de semana 26–27 dic 2026: 16 h programadas (2 turnos).'),
    ('b9a7accc-adf7-4203-84cf-c55e887bfab9'::uuid, 'AGL-PLA-GPL-INY-PREF', 'Inyectora de preformas 1', 'Plásticos / Inyección',
      16.00, 2.00, 'Planificada y validada', NULL,
      'Fin de semana 26–27 dic 2026: 16 h programadas (2 turnos).'),
    ('0335d2bf-5211-48b4-830f-20574c0cea2d'::uuid, 'AGL-PLA-GPL-INY-PREF-02', 'Inyectora de preformas 2', 'Plásticos / Inyección',
      49.00, 6.00, 'Planificada y validada', NULL,
      'Fin de semana 26–27 dic 2026: 49 h totales (incluye 33 h extras: Sáb 14–22 8h, Sáb/Dom 22–06 8h, Dom 06–14 8h, Dom 14–23 9h). No duplicar turnos extras.')
)
INSERT INTO public.registro_disponibilidad (
  fecha, fecha_fin, periodo, equipo_id, codigo_equipo, nombre_equipo, area,
  horas_disponibles, horas_mantencion, horas_efectivas_mantenimiento,
  turnos_produccion, turnos_mantencion, cambios_molde, horas_cambio_molde,
  tipo_detencion, motivo, turno, cobertura, origen_importacion, registrado_por, observaciones
)
SELECT
  '2026-12-26'::date, '2026-12-27'::date, '26–27 dic',
  p.equipo_id, p.codigo_equipo, p.nombre_equipo, p.area,
  p.horas_disp, 0.00, 0.00,
  p.turnos_prod, 0, 0, 0.00,
  'Sin detención', p.motivo,
  CASE WHEN p.horas_disp = 0 THEN 'Pendiente validación' ELSE 'Fin de semana (' || REPLACE(p.horas_disp::text, '.00', '') || ' h)' END,
  p.cobertura,
  'Planificación Oficial Producción (26–31 dic 2026)',
  'Planificación Producción',
  p.obs
FROM prog_fds p
WHERE NOT EXISTS (
  SELECT 1 FROM public.registro_disponibilidad rd
  WHERE rd.codigo_equipo = p.codigo_equipo
    AND rd.fecha = '2026-12-26'::date
    AND rd.periodo = '26–27 dic'
    AND rd.cobertura = p.cobertura
    AND rd.origen_importacion = 'Planificación Oficial Producción (26–31 dic 2026)'
);

-- ============================================================================
-- 2. HORAS PROGRAMADAS — LUNES A JUEVES 28–31 DIC 2026 (837 h conf. + 95 h M4 pend.)
-- ============================================================================
WITH prog_lj(equipo_id, codigo_equipo, nombre_equipo, area, horas_disp, turnos_prod, cobertura, motivo, obs) AS (
  VALUES
    ('f3391b9c-1b29-4dab-9038-03feb1f0e258'::uuid, 'AGL-PLA-GPL-M01', 'Extrusora M1', 'Plásticos / Extrusión',
      95.00, 11.88, 'Planificada y validada', NULL,
      'Lunes 28 a jueves 31 dic 2026: 95 h netas (descuenta 1 h de superposición del domingo 27 entre 22:00 y 23:00 con el turno noche siguiente). Total 26–31 dic = 144 h.'),
    ('0a48f66e-fcec-446d-a10e-0293df79ef25'::uuid, 'AGL-PLA-GPL-M02', 'Extrusora M2', 'Plásticos / Extrusión',
      80.00, 10.00, 'Planificada y validada', NULL,
      'Lunes 28 a jueves 31 dic 2026: 80 h programadas (10 turnos). Total 26–31 dic = 88 h.'),
    ('4dd7f22f-0d8e-491d-bf96-1bcf86f8e749'::uuid, 'AGL-PLA-GPL-M03', 'Extrusora M3', 'Plásticos / Extrusión',
      96.00, 12.00, 'Planificada y validada', NULL,
      'Lunes 28 a jueves 31 dic 2026: 96 h programadas (12 turnos). Total 26–31 dic = 112 h.'),
    -- M4: 95 h pendientes de validación (no sumadas en horas_disponibles)
    ('8584e91c-9d3b-4c04-8c1a-3c5f006ddd3f'::uuid, 'AGL-PLA-GPL-M04', 'Extrusora M4', 'Plásticos / Extrusión',
      0.00, 0.00, 'Pendiente de validación', 'M4: 95 h lun–jue pendientes de validación (posible error encabezado)',
      'Programación M4 28–31 dic contiene posible error en fechas de encabezado. Las 95 h (que junto a 16 h fin de semana suman las 111 h adicionales a las 33 h extras) NO se registran definitivamente hasta validación.'),
    ('37599bdc-7394-45cb-9d5e-77b5d06745cc'::uuid, 'AGL-PLA-GPL-M05', 'Extrusora M5', 'Plásticos / Extrusión',
      95.00, 11.88, 'Planificada y validada', NULL,
      'Lunes 28 a jueves 31 dic 2026: 95 h netas (descuenta 1 h de superposición del domingo 27 entre 22:00 y 23:00 con el turno noche siguiente). Total 26–31 dic = 144 h.'),
    ('bf955bcc-e66d-4d32-bcbf-5f181afa4841'::uuid, 'AGL-SOP-S01', 'S1', 'Soplado',
      32.00, 4.00, 'Planificada y validada', NULL,
      'Lunes 28 a jueves 31 dic 2026: 32 h programadas (4 turnos). Total 26–31 dic = 40 h.'),
    ('2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado',
      64.00, 8.00, 'Planificada y validada', NULL,
      'Lunes 28 a jueves 31 dic 2026: 64 h programadas (8 turnos). Total 26–31 dic = 80 h.'),
    ('d5164976-93fa-4076-b887-9ddf38854b00'::uuid, 'AGL-PLA-GPL-INY-BOR', 'Inyectora BORCHE BS150-III', 'Plásticos / Inyección',
      96.00, 12.00, 'Planificada y validada', NULL,
      'Lunes 28 a jueves 31 dic 2026: 96 h programadas (12 turnos). Total 26–31 dic = 112 h.'),
    ('bec7a55c-bf6c-4060-82c4-a74d009ef4e7'::uuid, 'AGL-PLA-GPL-INY-02', 'Inyectora 2 de Tapas/Manillas', 'Plásticos / Inyección',
      96.00, 12.00, 'Planificada y validada', NULL,
      'Lunes 28 a jueves 31 dic 2026: 96 h programadas (12 turnos). Total 26–31 dic = 112 h.'),
    ('b9a7accc-adf7-4203-84cf-c55e887bfab9'::uuid, 'AGL-PLA-GPL-INY-PREF', 'Inyectora de preformas 1', 'Plásticos / Inyección',
      96.00, 12.00, 'Planificada y validada', NULL,
      'Lunes 28 a jueves 31 dic 2026: 96 h programadas (12 turnos). Total 26–31 dic = 112 h.'),
    ('0335d2bf-5211-48b4-830f-20574c0cea2d'::uuid, 'AGL-PLA-GPL-INY-PREF-02', 'Inyectora de preformas 2', 'Plásticos / Inyección',
      87.00, 10.88, 'Planificada y validada', NULL,
      'Lunes 28 a jueves 31 dic 2026: 87 h netas (descuenta 1 h de superposición del domingo 27 entre 22:00 y 23:00 con el turno noche siguiente). Total 26–31 dic = 136 h.')
)
INSERT INTO public.registro_disponibilidad (
  fecha, fecha_fin, periodo, equipo_id, codigo_equipo, nombre_equipo, area,
  horas_disponibles, horas_mantencion, horas_efectivas_mantenimiento,
  turnos_produccion, turnos_mantencion, cambios_molde, horas_cambio_molde,
  tipo_detencion, motivo, turno, cobertura, origen_importacion, registrado_por, observaciones
)
SELECT
  '2026-12-28'::date, '2026-12-31'::date, '28–31 dic',
  p.equipo_id, p.codigo_equipo, p.nombre_equipo, p.area,
  p.horas_disp, 0.00, 0.00,
  p.turnos_prod, 0, 0, 0.00,
  'Sin detención', p.motivo,
  CASE WHEN p.horas_disp = 0 THEN 'Pendiente validación' ELSE 'Lunes a jueves (' || REPLACE(p.horas_disp::text, '.00', '') || ' h)' END,
  p.cobertura,
  'Planificación Oficial Producción (26–31 dic 2026)',
  'Planificación Producción',
  p.obs
FROM prog_lj p
WHERE NOT EXISTS (
  SELECT 1 FROM public.registro_disponibilidad rd
  WHERE rd.codigo_equipo = p.codigo_equipo
    AND rd.fecha = '2026-12-28'::date
    AND rd.periodo = '28–31 dic'
    AND rd.cobertura = p.cobertura
    AND rd.origen_importacion = 'Planificación Oficial Producción (26–31 dic 2026)'
);

-- ============================================================================
-- 3. DETENCIONES DE MANTENIMIENTO — 21 AL 27 DIC 2026 (33 eventos = 3.062 min)
-- ============================================================================
WITH dets(fecha, equipo_id, codigo_equipo, nombre_equipo, area, falla, minutos, cobertura, nota_extra) AS (
  VALUES
    -- EXTRUSIÓN (18 eventos = 1.619 min)
    ('2026-12-21'::date, 'f3391b9c-1b29-4dab-9038-03feb1f0e258'::uuid, 'AGL-PLA-GPL-M01', 'Extrusora M1', 'Plásticos / Extrusión', 'Regulación de robot', 40, 'Preliminar (verificar fuente)', ''),
    ('2026-12-21'::date, '0a48f66e-fcec-446d-a10e-0293df79ef25'::uuid, 'AGL-PLA-GPL-M02', 'Extrusora M2', 'Plásticos / Extrusión', 'Cambio de bomba fisurada', 182, 'Preliminar (verificar fuente)', ''),
    ('2026-12-21'::date, 'f3391b9c-1b29-4dab-9038-03feb1f0e258'::uuid, 'AGL-PLA-GPL-M01', 'Extrusora M1', 'Plásticos / Extrusión', 'Reapriete de brazos del robot', 26, 'Preliminar (verificar fuente)', ''),
    ('2026-12-21'::date, '37599bdc-7394-45cb-9d5e-77b5d06745cc'::uuid, 'AGL-PLA-GPL-M05', 'Extrusora M5', 'Plásticos / Extrusión', 'Material obstruyendo carro izquierdo', 10, 'Preliminar (verificar fuente)', ''),
    ('2026-12-21'::date, '37599bdc-7394-45cb-9d5e-77b5d06745cc'::uuid, 'AGL-PLA-GPL-M05', 'Extrusora M5', 'Plásticos / Extrusión', 'Instalación de latas receptoras', 31, 'Preliminar (verificar fuente)', ''),
    ('2026-12-21'::date, '0a48f66e-fcec-446d-a10e-0293df79ef25'::uuid, 'AGL-PLA-GPL-M02', 'Extrusora M2', 'Plásticos / Extrusión', 'Obstrucción de aspiradora', 10, 'Preliminar (verificar fuente)', ''),
    ('2026-12-22'::date, '0a48f66e-fcec-446d-a10e-0293df79ef25'::uuid, 'AGL-PLA-GPL-M02', 'Extrusora M2', 'Plásticos / Extrusión', 'Falla eléctrica de cintas', 119, 'Preliminar (verificar fuente)', ''),
    ('2026-12-22'::date, 'f3391b9c-1b29-4dab-9038-03feb1f0e258'::uuid, 'AGL-PLA-GPL-M01', 'Extrusora M1', 'Plásticos / Extrusión', 'Falla de moledora', 104, 'Preliminar (verificar fuente)', ''),
    ('2026-12-22'::date, 'f3391b9c-1b29-4dab-9038-03feb1f0e258'::uuid, 'AGL-PLA-GPL-M01', 'Extrusora M1', 'Plásticos / Extrusión', 'Espárrago de robot', 81, 'Preliminar (verificar fuente)', ''),
    ('2026-12-23'::date, 'f3391b9c-1b29-4dab-9038-03feb1f0e258'::uuid, 'AGL-PLA-GPL-M01', 'Extrusora M1', 'Plásticos / Extrusión', 'Cambio de motor blower', 195, 'Preliminar (verificar fuente)', ''),
    ('2026-12-23'::date, '8584e91c-9d3b-4c04-8c1a-3c5f006ddd3f'::uuid, 'AGL-PLA-GPL-M04', 'Extrusora M4', 'Plásticos / Extrusión', 'Reparación bomba refrigeración', 105, 'Preliminar (verificar fuente)', ''),
    ('2026-12-23'::date, 'f3391b9c-1b29-4dab-9038-03feb1f0e258'::uuid, 'AGL-PLA-GPL-M01', 'Extrusora M1', 'Plásticos / Extrusión', 'Reparación eléctrica de moledora', 95, 'Preliminar (verificar fuente)', ''),
    ('2026-12-23'::date, '37599bdc-7394-45cb-9d5e-77b5d06745cc'::uuid, 'AGL-PLA-GPL-M05', 'Extrusora M5', 'Plásticos / Extrusión', 'Cantos y chapa cavidad 3', 145, 'Preliminar (verificar fuente)', ''),
    ('2026-12-23'::date, 'f3391b9c-1b29-4dab-9038-03feb1f0e258'::uuid, 'AGL-PLA-GPL-M01', 'Extrusora M1', 'Plásticos / Extrusión', 'Cambio definitivo espárrago robot', 396, 'Preliminar (verificar fuente)', ''),
    ('2026-12-23'::date, '37599bdc-7394-45cb-9d5e-77b5d06745cc'::uuid, 'AGL-PLA-GPL-M05', 'Extrusora M5', 'Plásticos / Extrusión', 'Retiro de manillas de válvulas', 17, 'Preliminar (verificar fuente)', ''),
    ('2026-12-24'::date, '7d2ee906-0391-4711-9384-0ca7823e53be'::uuid, 'AGL-PLA-GPL-EXT-M45-TST', 'Tester M4-M5', 'Plásticos / Extrusión', 'Reparación de cabezal', 48, 'Pendiente de atribución (M4/M5)', 'Equipo compartido M4-M5: pendiente atribuir a la máquina afectada; NO imputar simultáneamente a M4 y M5. '),
    ('2026-12-24'::date, '4dd7f22f-0d8e-491d-bf96-1bcf86f8e749'::uuid, 'AGL-PLA-GPL-M03', 'Extrusora M3', 'Plásticos / Extrusión', 'Tensado de cinta transportadora', 8, 'Preliminar (verificar fuente)', ''),
    ('2026-12-25'::date, '8584e91c-9d3b-4c04-8c1a-3c5f006ddd3f'::uuid, 'AGL-PLA-GPL-M04', 'Extrusora M4', 'Plásticos / Extrusión', 'Alarma temperatura zona 6', 7, 'Preliminar (verificar fuente)', ''),

    -- SOPLADO (6 eventos = 634 min)
    ('2026-12-21'::date, '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado', 'Stretch desnivelados', 151, 'Preliminar (verificar fuente)', ''),
    ('2026-12-23'::date, '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado', 'Pinza de ingreso y stretch', 60, 'Preliminar (verificar fuente)', ''),
    ('2026-12-23'::date, '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado', 'Piñón suelto', 27, 'Preliminar (verificar fuente)', ''),
    ('2026-12-23'::date, '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado', 'Alimentación de preformas', 99, 'Preliminar (verificar fuente)', ''),
    ('2026-12-24'::date, '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado', 'Stretch 3 descentrado', 174, 'Preliminar (verificar fuente)', ''),
    ('2026-12-26'::date, '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado', 'Alineación de pinzas', 123, 'Preliminar (verificar fuente)', ''),

    -- INYECCIÓN (9 eventos = 809 min)
    ('2026-12-21'::date, 'b9a7accc-adf7-4203-84cf-c55e887bfab9'::uuid, 'AGL-PLA-GPL-INY-PREF', 'Inyectora de preformas 1', 'Plásticos / Inyección', 'Mangueras de refrigeración mal conectadas', 93, 'Preliminar (verificar fuente)', ''),
    ('2026-12-22'::date, NULL::uuid, 'AGL-PLA-GPL-INY-PEND', 'Inyectora por identificar', 'Plásticos / Inyección', 'Falla eléctrica de cinta', 45, 'Pendiente de asignación', 'Equipo aún sin identificar (no se crea activo nuevo en el maestro); pendiente de asignación. '),
    ('2026-12-22'::date, 'b9a7accc-adf7-4203-84cf-c55e887bfab9'::uuid, 'AGL-PLA-GPL-INY-PREF', 'Inyectora de preformas 1', 'Plásticos / Inyección', 'Rotura de manguera de chiller', 98, 'Preliminar (verificar fuente)', ''),
    ('2026-12-23'::date, 'bec7a55c-bf6c-4060-82c4-a74d009ef4e7'::uuid, 'AGL-PLA-GPL-INY-02', 'Inyectora 2 de Tapas/Manillas', 'Plásticos / Inyección', 'Cavidades obstruidas', 109, 'Preliminar (verificar fuente)', ''),
    ('2026-12-24'::date, 'bec7a55c-bf6c-4060-82c4-a74d009ef4e7'::uuid, 'AGL-PLA-GPL-INY-02', 'Inyectora 2 de Tapas/Manillas', 'Plásticos / Inyección', 'Cavidades obstruidas', 46, 'Preliminar (verificar fuente)', ''),
    ('2026-12-26'::date, 'bec7a55c-bf6c-4060-82c4-a74d009ef4e7'::uuid, 'AGL-PLA-GPL-INY-02', 'Inyectora 2 de Tapas/Manillas', 'Plásticos / Inyección', 'Limpieza cavidad 4', 84, 'Preliminar (verificar fuente)', ''),
    ('2026-12-26'::date, 'b9a7accc-adf7-4203-84cf-c55e887bfab9'::uuid, 'AGL-PLA-GPL-INY-PREF', 'Inyectora de preformas 1', 'Plásticos / Inyección', 'Cambio manguera de material', 62, 'Preliminar (verificar fuente)', ''),
    ('2026-12-26'::date, 'bec7a55c-bf6c-4060-82c4-a74d009ef4e7'::uuid, 'AGL-PLA-GPL-INY-02', 'Inyectora 2 de Tapas/Manillas', 'Plásticos / Inyección', 'Destape de tres cavidades', 34, 'Preliminar (verificar fuente)', ''),
    ('2026-12-26'::date, 'bec7a55c-bf6c-4060-82c4-a74d009ef4e7'::uuid, 'AGL-PLA-GPL-INY-02', 'Inyectora 2 de Tapas/Manillas', 'Plásticos / Inyección', 'Reincidencia cavidades obstruidas', 238, 'Preliminar (verificar fuente)', '')
)
INSERT INTO public.registro_disponibilidad (
  fecha, fecha_fin, periodo, equipo_id, codigo_equipo, nombre_equipo, area,
  horas_disponibles, horas_mantencion, horas_efectivas_mantenimiento,
  turnos_produccion, turnos_mantencion, cambios_molde, horas_cambio_molde,
  tipo_detencion, motivo, turno, cobertura, origen_importacion, registrado_por, observaciones
)
SELECT
  d.fecha, d.fecha, '21–27 dic',
  d.equipo_id, d.codigo_equipo, d.nombre_equipo, d.area,
  0.00,
  ROUND(d.minutos / 60.0, 2),
  ROUND(d.minutos / 60.0, 4),
  0,
  ROUND(d.minutos / 480.0, 4),
  0, 0.00,
  'Falla / Mantenimiento Correctivo',
  d.falla,
  d.minutos::text || ' min (' || REPLACE(ROUND(d.minutos / 60.0, 2)::text, '.', ',') || ' h)',
  d.cobertura,
  'Registro Detenciones Mantenimiento (21–27 dic 2026)',
  'Álvaro Carrasco',
  d.nota_extra || 'Minutos base: ' || d.minutos::text || ' min (' || REPLACE(ROUND(d.minutos / 60.0, 4)::text, '.', ',') || ' h exactas). ' ||
  'Consolidado preliminar 21–27 dic (33 eventos, 3.062 min): 539 min reanudaciones informadas, 219 min habilitaciones técnicas, 2.304 min estimaciones/intervalos entre avisos. Editable para corrección posterior.'
FROM dets d
WHERE NOT EXISTS (
  SELECT 1 FROM public.registro_disponibilidad rd
  WHERE rd.codigo_equipo = d.codigo_equipo
    AND rd.fecha = d.fecha
    AND rd.motivo = d.falla
    AND rd.origen_importacion = 'Registro Detenciones Mantenimiento (21–27 dic 2026)'
);

-- ============================================================================
-- 4. CAMBIOS DE MOLDE (separados de fallas correctivas; sin inventar duración)
--    - 22/12, 26/12, 27/12: ejecutados (cambios_molde = 1, horas = 0)
--    - 29/12, 31/12: programados futuros (cambios_molde = 0, no ejecutados)
-- ============================================================================
WITH moldes(fecha, periodo, equipo_id, codigo_equipo, nombre_equipo, area, cambios_molde, tipo_det, motivo, cobertura, obs) AS (
  VALUES
    ('2026-12-22'::date, '21–27 dic', '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado',
      1, 'Cambio de molde', 'Cambio de molde 750 cc a 1 litro cilíndrico', 'Ejecutado (duración pendiente)',
      'Cambio de molde registrado separadamente de fallas correctivas. Duración real no informada (no se inventan horas).'),
    ('2026-12-26'::date, '26–27 dic', '0a48f66e-fcec-446d-a10e-0293df79ef25'::uuid, 'AGL-PLA-GPL-M02', 'Extrusora M2', 'Plásticos / Extrusión',
      1, 'Cambio de molde', 'Cambio de molde de Galón a New', 'Ejecutado (duración pendiente)',
      'Cambio de molde registrado separadamente de fallas correctivas. Duración real no informada (no se inventan horas).'),
    ('2026-12-27'::date, '26–27 dic', '2327f61c-e1d3-466d-967b-df3c67332edf'::uuid, 'AGL-SOP-S02', 'S2', 'Soplado',
      1, 'Cambio de molde', 'Cambio de molde de 1 litro a 2 litros', 'Ejecutado (duración pendiente)',
      'Cambio de molde registrado separadamente de fallas correctivas. Duración real no informada (no se inventan horas).'),
    ('2026-12-29'::date, '28–31 dic', '0335d2bf-5211-48b4-830f-20574c0cea2d'::uuid, 'AGL-PLA-GPL-INY-PREF-02', 'Inyectora de preformas 2', 'Plásticos / Inyección',
      0, 'Cambio de molde programado', 'Cambio programado de 47 g a 25 g (no ejecutado aún)', 'Programado (no ejecutado)',
      'Cambio de molde futuro programado. NO contabilizado como ejecutado ni con duración inventada.'),
    ('2026-12-31'::date, '28–31 dic', '0a48f66e-fcec-446d-a10e-0293df79ef25'::uuid, 'AGL-PLA-GPL-M02', 'Extrusora M2', 'Plásticos / Extrusión',
      0, 'Cambio de molde programado', 'Cambio de molde programado, formato pendiente de confirmar (no ejecutado aún)', 'Programado (formato pendiente)',
      'Cambio de molde futuro programado. Formato pendiente de confirmar. NO contabilizado como ejecutado ni con duración inventada.')
)
INSERT INTO public.registro_disponibilidad (
  fecha, fecha_fin, periodo, equipo_id, codigo_equipo, nombre_equipo, area,
  horas_disponibles, horas_mantencion, horas_efectivas_mantenimiento,
  turnos_produccion, turnos_mantencion, cambios_molde, horas_cambio_molde,
  tipo_detencion, motivo, turno, cobertura, origen_importacion, registrado_por, observaciones
)
SELECT
  m.fecha, m.fecha, m.periodo,
  m.equipo_id, m.codigo_equipo, m.nombre_equipo, m.area,
  0.00, 0.00, 0.00,
  0, 0, m.cambios_molde, 0.00,
  m.tipo_det, m.motivo,
  CASE WHEN m.cambios_molde = 1 THEN 'Cambio de molde (s/dur.)' ELSE 'Programado' END,
  m.cobertura,
  'Registro Cambios de Molde (22–31 dic 2026)',
  'Álvaro Carrasco',
  m.obs
FROM moldes m
WHERE NOT EXISTS (
  SELECT 1 FROM public.registro_disponibilidad rd
  WHERE rd.codigo_equipo = m.codigo_equipo
    AND rd.fecha = m.fecha
    AND rd.motivo = m.motivo
    AND rd.origen_importacion = 'Registro Cambios de Molde (22–31 dic 2026)'
);

COMMIT;

NOTIFY pgrst, 'reload schema';
