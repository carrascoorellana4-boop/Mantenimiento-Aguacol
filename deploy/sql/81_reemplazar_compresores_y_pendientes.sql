-- ============================================================================
-- Migración 81:
-- 1) Pasar TODAS las tareas de compresores a bitacora_importacion_pendiente (Pendiente)
-- 2) Eliminar los 7 activos antiguos de compresores en public.equipo
-- 3) Crear los 7 nuevos activos oficiales de compresores según planilla maestra
-- ============================================================================

BEGIN;

-- Lista temporal de los 7 activos antiguos de compresores a reemplazar
CREATE TEMP TABLE _old_compresores (id uuid PRIMARY KEY) ON COMMIT DROP;
INSERT INTO _old_compresores (id) VALUES
  ('60f35e76-dec4-4ba0-814b-9fe22485c586'), -- AGL-PLA-GPL-INY-PREF-COMP-01 (Compresor Inyectora de Preformas)
  ('1ccca6a4-67ca-4e9e-8046-8f5f6dd91727'), -- AGL-JJV-CLORO-COMP-01 (Compresor TSC-40A Cloro)
  ('2fa4adc7-b544-40cc-b645-c47919a05567'), -- AGL-JJV-COMP-01 (Compresor JJV)
  ('5ee0da80-4d40-4c58-aac1-5c04d9927653'), -- AGL-PLA-REF-COMP-01 (Compresor NU-AIR)
  ('540c3cc4-2f71-488e-93d7-47ce2aecffd4'), -- AGL-PLA-REF-COMP-02 (Compresor AirHorse)
  ('90329b07-1eb9-48f0-bc6b-8ebace763307'), -- AGL-SOP-COMP-BOOST (Compresor Booster)
  ('453d3d9c-b091-4fb7-b6db-872130371bd0'); -- AGL-SOP-COMP-PET (Compresor PET)

-- 1A. Reabrir como Pendiente los registros en bitacora_importacion_pendiente que estaban Resueltos hacia compresores antiguos
UPDATE public.bitacora_importacion_pendiente
SET
  estado = 'Pendiente',
  equipo_id_resuelto = NULL,
  resolved_at = NULL,
  resolved_by = NULL,
  motivo_ignorado = NULL,
  motivo_pendiente = 'Reasignación pendiente a nuevos activos oficiales de compresores'
WHERE equipo_id_resuelto IN (SELECT id FROM _old_compresores);

-- 1B. Trasladar a bitacora_importacion_pendiente (Pendiente) todas las intervenciones de compresores en bitacora_mantenimiento
-- que no existan ya como Pendiente (evitando duplicados con las reabiertas en 1A)
INSERT INTO public.bitacora_importacion_pendiente (
  import_batch_id,
  fecha_hora,
  tecnico,
  nombre_equipo_origen,
  area_origen,
  trabajo_realizado,
  es_falla,
  tipo_falla,
  motivo_pendiente,
  estado,
  created_by
)
SELECT
  COALESCE(bm.import_batch_id, 'c0a90081-0000-4000-8000-000000000081'::uuid),
  bm.fecha_hora,
  COALESCE(NULLIF(TRIM(bm.tecnico), ''), 'No especificado'),
  e.nombre,
  COALESCE(bm.area, e.area),
  bm.trabajo_realizado,
  COALESCE(bm.es_falla, false),
  bm.tipo_falla,
  'Reasignación pendiente a nuevos activos oficiales de compresores',
  'Pendiente',
  bm.created_by
FROM public.bitacora_mantenimiento bm
JOIN public.equipo e ON e.id = bm.equipo_id
WHERE bm.equipo_id IN (SELECT id FROM _old_compresores)
  AND NOT EXISTS (
    SELECT 1
    FROM public.bitacora_importacion_pendiente bip
    WHERE bip.estado = 'Pendiente'
      AND (bip.fecha_hora AT TIME ZONE 'America/Santiago')::date = (bm.fecha_hora AT TIME ZONE 'America/Santiago')::date
      AND LOWER(TRIM(COALESCE(bip.trabajo_realizado, ''))) = LOWER(TRIM(COALESCE(bm.trabajo_realizado, '')))
  );

-- 1C. Retirar las tareas antiguas de compresores desde bitacora_mantenimiento para que queden solo pendientes de designar
DELETE FROM public.bitacora_mantenimiento
WHERE equipo_id IN (SELECT id FROM _old_compresores);

