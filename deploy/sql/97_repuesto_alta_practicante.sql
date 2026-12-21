-- ============================================================================
-- Migración 97: Habilitar alta y edición de artículos en maestro public.repuesto
--               para el rol practicante_compras (afarias — Ángela Farías)
--
-- Seguridad garantizada:
--   - SELECT en public.repuesto sigue disponible para mant_admin y mant_authenticated.
--   - INSERT y UPDATE en public.repuesto permitidos SOLO a mant_admin y practicante_compras.
--   - DELETE sigue revocado para mant_authenticated.
--   - public.movimiento_inventario NO se modifica (ingresos/salidas de stock siguen
--     siendo exclusivos de mant_admin).
--   - vista_inventario y vista_dashboard_inventario permanecen intactas.
-- ============================================================================

BEGIN;

ALTER TABLE public.repuesto ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS aguacol_repuesto_select ON public.repuesto;
CREATE POLICY aguacol_repuesto_select ON public.repuesto FOR SELECT
  TO mant_admin, mant_authenticated
  USING (true);

DROP POLICY IF EXISTS aguacol_repuesto_insert ON public.repuesto;
CREATE POLICY aguacol_repuesto_insert ON public.repuesto FOR INSERT
  TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

DROP POLICY IF EXISTS aguacol_repuesto_update ON public.repuesto;
CREATE POLICY aguacol_repuesto_update ON public.repuesto FOR UPDATE
  TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras())
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

GRANT SELECT, INSERT, UPDATE ON public.repuesto TO mant_authenticated;
REVOKE DELETE ON public.repuesto FROM mant_authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
