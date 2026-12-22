-- ============================================================================
-- Migración 101: Agregar activo Compresor Producción TSC-30A
--                Área: Producción / JJV · Ubicación: Galpón Producción
--                Código oficial: AGL-JJV-PROD-COMP-01 (idempotente)
-- ============================================================================

BEGIN;

INSERT INTO public.equipo (
  codigo,
  nombre,
  area,
  ubicacion,
  ubicacion_tecnica_id,
  modelo,
  criticidad,
  estado,
  activo,
  observaciones_tecnicas
)
SELECT
  'AGL-JJV-PROD-COMP-01',
  'Compresor Producción TSC-30A',
  'Producción / JJV',
  'Galpón Producción',
  'af6a277e-c24b-4690-93e6-ead8f4434d35'::uuid,
  'TSC-30A',
  'Alta',
  'Operativo',
  true,
  'Compresor de aire del área Producción / JJV, modelo TSC-30A.'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.equipo
  WHERE UPPER(codigo) = 'AGL-JJV-PROD-COMP-01'
     OR UPPER(COALESCE(modelo, '')) = 'TSC-30A'
);

COMMIT;

NOTIFY pgrst, 'reload schema';