-- 2. Eliminar todos los activos antiguos de compresores (equipo_alias se elimina por ON DELETE CASCADE)
DELETE FROM public.equipo
WHERE id IN (SELECT id FROM _old_compresores);

-- 3. Insertar los 7 nuevos activos oficiales de compresores
INSERT INTO public.equipo (
  codigo,
  nombre,
  ubicacion,
  criticidad,
  estado,
  ubicacion_tecnica_id,
  fabricante,
  modelo,
  numero_serie,
  fecha_fabricacion,
  especificaciones_tecnicas,
  observaciones_tecnicas,
  area,
  activo,
  equipo_padre_id
) VALUES
-- 1. EXTRUSIÓN | TORNILLO | AIRHORSE | AHS-50A
(
  'AGL-PLA-EXT-COMP-01',
  'Compresor Tornillo AIRHORSE AHS-50A (Extrusión)',
  'Extrusión',
  'Alta',
  'Operativo',
  '17fb5e50-78fc-4eff-be8b-d6dd5540fabb'::uuid,
  'AIRHORSE',
  'AHS-50A',
  '0824050436',
  '2024-08-01'::date,
  '{"tipo": "Tornillo", "marca": "AIRHORSE", "modelo": "AHS-50A", "ubicacion_operativa": "Extrusión", "peso_kg": 606, "fad_m3_min": 5.6, "potencia_motor_kw": 37, "metodo_transmision": "BELT", "presion_salida_mpa": 1}'::jsonb,
  'Compresor de tornillo AIRHORSE AHS-50A — Ubicación: Extrusión.',
  'Plásticos / Extrusión',
  true,
  NULL
),
-- 2. EXTRUSIÓN | TORNILLO | NUAIR | SIRIO 31-08 (IE3)
(
  'AGL-PLA-EXT-COMP-02',
  'Compresor Tornillo NUAIR SIRIO 31-08 (IE3) (Extrusión)',
  'Extrusión',
  'Alta',
  'Operativo',
  '17fb5e50-78fc-4eff-be8b-d6dd5540fabb'::uuid,
  'NUAIR',
  'SIRIO 31-08 (IE3)',
  'S395740001',
  '2021-01-01'::date,
  '{"tipo": "Tornillo", "marca": "NUAIR", "modelo": "SIRIO 31-08 (IE3)", "ubicacion_operativa": "Extrusión", "peso_kg": 663, "caudal_cfm": 166.1, "corriente_a": 57, "potencia_hp": 40, "potencia_kw": 30, "presion_bar": 8, "presion_psi": 116, "alimentacion": "3/400 VAC 50 Hz", "caudal_l_min": 4700}'::jsonb,
  'Compresor de tornillo NUAIR SIRIO 31-08 (IE3) — Ubicación: Extrusión.',
  'Plásticos / Extrusión',
  true,
  NULL
),
-- 3. PET | TORNILLO | JIANGSU | JM-30AZ/10
(
  'AGL-SOP-COMP-TOR-01',
  'Compresor Tornillo JIANGSU JM-30AZ/10 (PET)',
  'PET',
  'Alta',
  'Operativo',
  '47d20f6a-bf5b-4856-b21f-71c36d140b38'::uuid,
  'JIANGSU',
  'JM-30AZ/10',
  NULL,
  NULL,
  '{"tipo": "Tornillo", "marca": "JIANGSU", "modelo": "JM-30AZ/10", "ubicacion_operativa": "PET"}'::jsonb,
  'Compresor de tornillo JIANGSU JM-30AZ/10 — Ubicación: PET (Soplado).',
  'Soplado',
  true,
  NULL
),
-- 4. INYECCIÓN | TORNILLO | (sin marca) | TSC-40A
(
  'AGL-PLA-INY-COMP-01',
  'Compresor Tornillo TSC-40A (Inyección)',
  'Inyección',
  'Alta',
  'Operativo',
  '04c0907a-0e7f-4ec9-ae90-6bb08be2acaa'::uuid,
  NULL,
  'TSC-40A',
  NULL,
  NULL,
  '{"tipo": "Tornillo", "modelo": "TSC-40A", "ubicacion_operativa": "Inyección", "peso_kg": 650, "potencia_hp": 40, "alimentacion": "380 V / 50 Hz / 3 fases", "capacidad_m3_min": 4.5, "presion_trabajo_bar": 10, "presion_trabajo_mpa": 1}'::jsonb,
  'Compresor de tornillo modelo TSC-40A — Ubicación: Inyección.',
  'Plásticos / Inyección',
  true,
  NULL
),
-- 5. PET | PISTÓN | SHANGAIR | 34SH
(
  'AGL-SOP-COMP-PIS-01',
  'Compresor Pistón SHANGAIR 34SH (PET)',
  'PET',
  'Alta',
  'Operativo',
  '47d20f6a-bf5b-4856-b21f-71c36d140b38'::uuid,
  'SHANGAIR',
  '34SH',
  NULL,
  NULL,
  '{"tipo": "Pistón", "marca": "SHANGAIR", "modelo": "34SH", "ubicacion_operativa": "PET"}'::jsonb,
  'Compresor de pistón SHANGAIR 34SH — Ubicación: PET (Soplado).',
  'Soplado',
  true,
  NULL
),
-- 6. PET | PISTÓN | SHANGAIR | 09WM
(
  'AGL-SOP-COMP-PIS-02',
  'Compresor Pistón SHANGAIR 09WM (PET)',
  'PET',
  'Alta',
  'Operativo',
  '47d20f6a-bf5b-4856-b21f-71c36d140b38'::uuid,
  'SHANGAIR',
  '09WM',
  NULL,
  NULL,
  '{"tipo": "Pistón", "marca": "SHANGAIR", "modelo": "09WM", "ubicacion_operativa": "PET"}'::jsonb,
  'Compresor de pistón SHANGAIR 09WM — Ubicación: PET (Soplado).',
  'Soplado',
  true,
  NULL
),
-- 7. PET | BOOSTER | TAIYE | DZY-24/30
(
  'AGL-SOP-COMP-BOO-01',
  'Compresor Booster TAIYE DZY-24/30 (PET)',
  'PET',
  'Alta',
  'Operativo',
  '47d20f6a-bf5b-4856-b21f-71c36d140b38'::uuid,
  'TAIYE',
  'DZY-24/30',
  NULL,
  NULL,
  '{"tipo": "Booster", "marca": "TAIYE", "modelo": "DZY-24/30", "ubicacion_operativa": "PET"}'::jsonb,
  'Compresor Booster TAIYE DZY-24/30 — Ubicación: PET (Soplado).',
  'Soplado',
  true,
  NULL
);

