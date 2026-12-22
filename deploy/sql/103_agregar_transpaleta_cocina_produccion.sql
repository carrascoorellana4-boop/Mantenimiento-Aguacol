-- ============================================================================
-- Migración 103: Agregar activo Transpaleta Cocina Producción
--                Área: Producción / JJV · Ubicación: Cocina (AGL-JJV-COC)
--                Código oficial: AGL-JJV-COC-TRP-01 (idempotente)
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
  'AGL-JJV-COC-TRP-01',
  'Transpaleta Cocina Producción',
  'Producción / JJV',
  'Cocina',
  '6f85dd1e-dc22-4b2f-bc77-f9aa4b00f079'::uuid,
  'Baja',
  'Operativo',
  true,
  'Transpaleta asignada al sector Cocina de Producción / JJV.'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.equipo
  WHERE UPPER(codigo) = 'AGL-JJV-COC-TRP-01'
     OR LOWER(nombre) = 'transpaleta cocina producción'
);

COMMIT;

NOTIFY pgrst, 'reload schema';
