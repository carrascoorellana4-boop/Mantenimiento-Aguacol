-- ============================================================================
-- Migración 107: Retirar del KPI de Plásticos los registros de:
--                  - Tester M4-M5 (AGL-PLA-GPL-EXT-M45-TST, 48 min)
--                  - Inyectora por identificar (AGL-PLA-GPL-INY-PEND, 45 min)
--                El maestro de activos (public.equipo) NO se modifica.
-- ============================================================================

BEGIN;

DELETE FROM public.registro_disponibilidad
WHERE codigo_equipo IN ('AGL-PLA-GPL-EXT-M45-TST', 'AGL-PLA-GPL-INY-PEND')
   OR LOWER(COALESCE(nombre_equipo, '')) LIKE '%tester m4-m5%'
   OR LOWER(COALESCE(nombre_equipo, '')) LIKE '%por identificar%';

COMMIT;

NOTIFY pgrst, 'reload schema';