-- 4. Registrar alias específicos por modelo/marca inequívocos (sin alias ambiguos como "Compresor PET")
INSERT INTO public.equipo_alias (equipo_id, alias)
SELECT e.id, a.alias
FROM public.equipo e
JOIN (
  VALUES
    ('AGL-PLA-EXT-COMP-01', 'Compresor AirHorse'),
    ('AGL-PLA-EXT-COMP-01', 'AirHorse AHS-50A'),
    ('AGL-PLA-EXT-COMP-01', 'AHS-50A'),
    ('AGL-PLA-EXT-COMP-02', 'Compresor NU-AIR'),
    ('AGL-PLA-EXT-COMP-02', 'Compresor NuAir'),
    ('AGL-PLA-EXT-COMP-02', 'NUAIR SIRIO 31-08'),
    ('AGL-PLA-EXT-COMP-02', 'SIRIO 31-08 (IE3)'),
    ('AGL-SOP-COMP-TOR-01', 'JIANGSU JM-30AZ/10'),
    ('AGL-SOP-COMP-TOR-01', 'JM-30AZ/10'),
    ('AGL-PLA-INY-COMP-01', 'Compresor TSC-40A'),
    ('AGL-PLA-INY-COMP-01', 'TSC-40A'),
    ('AGL-SOP-COMP-PIS-01', 'SHANGAIR 34SH'),
    ('AGL-SOP-COMP-PIS-01', '34SH'),
    ('AGL-SOP-COMP-PIS-02', 'SHANGAIR 09WM'),
    ('AGL-SOP-COMP-PIS-02', '09WM'),
    ('AGL-SOP-COMP-BOO-01', 'Compresor Booster'),
    ('AGL-SOP-COMP-BOO-01', 'TAIYE DZY-24/30'),
    ('AGL-SOP-COMP-BOO-01', 'DZY-24/30')
) AS a(codigo, alias) ON e.codigo = a.codigo
WHERE NOT EXISTS (
  SELECT 1 FROM public.equipo_alias ea
  WHERE LOWER(TRIM(ea.alias)) = LOWER(TRIM(a.alias))
);

COMMIT;

NOTIFY pgrst, 'reload schema';
