-- ============================================================================
-- Migración 80: Crear activo oficial Compresor TSC-40A Cloro (Galpón de Cloro)
-- ============================================================================

INSERT INTO public.equipo (
  codigo,
  nombre,
  ubicacion,
  criticidad,
  estado,
  ubicacion_tecnica_id,
  modelo,
  especificaciones_tecnicas,
  observaciones_tecnicas,
  area,
  activo,
  equipo_padre_id
)
SELECT
  'AGL-JJV-CLORO-COMP-01',
  'Compresor TSC-40A Cloro',
  'Galpón de Cloro',
  'Alta',
  'Operativo',
  '3a6a0176-a513-4a0c-b0c3-44848d292728'::uuid,
  'TSC-40A',
  '{"tipo": "Compresor de tornillo", "modelo": "TSC-40A", "sector": "Galpón de Cloro"}'::jsonb,
  'Compresor de aire modelo TSC-40A asignado al sector Galpón de Cloro (Producción / JJV).',
  'Producción / JJV',
  true,
  NULL
WHERE NOT EXISTS (
  SELECT 1 FROM public.equipo WHERE codigo = 'AGL-JJV-CLORO-COMP-01'
);

-- Registrar alias frecuentes para resolución automática en futuras importaciones de Bitácora
INSERT INTO public.equipo_alias (equipo_id, alias)
SELECT e.id, a.alias
FROM public.equipo e
CROSS JOIN (
  VALUES
    ('Compresor cloro'),
    ('Compresor de cloro'),
    ('Compresor TSC-40A Cloro'),
    ('TSC-40A Cloro')
) AS a(alias)
WHERE e.codigo = 'AGL-JJV-CLORO-COMP-01'
  AND NOT EXISTS (
    SELECT 1 FROM public.equipo_alias ea
    WHERE LOWER(TRIM(ea.alias)) = LOWER(TRIM(a.alias))
  );

NOTIFY pgrst, 'reload schema';
