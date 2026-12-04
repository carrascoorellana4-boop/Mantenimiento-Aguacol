-- 84: Proveedores, vínculos comerciales y hoja de vida de compras reales.
-- Ejecutar MANUALMENTE en PostgreSQL del servidor, como propietario mant_owner.
-- NO altera repuesto.precio_compra, vista_inventario ni movimiento_inventario.
-- Una compra histórica no supone recepción ni movimiento de stock.
BEGIN;

CREATE TABLE IF NOT EXISTS public.compra_repuesto (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proveedor_id uuid NOT NULL REFERENCES public.proveedor(id) ON DELETE RESTRICT,
  repuesto_id uuid NOT NULL REFERENCES public.repuesto(id) ON DELETE RESTRICT,
  fecha_compra date NOT NULL,
  cantidad numeric(14,3) NOT NULL CHECK (cantidad > 0),
  precio_unitario numeric(16,2) NOT NULL CHECK (precio_unitario >= 0),
  moneda text NOT NULL DEFAULT 'CLP'
    CHECK (moneda IN ('CLP', 'USD', 'EUR')),
  documento_tipo text NOT NULL DEFAULT 'Sin documento'
    CHECK (documento_tipo IN ('Factura', 'Boleta', 'Orden de compra', 'Sin documento', 'Otro')),
  numero_documento text,
  observaciones text,
  registrado_por uuid DEFAULT public.app_uid(),
  registrado_por_nombre text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT compra_documento_longitud CHECK (length(COALESCE(numero_documento,'')) <= 100),
  CONSTRAINT compra_observaciones_longitud CHECK (length(COALESCE(observaciones,'')) <= 1500)
);

COMMENT ON TABLE public.compra_repuesto IS
  'Hoja de vida: cada adquisición real con su fecha, proveedor, repuesto, precio unitario y documento. No afecta existencias.';
COMMENT ON COLUMN public.compra_repuesto.precio_unitario IS
  'Precio unitario real informado del documento de compra, sin promedios ni reajustes históricos.';

CREATE INDEX IF NOT EXISTS idx_compra_repuesto_proveedor_fecha
  ON public.compra_repuesto (proveedor_id, fecha_compra DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_compra_repuesto_repuesto_fecha
  ON public.compra_repuesto (repuesto_id, fecha_compra DESC);

-- Mantener la tabla comercial existente sincronizada con la última compra real
-- (por fecha de compra, no por fecha de carga retrospectiva). No pisar
-- codigo_proveedor, lead_time_dias ni es_preferente previamente existentes.
CREATE OR REPLACE FUNCTION public.fn_compra_repuesto_actualizar_vinculo()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER
SET search_path TO public
AS $$
DECLARE
  v_precio numeric;
  v_moneda text;
BEGIN
  SELECT c.precio_unitario, c.moneda INTO v_precio, v_moneda
  FROM public.compra_repuesto c
  WHERE c.proveedor_id = NEW.proveedor_id
    AND c.repuesto_id = NEW.repuesto_id
  ORDER BY c.fecha_compra DESC, c.created_at DESC, c.id DESC
  LIMIT 1;

  INSERT INTO public.repuesto_proveedor (
    proveedor_id, repuesto_id, precio, moneda, es_preferente
  ) VALUES (
    NEW.proveedor_id, NEW.repuesto_id, v_precio, v_moneda, false
  )
  ON CONFLICT (repuesto_id, proveedor_id) DO UPDATE
    SET precio = EXCLUDED.precio, moneda = EXCLUDED.moneda;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_compra_repuesto_vinculo ON public.compra_repuesto;
CREATE TRIGGER trg_compra_repuesto_vinculo
  AFTER INSERT ON public.compra_repuesto
  FOR EACH ROW EXECUTE FUNCTION public.fn_compra_repuesto_actualizar_vinculo();

-- Seguridad: el maestro y el historial solo se ven en sesiones autenticadas.
-- Un administrador puede crear/editar proveedores y registrar compras.
-- Los registros históricos no se editan ni eliminan desde la aplicación.
ALTER TABLE public.proveedor ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repuesto_proveedor ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compra_repuesto ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS aguacol_proveedor_select ON public.proveedor;
CREATE POLICY aguacol_proveedor_select ON public.proveedor FOR SELECT
  TO mant_admin, mant_authenticated USING (true);
DROP POLICY IF EXISTS aguacol_proveedor_insert ON public.proveedor;
CREATE POLICY aguacol_proveedor_insert ON public.proveedor FOR INSERT
  TO mant_admin WITH CHECK (true);
DROP POLICY IF EXISTS aguacol_proveedor_update ON public.proveedor;
CREATE POLICY aguacol_proveedor_update ON public.proveedor FOR UPDATE
  TO mant_admin USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS aguacol_rep_prov_select ON public.repuesto_proveedor;
CREATE POLICY aguacol_rep_prov_select ON public.repuesto_proveedor FOR SELECT
  TO mant_admin, mant_authenticated USING (true);
DROP POLICY IF EXISTS aguacol_rep_prov_insert ON public.repuesto_proveedor;
CREATE POLICY aguacol_rep_prov_insert ON public.repuesto_proveedor FOR INSERT
  TO mant_admin WITH CHECK (true);
DROP POLICY IF EXISTS aguacol_rep_prov_update ON public.repuesto_proveedor;
CREATE POLICY aguacol_rep_prov_update ON public.repuesto_proveedor FOR UPDATE
  TO mant_admin USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS aguacol_compra_select ON public.compra_repuesto;
CREATE POLICY aguacol_compra_select ON public.compra_repuesto FOR SELECT
  TO mant_admin, mant_authenticated USING (true);
DROP POLICY IF EXISTS aguacol_compra_insert ON public.compra_repuesto;
CREATE POLICY aguacol_compra_insert ON public.compra_repuesto FOR INSERT
  TO mant_admin WITH CHECK (true);

GRANT USAGE ON SCHEMA public TO mant_admin, mant_authenticated;
GRANT SELECT ON public.proveedor, public.repuesto_proveedor, public.compra_repuesto
  TO mant_admin, mant_authenticated;
GRANT INSERT, UPDATE ON public.proveedor, public.repuesto_proveedor TO mant_admin;
GRANT INSERT ON public.compra_repuesto TO mant_admin;
REVOKE ALL ON public.compra_repuesto FROM mant_anon;
REVOKE INSERT, UPDATE, DELETE ON public.compra_repuesto FROM mant_authenticated;
REVOKE UPDATE, DELETE ON public.compra_repuesto FROM mant_admin;
GRANT EXECUTE ON FUNCTION public.fn_compra_repuesto_actualizar_vinculo()
  TO mant_admin;
REVOKE ALL ON FUNCTION public.fn_compra_repuesto_actualizar_vinculo()
  FROM PUBLIC, mant_anon, mant_authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';
