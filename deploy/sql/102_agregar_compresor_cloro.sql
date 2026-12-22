-- ============================================================================
-- Migración 102: Agregar activo Compresor Cloro
--                Área: Producción / JJV · Ubicación: Galpón de Cloro
--                Código oficial: AGL-JJV-CLORO-COMP-01 (idempotente)
-- ============================================================================

BEGIN;

INSERT INTO public.equipo (
  codigo,
  nombre,
  area,
  ubicacion,
  ubicacion_tecnica_id,
  criticidad,
  estado,
  activo,
  observaciones_tecnicas
)
SELECT
  'AGL-JJV-CLORO-COMP-01',
  'Compresor Cloro',
  'Producción / JJV',
  'Galpón de Cloro',
  '3a6a0176-a513-4a0c-b0c3-44848d292728'::uuid,
  'Alta',
  'Operativo',
  true,
  'Compresor de aire del Galpón de Cloro (Producción / JJV).'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.equipo
  WHERE UPPER(codigo) = 'AGL-JJV-CLORO-COMP-01'
     OR LOWER(nombre) = 'compresor cloro'
);

COMMIT;

NOTIFY pgrst, 'reload schema';
