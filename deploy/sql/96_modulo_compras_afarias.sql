-- ============================================================================
-- Migración 96: Módulo Integral de Gestión de Materiales y Compras — AGUACOL
--               Rol: Practicante de Compras (afarias — Ángela Farías)
--
-- Alcance:
--   1. Funciones auxiliares de seguridad basadas en JWT:
--      - public.is_admin_jwt()
--      - public.is_practicante_compras()
--      - public.jwt_user_email()
--      - public.jwt_user_nombre()
--   2. Extensiones aditivas seguras (ADD COLUMN IF NOT EXISTS) en:
--      - public.proveedor (maestro comercial ampliado, categorías, adjuntos)
--      - public.repuesto_proveedor (marca, modelo, observaciones)
--      - public.repuesto (especificaciones técnicas, familia/subfamilia, foto)
--      * CERO impacto en vista_inventario, vista_dashboard_inventario ni stock.
--   3. Nuevas tablas normalizadas con RLS y triggers estrictos:
--      - public.centro_costo (+ semilla inicial CC-MTO-001 .. CC-MTO-004)
--      - public.factura_mantenimiento + public.factura_mantenimiento_item
--      - public.propuesta_repuesto
--      - public.solicitud_compra + public.solicitud_compra_item
--      - public.cotizacion_compra + public.cotizacion_compra_item
--      - public.orden_compra + public.orden_compra_item + public.orden_compra_recepcion
--      - public.solicitud_mejora_erp (independiente del Kanban de OT)
--   4. RPCs administrativos exclusivos (mant_admin):
--      - public.aprobar_propuesta_repuesto(uuid, text)
--      - public.resolver_orden_compra(uuid, text, text)
--      - public.autorizar_recepcion_oc_bodega(uuid)
--
-- Reglas obligatorias garantizadas en BD:
--   - Registrar facturas históricas NO modifica stock ni movimiento_inventario.
--   - Valorización exclusivamente a precio real de compra (cero costo promedio).
--   - practicante_compras NO puede aprobar OC, comprometer compras, modificar
--     stock directo, aprobar propuestas de repuestos, editar facturas validadas,
--     crear/editar centros de costo ni eliminar registros históricos.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. FUNCIONES AUXILIARES DE SEGURIDAD (JWT CLAIMS)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_admin_jwt()
RETURNS boolean
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_claims jsonb;
  v_role text;
BEGIN
  v_claims := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  IF v_claims IS NULL THEN
    -- Conexión administrativa directa SQL (ej. migraciones)
    RETURN current_user IN ('mant_owner', 'mant_externo', 'mant_admin', 'postgres');
  END IF;
  v_role := LOWER(COALESCE(
    v_claims ->> 'role',
    v_claims -> 'app_metadata' ->> 'role',
    v_claims -> 'user_metadata' ->> 'role',
    ''
  ));
  RETURN v_role IN ('mant_admin', 'admin', 'service_role') OR current_user = 'mant_admin';
END;
$$;

CREATE OR REPLACE FUNCTION public.is_practicante_compras()
RETURNS boolean
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_claims jsonb;
  v_app_role text;
  v_user_role text;
  v_email text;
BEGIN
  v_claims := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  IF v_claims IS NULL THEN
    RETURN false;
  END IF;
  v_app_role := LOWER(COALESCE(v_claims -> 'app_metadata' ->> 'role', ''));
  v_user_role := LOWER(COALESCE(v_claims -> 'user_metadata' ->> 'role', ''));
  v_email := LOWER(COALESCE(v_claims ->> 'email', ''));
  RETURN v_app_role = 'practicante_compras'
      OR v_user_role = 'practicante_compras'
      OR v_email = 'afarias@aguacol.cl'
      OR v_email LIKE 'afarias@%'
      OR LOWER(COALESCE(v_claims -> 'user_metadata' ->> 'username', '')) = 'afarias';
END;
$$;

CREATE OR REPLACE FUNCTION public.jwt_user_nombre()
RETURNS text
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_claims jsonb;
BEGIN
  v_claims := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  IF v_claims IS NULL THEN
    RETURN 'Sistema';
  END IF;
  RETURN COALESCE(
    NULLIF(BTRIM(v_claims -> 'user_metadata' ->> 'nombre'), ''),
    NULLIF(BTRIM(v_claims -> 'user_metadata' ->> 'full_name'), ''),
    NULLIF(BTRIM(v_claims -> 'user_metadata' ->> 'username'), ''),
    NULLIF(BTRIM(v_claims ->> 'email'), ''),
    'Usuario'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_admin_jwt() TO mant_admin, mant_authenticated;
GRANT EXECUTE ON FUNCTION public.is_practicante_compras() TO mant_admin, mant_authenticated;
GRANT EXECUTE ON FUNCTION public.jwt_user_nombre() TO mant_admin, mant_authenticated;

-- ============================================================================
-- 2. EXTENSIONES ADITIVAS A TABLAS EXISTENTES (NO DESTRUCTIVAS)
-- ============================================================================

-- 2.1 public.proveedor
CREATE SEQUENCE IF NOT EXISTS public.seq_proveedor_codigo START WITH 1 INCREMENT BY 1;

ALTER TABLE public.proveedor
  ADD COLUMN IF NOT EXISTS codigo_interno text,
  ADD COLUMN IF NOT EXISTS nombre_comercial text,
  ADD COLUMN IF NOT EXISTS giro text,
  ADD COLUMN IF NOT EXISTS direccion text,
  ADD COLUMN IF NOT EXISTS ciudad text,
  ADD COLUMN IF NOT EXISTS sitio_web text,
  ADD COLUMN IF NOT EXISTS categorias text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS condiciones_pago text,
  ADD COLUMN IF NOT EXISTS plazo_entrega_habitual text,
  ADD COLUMN IF NOT EXISTS observaciones text,
  ADD COLUMN IF NOT EXISTS documentos_adjuntos jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.fn_proveedor_before_write()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF COALESCE(BTRIM(NEW.codigo_interno), '') = '' THEN
    NEW.codigo_interno := 'PROV-' || LPAD(nextval('public.seq_proveedor_codigo')::text, 4, '0');
  ELSE
    NEW.codigo_interno := UPPER(BTRIM(NEW.codigo_interno));
  END IF;
  NEW.rut_identificador := UPPER(BTRIM(NEW.rut_identificador));
  NEW.razon_social := BTRIM(NEW.razon_social);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proveedor_before_write ON public.proveedor;
CREATE TRIGGER trg_proveedor_before_write
  BEFORE INSERT OR UPDATE ON public.proveedor
  FOR EACH ROW EXECUTE FUNCTION public.fn_proveedor_before_write();

CREATE UNIQUE INDEX IF NOT EXISTS uq_proveedor_codigo_interno
  ON public.proveedor (UPPER(codigo_interno))
  WHERE codigo_interno IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_proveedor_razon_social_norm
  ON public.proveedor (LOWER(BTRIM(razon_social)));

-- 2.2 public.repuesto_proveedor
ALTER TABLE public.repuesto_proveedor
  ADD COLUMN IF NOT EXISTS marca text,
  ADD COLUMN IF NOT EXISTS modelo text,
  ADD COLUMN IF NOT EXISTS observaciones text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- 2.3 public.repuesto (extensión aditiva — cero impacto en vista_inventario)
ALTER TABLE public.repuesto
  ADD COLUMN IF NOT EXISTS descripcion_tecnica text,
  ADD COLUMN IF NOT EXISTS familia text,
  ADD COLUMN IF NOT EXISTS subfamilia text,
  ADD COLUMN IF NOT EXISTS modelo text,
  ADD COLUMN IF NOT EXISTS especificaciones_tecnicas text,
  ADD COLUMN IF NOT EXISTS dimensiones text,
  ADD COLUMN IF NOT EXISTS foto_url text,
  ADD COLUMN IF NOT EXISTS equipos_compatibles uuid[] NOT NULL DEFAULT '{}';

-- Ampliar RLS de proveedor y repuesto_proveedor para practicante_compras (sin DELETE)
DROP POLICY IF EXISTS aguacol_proveedor_insert ON public.proveedor;
CREATE POLICY aguacol_proveedor_insert ON public.proveedor FOR INSERT
  TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

DROP POLICY IF EXISTS aguacol_proveedor_update ON public.proveedor;
CREATE POLICY aguacol_proveedor_update ON public.proveedor FOR UPDATE
  TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras())
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

DROP POLICY IF EXISTS aguacol_rep_prov_insert ON public.repuesto_proveedor;
CREATE POLICY aguacol_rep_prov_insert ON public.repuesto_proveedor FOR INSERT
  TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

DROP POLICY IF EXISTS aguacol_rep_prov_update ON public.repuesto_proveedor;
CREATE POLICY aguacol_rep_prov_update ON public.repuesto_proveedor FOR UPDATE
  TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras())
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

GRANT INSERT, UPDATE ON public.proveedor, public.repuesto_proveedor TO mant_authenticated;
REVOKE DELETE ON public.proveedor, public.repuesto_proveedor, public.compra_repuesto FROM mant_authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.seq_proveedor_codigo TO mant_admin, mant_authenticated;

-- ============================================================================
-- 3. MAESTRO DE CENTROS DE COSTO
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.centro_costo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE,
  nombre text NOT NULL UNIQUE,
  descripcion text,
  area_asociada text NOT NULL,
  estado text NOT NULL DEFAULT 'Activo' CHECK (estado IN ('Activo', 'Inactivo')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid DEFAULT public.app_uid()
);

COMMENT ON TABLE public.centro_costo IS
  'Maestro de centros de costo de mantenimiento AGUACOL. Escalable a todas las áreas de planta.';

INSERT INTO public.centro_costo (codigo, nombre, descripcion, area_asociada, estado)
VALUES
  ('CC-MTO-001', 'Refrigeración', 'Sistemas de frío, chillers, torres, bombas y sala de refrigeración.', 'Refrigeración', 'Activo'),
  ('CC-MTO-002', 'Plásticos', 'Líneas de extrusión, equipos auxiliares y mantenimiento general de planta Plásticos.', 'Plásticos', 'Activo'),
  ('CC-MTO-003', 'Inyección', 'Máquinas inyectoras, preformas, moldes y periféricos de inyección.', 'Inyección', 'Activo'),
  ('CC-MTO-004', 'Soplado', 'Sopladoras PET, hornos, compresores de alta y periféricos de soplado.', 'Soplado', 'Activo')
ON CONFLICT (codigo) DO NOTHING;

ALTER TABLE public.centro_costo ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS aguacol_cc_select ON public.centro_costo;
CREATE POLICY aguacol_cc_select ON public.centro_costo FOR SELECT
  TO mant_admin, mant_authenticated USING (true);

DROP POLICY IF EXISTS aguacol_cc_admin_write ON public.centro_costo;
CREATE POLICY aguacol_cc_admin_write ON public.centro_costo FOR ALL
  TO mant_admin USING (true) WITH CHECK (true);

GRANT SELECT ON public.centro_costo TO mant_admin, mant_authenticated;
GRANT INSERT, UPDATE ON public.centro_costo TO mant_admin;
REVOKE INSERT, UPDATE, DELETE ON public.centro_costo FROM mant_authenticated;

-- ============================================================================
-- 4. PROPUESTAS DE NUEVOS REPUESTOS Y CÓDIGOS (FLUJO DE NORMALIZACIÓN)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.propuesta_repuesto (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_propuesto text NOT NULL,
  nombre_normalizado text NOT NULL,
  descripcion_tecnica text,
  categoria text NOT NULL DEFAULT 'Mecánica',
  familia text,
  subfamilia text,
  fabricante text,
  modelo text,
  numero_parte text,
  especificaciones_tecnicas text,
  dimensiones text,
  unidad_medida text NOT NULL DEFAULT 'UND',
  criticidad text NOT NULL DEFAULT 'Media' CHECK (criticidad IN ('Baja', 'Media', 'Alta', 'Crítica')),
  foto_url text,
  equipos_compatibles uuid[] NOT NULL DEFAULT '{}',
  proveedor_sugerido_id uuid REFERENCES public.proveedor(id) ON DELETE SET NULL,
  codigo_proveedor_sugerido text,
  precio_referencia_real numeric(16,2) CHECK (precio_referencia_real IS NULL OR precio_referencia_real >= 0),
  moneda text NOT NULL DEFAULT 'CLP' CHECK (moneda IN ('CLP', 'USD', 'EUR')),
  observaciones text,
  estado text NOT NULL DEFAULT 'Pendiente de revisión'
    CHECK (estado IN ('Pendiente de revisión', 'Observada', 'Aprobada', 'Rechazada')),
  propuesto_por uuid DEFAULT public.app_uid(),
  propuesto_por_nombre text,
  revisado_por uuid,
  revisado_por_nombre text,
  revisado_at timestamptz,
  comentario_jefatura text,
  repuesto_aprobado_id uuid REFERENCES public.repuesto(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_propuesta_repuesto_estado ON public.propuesta_repuesto (estado, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_propuesta_repuesto_codigo ON public.propuesta_repuesto (UPPER(codigo_propuesto));

CREATE OR REPLACE FUNCTION public.fn_guard_propuesta_repuesto()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.codigo_propuesto := UPPER(BTRIM(NEW.codigo_propuesto));
  NEW.nombre_normalizado := BTRIM(NEW.nombre_normalizado);
  NEW.updated_at := now();

  IF NOT public.is_admin_jwt() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.estado := 'Pendiente de revisión';
      NEW.revisado_por := NULL;
      NEW.revisado_por_nombre := NULL;
      NEW.revisado_at := NULL;
      NEW.comentario_jefatura := NULL;
      NEW.repuesto_aprobado_id := NULL;
      NEW.propuesto_por := COALESCE(public.app_uid(), NEW.propuesto_por);
      NEW.propuesto_por_nombre := COALESCE(NULLIF(BTRIM(NEW.propuesto_por_nombre), ''), public.jwt_user_nombre());
    ELSIF TG_OP = 'UPDATE' THEN
      IF OLD.estado NOT IN ('Pendiente de revisión', 'Observada') THEN
        RAISE EXCEPTION 'No se puede modificar una propuesta ya resuelta (%).', OLD.estado USING ERRCODE = '42501';
      END IF;
      IF NEW.estado NOT IN ('Pendiente de revisión', 'Observada') THEN
        RAISE EXCEPTION 'Solo la jefatura puede aprobar o rechazar propuestas de repuestos.' USING ERRCODE = '42501';
      END IF;
      NEW.revisado_por := OLD.revisado_por;
      NEW.revisado_por_nombre := OLD.revisado_por_nombre;
      NEW.revisado_at := OLD.revisado_at;
      NEW.comentario_jefatura := OLD.comentario_jefatura;
      NEW.repuesto_aprobado_id := OLD.repuesto_aprobado_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_propuesta_repuesto ON public.propuesta_repuesto;
CREATE TRIGGER trg_guard_propuesta_repuesto
  BEFORE INSERT OR UPDATE ON public.propuesta_repuesto
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_propuesta_repuesto();

ALTER TABLE public.propuesta_repuesto ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS aguacol_prop_rep_select ON public.propuesta_repuesto;
CREATE POLICY aguacol_prop_rep_select ON public.propuesta_repuesto FOR SELECT
  TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras());

DROP POLICY IF EXISTS aguacol_prop_rep_insert ON public.propuesta_repuesto;
CREATE POLICY aguacol_prop_rep_insert ON public.propuesta_repuesto FOR INSERT
  TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

DROP POLICY IF EXISTS aguacol_prop_rep_update ON public.propuesta_repuesto;
CREATE POLICY aguacol_prop_rep_update ON public.propuesta_repuesto FOR UPDATE
  TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras())
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

GRANT SELECT, INSERT, UPDATE ON public.propuesta_repuesto TO mant_admin, mant_authenticated;
REVOKE DELETE ON public.propuesta_repuesto FROM mant_authenticated;

-- ============================================================================
-- 5. SOLICITUDES DE COMPRA
-- ============================================================================

CREATE SEQUENCE IF NOT EXISTS public.seq_solicitud_compra START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS public.solicitud_compra (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE,
  fecha_solicitud date NOT NULL DEFAULT CURRENT_DATE,
  solicitante_id uuid DEFAULT public.app_uid(),
  solicitante_nombre text NOT NULL,
  centro_costo_id uuid REFERENCES public.centro_costo(id) ON DELETE RESTRICT,
  equipo_id uuid REFERENCES public.equipo(id) ON DELETE SET NULL,
  orden_trabajo_id uuid REFERENCES public.orden_trabajo(id) ON DELETE SET NULL,
  prioridad text NOT NULL DEFAULT 'Media' CHECK (prioridad IN ('Baja', 'Media', 'Alta', 'Urgente')),
  justificacion text NOT NULL,
  fecha_requerida date,
  observaciones text,
  adjuntos jsonb NOT NULL DEFAULT '[]'::jsonb,
  estado text NOT NULL DEFAULT 'Borrador'
    CHECK (estado IN (
      'Borrador',
      'Pendiente de cotización',
      'En cotización',
      'Pendiente de aprobación',
      'Aprobada',
      'Rechazada',
      'Cancelada',
      'Convertida en orden de compra'
    )),
  aprobado_por uuid,
  aprobado_por_nombre text,
  fecha_aprobacion timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.solicitud_compra_item (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitud_id uuid NOT NULL REFERENCES public.solicitud_compra(id) ON DELETE CASCADE,
  repuesto_id uuid REFERENCES public.repuesto(id) ON DELETE SET NULL,
  codigo_repuesto text,
  descripcion text NOT NULL,
  cantidad numeric(14,3) NOT NULL CHECK (cantidad > 0),
  unidad_medida text NOT NULL DEFAULT 'UND',
  stock_disponible_referencia numeric(14,3),
  observaciones text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_solicitud_compra_estado ON public.solicitud_compra (estado, fecha_solicitud DESC);
CREATE INDEX IF NOT EXISTS idx_solicitud_compra_item_sol ON public.solicitud_compra_item (solicitud_id);

CREATE OR REPLACE FUNCTION public.fn_guard_solicitud_compra()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF COALESCE(BTRIM(NEW.codigo), '') = '' THEN
    NEW.codigo := 'SC-' || LPAD(nextval('public.seq_solicitud_compra')::text, 6, '0');
  END IF;
  NEW.updated_at := now();

  IF NOT public.is_admin_jwt() THEN
    IF NEW.estado IN ('Aprobada', 'Rechazada', 'Convertida en orden de compra') THEN
      RAISE EXCEPTION 'Solo la jefatura puede aprobar, rechazar o convertir a OC una solicitud de compra.' USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.estado IN ('Aprobada', 'Rechazada', 'Cancelada', 'Convertida en orden de compra') THEN
      RAISE EXCEPTION 'No se puede modificar una solicitud en estado %.', OLD.estado USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'INSERT' THEN
      NEW.aprobado_por := NULL;
      NEW.aprobado_por_nombre := NULL;
      NEW.fecha_aprobacion := NULL;
    ELSE
      NEW.aprobado_por := OLD.aprobado_por;
      NEW.aprobado_por_nombre := OLD.aprobado_por_nombre;
      NEW.fecha_aprobacion := OLD.fecha_aprobacion;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_solicitud_compra ON public.solicitud_compra;
CREATE TRIGGER trg_guard_solicitud_compra
  BEFORE INSERT OR UPDATE ON public.solicitud_compra
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_solicitud_compra();

ALTER TABLE public.solicitud_compra ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.solicitud_compra_item ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS aguacol_sc_select ON public.solicitud_compra;
CREATE POLICY aguacol_sc_select ON public.solicitud_compra FOR SELECT
  TO mant_admin, mant_authenticated USING (true);
DROP POLICY IF EXISTS aguacol_sc_insert ON public.solicitud_compra;
CREATE POLICY aguacol_sc_insert ON public.solicitud_compra FOR INSERT
  TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());
DROP POLICY IF EXISTS aguacol_sc_update ON public.solicitud_compra;
CREATE POLICY aguacol_sc_update ON public.solicitud_compra FOR UPDATE
  TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras())
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

DROP POLICY IF EXISTS aguacol_sci_select ON public.solicitud_compra_item;
CREATE POLICY aguacol_sci_select ON public.solicitud_compra_item FOR SELECT
  TO mant_admin, mant_authenticated USING (true);
DROP POLICY IF EXISTS aguacol_sci_write ON public.solicitud_compra_item;
CREATE POLICY aguacol_sci_write ON public.solicitud_compra_item FOR INSERT
  TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());
DROP POLICY IF EXISTS aguacol_sci_update ON public.solicitud_compra_item;
CREATE POLICY aguacol_sci_update ON public.solicitud_compra_item FOR UPDATE
  TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras())
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());
DROP POLICY IF EXISTS aguacol_sci_delete ON public.solicitud_compra_item;
CREATE POLICY aguacol_sci_delete ON public.solicitud_compra_item FOR DELETE
  TO mant_admin, mant_authenticated
  USING (
    public.is_admin_jwt()
    OR (
      public.is_practicante_compras()
      AND EXISTS (
        SELECT 1 FROM public.solicitud_compra sc
        WHERE sc.id = solicitud_id
          AND sc.estado IN ('Borrador', 'Pendiente de cotización', 'En cotización')
      )
    )
  );

GRANT SELECT, INSERT, UPDATE ON public.solicitud_compra TO mant_admin, mant_authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.solicitud_compra_item TO mant_admin, mant_authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.seq_solicitud_compra TO mant_admin, mant_authenticated;
REVOKE DELETE ON public.solicitud_compra FROM mant_authenticated;

-- ============================================================================
-- 6. COTIZACIONES Y COMPARACIÓN DE OFERTAS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cotizacion_compra (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitud_compra_id uuid NOT NULL REFERENCES public.solicitud_compra(id) ON DELETE RESTRICT,
  proveedor_id uuid NOT NULL REFERENCES public.proveedor(id) ON DELETE RESTRICT,
  numero_cotizacion text NOT NULL,
  fecha_cotizacion date NOT NULL DEFAULT CURRENT_DATE,
  vigencia_hasta date,
  moneda text NOT NULL DEFAULT 'CLP' CHECK (moneda IN ('CLP', 'USD', 'EUR')),
  valor_neto numeric(16,2) NOT NULL DEFAULT 0 CHECK (valor_neto >= 0),
  descuentos numeric(16,2) NOT NULL DEFAULT 0 CHECK (descuentos >= 0),
  impuestos numeric(16,2) NOT NULL DEFAULT 0 CHECK (impuestos >= 0),
  valor_total numeric(16,2) NOT NULL DEFAULT 0 CHECK (valor_total >= 0),
  plazo_entrega_dias integer CHECK (plazo_entrega_dias IS NULL OR plazo_entrega_dias >= 0),
  plazo_entrega_texto text,
  condiciones_pago text,
  garantia text,
  disponibilidad text,
  compatibilidad_tecnica text,
  adjunto_nombre text,
  adjunto_data text,
  observaciones text,
  es_seleccionada boolean NOT NULL DEFAULT false,
  seleccionada_por uuid,
  seleccionada_at timestamptz,
  registrado_por uuid DEFAULT public.app_uid(),
  registrado_por_nombre text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cotizacion_compra_item (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cotizacion_id uuid NOT NULL REFERENCES public.cotizacion_compra(id) ON DELETE CASCADE,
  repuesto_id uuid REFERENCES public.repuesto(id) ON DELETE SET NULL,
  codigo_repuesto text,
  descripcion text NOT NULL,
  cantidad numeric(14,3) NOT NULL CHECK (cantidad > 0),
  unidad_medida text NOT NULL DEFAULT 'UND',
  precio_unitario numeric(16,2) NOT NULL CHECK (precio_unitario >= 0),
  descuento numeric(16,2) NOT NULL DEFAULT 0 CHECK (descuento >= 0),
  subtotal numeric(16,2) NOT NULL CHECK (subtotal >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cotizacion_compra_sol ON public.cotizacion_compra (solicitud_compra_id, fecha_cotizacion DESC);
CREATE INDEX IF NOT EXISTS idx_cotizacion_compra_prov ON public.cotizacion_compra (proveedor_id);
CREATE INDEX IF NOT EXISTS idx_cotizacion_compra_item_cot ON public.cotizacion_compra_item (cotizacion_id);

CREATE OR REPLACE FUNCTION public.fn_guard_cotizacion_compra()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  IF NOT public.is_admin_jwt() THEN
    IF TG_OP = 'INSERT' THEN
      IF COALESCE(NEW.es_seleccionada, false) = true THEN
        RAISE EXCEPTION 'Solo la jefatura puede seleccionar la cotización ganadora.' USING ERRCODE = '42501';
      END IF;
      NEW.es_seleccionada := false;
      NEW.seleccionada_por := NULL;
      NEW.seleccionada_at := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
      IF OLD.es_seleccionada = true THEN
        RAISE EXCEPTION 'No se puede modificar una cotización ya seleccionada/aprobada.' USING ERRCODE = '42501';
      END IF;
      IF NEW.es_seleccionada IS DISTINCT FROM OLD.es_seleccionada THEN
        RAISE EXCEPTION 'Solo la jefatura puede aprobar o seleccionar un proveedor en cotizaciones.' USING ERRCODE = '42501';
      END IF;
      NEW.seleccionada_por := OLD.seleccionada_por;
      NEW.seleccionada_at := OLD.seleccionada_at;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_cotizacion_compra ON public.cotizacion_compra;
CREATE TRIGGER trg_guard_cotizacion_compra
  BEFORE INSERT OR UPDATE ON public.cotizacion_compra
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_cotizacion_compra();

ALTER TABLE public.cotizacion_compra ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cotizacion_compra_item ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS aguacol_cot_select ON public.cotizacion_compra;
CREATE POLICY aguacol_cot_select ON public.cotizacion_compra FOR SELECT
  TO mant_admin, mant_authenticated USING (true);
DROP POLICY IF EXISTS aguacol_cot_insert ON public.cotizacion_compra;
CREATE POLICY aguacol_cot_insert ON public.cotizacion_compra FOR INSERT
  TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());
DROP POLICY IF EXISTS aguacol_cot_update ON public.cotizacion_compra;
CREATE POLICY aguacol_cot_update ON public.cotizacion_compra FOR UPDATE
  TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras())
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

DROP POLICY IF EXISTS aguacol_coti_select ON public.cotizacion_compra_item;
CREATE POLICY aguacol_coti_select ON public.cotizacion_compra_item FOR SELECT
  TO mant_admin, mant_authenticated USING (true);
DROP POLICY IF EXISTS aguacol_coti_insert ON public.cotizacion_compra_item;
CREATE POLICY aguacol_coti_insert ON public.cotizacion_compra_item FOR INSERT
  TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());
DROP POLICY IF EXISTS aguacol_coti_update ON public.cotizacion_compra_item;
CREATE POLICY aguacol_coti_update ON public.cotizacion_compra_item FOR UPDATE
  TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras())
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());
DROP POLICY IF EXISTS aguacol_coti_delete ON public.cotizacion_compra_item;
CREATE POLICY aguacol_coti_delete ON public.cotizacion_compra_item FOR DELETE
  TO mant_admin, mant_authenticated
  USING (
    public.is_admin_jwt()
    OR (
      public.is_practicante_compras()
      AND EXISTS (SELECT 1 FROM public.cotizacion_compra cc WHERE cc.id = cotizacion_id AND cc.es_seleccionada = false)
    )
  );

GRANT SELECT, INSERT, UPDATE ON public.cotizacion_compra TO mant_admin, mant_authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cotizacion_compra_item TO mant_admin, mant_authenticated;
REVOKE DELETE ON public.cotizacion_compra FROM mant_authenticated;

-- ============================================================================
-- 7. ÓRDENES DE COMPRA DE MANTENIMIENTO V1 Y SEGUIMIENTO / RECEPCIÓN
-- ============================================================================

CREATE SEQUENCE IF NOT EXISTS public.seq_orden_compra START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS public.orden_compra (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE,
  fecha_emision date NOT NULL DEFAULT CURRENT_DATE,
  proveedor_id uuid NOT NULL REFERENCES public.proveedor(id) ON DELETE RESTRICT,
  solicitud_compra_id uuid REFERENCES public.solicitud_compra(id) ON DELETE SET NULL,
  cotizacion_id uuid REFERENCES public.cotizacion_compra(id) ON DELETE SET NULL,
  centro_costo_id uuid REFERENCES public.centro_costo(id) ON DELETE RESTRICT,
  equipo_id uuid REFERENCES public.equipo(id) ON DELETE SET NULL,
  orden_trabajo_id uuid REFERENCES public.orden_trabajo(id) ON DELETE SET NULL,
  solicitante_nombre text NOT NULL,
  condicion_pago text,
  fecha_entrega_requerida date,
  fecha_comprometida date,
  direccion_entrega text DEFAULT 'Planta AGUACOL — Departamento de Mantenimiento',
  moneda text NOT NULL DEFAULT 'CLP' CHECK (moneda IN ('CLP', 'USD', 'EUR')),
  valor_neto numeric(16,2) NOT NULL DEFAULT 0 CHECK (valor_neto >= 0),
  descuentos numeric(16,2) NOT NULL DEFAULT 0 CHECK (descuentos >= 0),
  impuestos numeric(16,2) NOT NULL DEFAULT 0 CHECK (impuestos >= 0),
  valor_total numeric(16,2) NOT NULL DEFAULT 0 CHECK (valor_total >= 0),
  observaciones text,
  estado text NOT NULL DEFAULT 'Borrador'
    CHECK (estado IN (
      'Borrador',
      'Pendiente de aprobación',
      'Aprobada',
      'Enviada al proveedor',
      'En preparación',
      'En tránsito',
      'Recepción parcial',
      'Recepción completa',
      'Cerrada',
      'Cancelada'
    )),
  creado_por uuid DEFAULT public.app_uid(),
  creado_por_nombre text,
  aprobado_por uuid,
  aprobado_por_nombre text,
  fecha_aprobacion timestamptz,
  observaciones_aprobacion text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orden_compra_item (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  orden_compra_id uuid NOT NULL REFERENCES public.orden_compra(id) ON DELETE CASCADE,
  repuesto_id uuid REFERENCES public.repuesto(id) ON DELETE SET NULL,
  codigo_repuesto text,
  descripcion text NOT NULL,
  cantidad numeric(14,3) NOT NULL CHECK (cantidad > 0),
  cantidad_recibida numeric(14,3) NOT NULL DEFAULT 0 CHECK (cantidad_recibida >= 0),
  unidad_medida text NOT NULL DEFAULT 'UND',
  precio_unitario numeric(16,2) NOT NULL CHECK (precio_unitario >= 0),
  descuento numeric(16,2) NOT NULL DEFAULT 0 CHECK (descuento >= 0),
  subtotal numeric(16,2) NOT NULL CHECK (subtotal >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orden_compra_recepcion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  orden_compra_id uuid NOT NULL REFERENCES public.orden_compra(id) ON DELETE RESTRICT,
  orden_compra_item_id uuid REFERENCES public.orden_compra_item(id) ON DELETE SET NULL,
  repuesto_id uuid REFERENCES public.repuesto(id) ON DELETE SET NULL,
  fecha_comprometida date,
  fecha_recepcion date NOT NULL DEFAULT CURRENT_DATE,
  cantidad_solicitada numeric(14,3) NOT NULL DEFAULT 0,
  cantidad_recibida numeric(14,3) NOT NULL CHECK (cantidad_recibida >= 0),
  diferencia numeric(14,3) NOT NULL DEFAULT 0,
  documento_respaldo text,
  adjunto_nombre text,
  adjunto_data text,
  observaciones text,
  ingreso_bodega_autorizado boolean NOT NULL DEFAULT false,
  movimiento_inventario_id uuid REFERENCES public.movimiento_inventario(id) ON DELETE SET NULL,
  registrado_por uuid DEFAULT public.app_uid(),
  registrado_por_nombre text,
  autorizado_por uuid,
  autorizado_por_nombre text,
  autorizado_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orden_compra_estado ON public.orden_compra (estado, fecha_emision DESC);
CREATE INDEX IF NOT EXISTS idx_orden_compra_prov ON public.orden_compra (proveedor_id);
CREATE INDEX IF NOT EXISTS idx_orden_compra_cc ON public.orden_compra (centro_costo_id);
CREATE INDEX IF NOT EXISTS idx_orden_compra_item_oc ON public.orden_compra_item (orden_compra_id);
CREATE INDEX IF NOT EXISTS idx_orden_compra_rec_oc ON public.orden_compra_recepcion (orden_compra_id);

-- Guard estricto de Orden de Compra: practicante SOLO puede operar Borrador y enviar a Pendiente de aprobación
CREATE OR REPLACE FUNCTION public.fn_guard_orden_compra()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF COALESCE(BTRIM(NEW.codigo), '') = '' THEN
    NEW.codigo := 'OC-' || LPAD(nextval('public.seq_orden_compra')::text, 6, '0');
  END IF;
  NEW.updated_at := now();

  IF NOT public.is_admin_jwt() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.estado NOT IN ('Borrador', 'Pendiente de aprobación') THEN
        RAISE EXCEPTION 'Solo la jefatura puede crear o emitir órdenes de compra en estado %.', NEW.estado USING ERRCODE = '42501';
      END IF;
      NEW.aprobado_por := NULL;
      NEW.aprobado_por_nombre := NULL;
      NEW.fecha_aprobacion := NULL;
      NEW.observaciones_aprobacion := NULL;
      NEW.creado_por := COALESCE(public.app_uid(), NEW.creado_por);
      NEW.creado_por_nombre := COALESCE(NULLIF(BTRIM(NEW.creado_por_nombre), ''), public.jwt_user_nombre());
    ELSIF TG_OP = 'UPDATE' THEN
      IF OLD.estado NOT IN ('Borrador', 'Pendiente de aprobación') THEN
        RAISE EXCEPTION 'No tienes permisos para modificar una orden de compra ya aprobada o emitida (%).', OLD.estado USING ERRCODE = '42501';
      END IF;
      IF NEW.estado NOT IN ('Borrador', 'Pendiente de aprobación') THEN
        RAISE EXCEPTION 'Solo la jefatura (administrador) puede aprobar, emitir o cerrar órdenes de compra.' USING ERRCODE = '42501';
      END IF;
      NEW.aprobado_por := OLD.aprobado_por;
      NEW.aprobado_por_nombre := OLD.aprobado_por_nombre;
      NEW.fecha_aprobacion := OLD.fecha_aprobacion;
      NEW.observaciones_aprobacion := OLD.observaciones_aprobacion;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_orden_compra ON public.orden_compra;
CREATE TRIGGER trg_guard_orden_compra
  BEFORE INSERT OR UPDATE ON public.orden_compra
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_orden_compra();

-- Guard de ítems de OC: bloquear edición de precios/ítems si la OC ya fue aprobada (para no-admin)
CREATE OR REPLACE FUNCTION public.fn_guard_orden_compra_item()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_estado text;
  v_oc_id uuid;
BEGIN
  IF public.is_admin_jwt() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  v_oc_id := COALESCE(NEW.orden_compra_id, OLD.orden_compra_id);
  SELECT estado INTO v_estado FROM public.orden_compra WHERE id = v_oc_id;
  IF v_estado IS DISTINCT FROM 'Borrador' AND v_estado IS DISTINCT FROM 'Pendiente de aprobación' THEN
    RAISE EXCEPTION 'No se pueden alterar ítems ni precios de una orden de compra ya aprobada (%).', v_estado USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_orden_compra_item ON public.orden_compra_item;
CREATE TRIGGER trg_guard_orden_compra_item
  BEFORE INSERT OR UPDATE OR DELETE ON public.orden_compra_item
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_orden_compra_item();

-- Guard de recepciones: practicante nunca puede autorizar ingreso a bodega/stock
CREATE OR REPLACE FUNCTION public.fn_guard_orden_compra_recepcion()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT public.is_admin_jwt() THEN
    IF COALESCE(NEW.ingreso_bodega_autorizado, false) = true OR NEW.movimiento_inventario_id IS NOT NULL THEN
      RAISE EXCEPTION 'Solo la jefatura puede autorizar ingresos a bodega o actualizar el stock.' USING ERRCODE = '42501';
    END IF;
    NEW.ingreso_bodega_autorizado := false;
    NEW.movimiento_inventario_id := NULL;
    NEW.autorizado_por := NULL;
    NEW.autorizado_por_nombre := NULL;
    NEW.autorizado_at := NULL;
    IF TG_OP = 'INSERT' THEN
      NEW.registrado_por := COALESCE(public.app_uid(), NEW.registrado_por);
      NEW.registrado_por_nombre := COALESCE(NULLIF(BTRIM(NEW.registrado_por_nombre), ''), public.jwt_user_nombre());
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_orden_compra_recepcion ON public.orden_compra_recepcion;
CREATE TRIGGER trg_guard_orden_compra_recepcion
  BEFORE INSERT OR UPDATE ON public.orden_compra_recepcion
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_orden_compra_recepcion();

ALTER TABLE public.orden_compra ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orden_compra_item ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orden_compra_recepcion ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS aguacol_oc_select ON public.orden_compra;
CREATE POLICY aguacol_oc_select ON public.orden_compra FOR SELECT TO mant_admin, mant_authenticated USING (true);
DROP POLICY IF EXISTS aguacol_oc_insert ON public.orden_compra;
CREATE POLICY aguacol_oc_insert ON public.orden_compra FOR INSERT TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());
DROP POLICY IF EXISTS aguacol_oc_update ON public.orden_compra;
CREATE POLICY aguacol_oc_update ON public.orden_compra FOR UPDATE TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras())
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

DROP POLICY IF EXISTS aguacol_oci_select ON public.orden_compra_item;
CREATE POLICY aguacol_oci_select ON public.orden_compra_item FOR SELECT TO mant_admin, mant_authenticated USING (true);
DROP POLICY IF EXISTS aguacol_oci_insert ON public.orden_compra_item;
CREATE POLICY aguacol_oci_insert ON public.orden_compra_item FOR INSERT TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());
DROP POLICY IF EXISTS aguacol_oci_update ON public.orden_compra_item;
CREATE POLICY aguacol_oci_update ON public.orden_compra_item FOR UPDATE TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras())
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());
DROP POLICY IF EXISTS aguacol_oci_delete ON public.orden_compra_item;
CREATE POLICY aguacol_oci_delete ON public.orden_compra_item FOR DELETE TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras());

DROP POLICY IF EXISTS aguacol_ocr_select ON public.orden_compra_recepcion;
CREATE POLICY aguacol_ocr_select ON public.orden_compra_recepcion FOR SELECT TO mant_admin, mant_authenticated USING (true);
DROP POLICY IF EXISTS aguacol_ocr_insert ON public.orden_compra_recepcion;
CREATE POLICY aguacol_ocr_insert ON public.orden_compra_recepcion FOR INSERT TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());
DROP POLICY IF EXISTS aguacol_ocr_update ON public.orden_compra_recepcion;
CREATE POLICY aguacol_ocr_update ON public.orden_compra_recepcion FOR UPDATE TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR (public.is_practicante_compras() AND ingreso_bodega_autorizado = false))
  WITH CHECK (public.is_admin_jwt() OR (public.is_practicante_compras() AND ingreso_bodega_autorizado = false));

GRANT SELECT, INSERT, UPDATE ON public.orden_compra, public.orden_compra_recepcion TO mant_admin, mant_authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orden_compra_item TO mant_admin, mant_authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.seq_orden_compra TO mant_admin, mant_authenticated;
REVOKE DELETE ON public.orden_compra, public.orden_compra_recepcion FROM mant_authenticated;

-- ============================================================================
-- 8. FACTURAS DE MANTENIMIENTO (HISTÓRICAS Y FUTURAS — CERO IMPACTO EN STOCK)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.factura_mantenimiento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_documento text NOT NULL,
  tipo_documento text NOT NULL DEFAULT 'Factura'
    CHECK (tipo_documento IN ('Factura', 'Factura exenta', 'Boleta', 'Nota de crédito', 'Nota de débito', 'Otro')),
  fecha_emision date NOT NULL,
  fecha_vencimiento date,
  proveedor_id uuid NOT NULL REFERENCES public.proveedor(id) ON DELETE RESTRICT,
  rut_proveedor text,
  orden_compra_id uuid REFERENCES public.orden_compra(id) ON DELETE SET NULL,
  moneda text NOT NULL DEFAULT 'CLP' CHECK (moneda IN ('CLP', 'USD', 'EUR')),
  valor_neto numeric(16,2) NOT NULL DEFAULT 0 CHECK (valor_neto >= 0),
  iva numeric(16,2) NOT NULL DEFAULT 0 CHECK (iva >= 0),
  valor_total numeric(16,2) NOT NULL DEFAULT 0 CHECK (valor_total >= 0),
  estado_clasificacion text NOT NULL DEFAULT 'Pendiente de clasificación'
    CHECK (estado_clasificacion IN ('Pendiente de clasificación', 'En revisión', 'Clasificada', 'Validada')),
  archivo_pdf_nombre text,
  archivo_pdf_data text,
  observaciones text,
  registrado_por uuid DEFAULT public.app_uid(),
  registrado_por_nombre text,
  validado_por uuid,
  validado_por_nombre text,
  validado_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_factura_proveedor_tipo_folio UNIQUE (proveedor_id, tipo_documento, numero_documento)
);

CREATE TABLE IF NOT EXISTS public.factura_mantenimiento_item (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  factura_id uuid NOT NULL REFERENCES public.factura_mantenimiento(id) ON DELETE CASCADE,
  repuesto_id uuid REFERENCES public.repuesto(id) ON DELETE SET NULL,
  codigo_repuesto text,
  descripcion_original text NOT NULL,
  descripcion_normalizada text,
  cantidad numeric(14,3) NOT NULL CHECK (cantidad > 0),
  unidad_medida text NOT NULL DEFAULT 'UND',
  precio_unitario numeric(16,2) NOT NULL CHECK (precio_unitario >= 0),
  descuento numeric(16,2) NOT NULL DEFAULT 0 CHECK (descuento >= 0),
  subtotal numeric(16,2) NOT NULL CHECK (subtotal >= 0),
  centro_costo_id uuid REFERENCES public.centro_costo(id) ON DELETE RESTRICT,
  equipo_id uuid REFERENCES public.equipo(id) ON DELETE SET NULL,
  orden_trabajo_id uuid REFERENCES public.orden_trabajo(id) ON DELETE SET NULL,
  observaciones text,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.factura_mantenimiento IS
  'Registro de facturas históricas y futuras de mantenimiento. NO genera movimientos de inventario ni altera stock.';

CREATE INDEX IF NOT EXISTS idx_factura_mant_fecha ON public.factura_mantenimiento (fecha_emision DESC);
CREATE INDEX IF NOT EXISTS idx_factura_mant_prov ON public.factura_mantenimiento (proveedor_id);
CREATE INDEX IF NOT EXISTS idx_factura_mant_estado ON public.factura_mantenimiento (estado_clasificacion);
CREATE INDEX IF NOT EXISTS idx_factura_mant_item_fac ON public.factura_mantenimiento_item (factura_id);
CREATE INDEX IF NOT EXISTS idx_factura_mant_item_cc ON public.factura_mantenimiento_item (centro_costo_id);

CREATE OR REPLACE FUNCTION public.fn_guard_factura_mantenimiento()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.numero_documento := UPPER(BTRIM(NEW.numero_documento));
  NEW.updated_at := now();

  IF NOT public.is_admin_jwt() THEN
    IF NEW.estado_clasificacion = 'Validada' THEN
      RAISE EXCEPTION 'Solo la jefatura (administrador) puede marcar una factura como Validada.' USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.estado_clasificacion = 'Validada' THEN
      RAISE EXCEPTION 'No se puede editar una factura que ya fue Validada por jefatura.' USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'INSERT' THEN
      NEW.validado_por := NULL;
      NEW.validado_por_nombre := NULL;
      NEW.validado_at := NULL;
      NEW.registrado_por := COALESCE(public.app_uid(), NEW.registrado_por);
      NEW.registrado_por_nombre := COALESCE(NULLIF(BTRIM(NEW.registrado_por_nombre), ''), public.jwt_user_nombre());
    ELSE
      NEW.validado_por := OLD.validado_por;
      NEW.validado_por_nombre := OLD.validado_por_nombre;
      NEW.validado_at := OLD.validado_at;
    END IF;
  ELSE
    IF NEW.estado_clasificacion = 'Validada' AND (TG_OP = 'INSERT' OR OLD.estado_clasificacion IS DISTINCT FROM 'Validada') THEN
      NEW.validado_por := COALESCE(public.app_uid(), NEW.validado_por);
      NEW.validado_por_nombre := COALESCE(NULLIF(BTRIM(NEW.validado_por_nombre), ''), public.jwt_user_nombre());
      NEW.validado_at := now();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_factura_mantenimiento ON public.factura_mantenimiento;
CREATE TRIGGER trg_guard_factura_mantenimiento
  BEFORE INSERT OR UPDATE ON public.factura_mantenimiento
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_factura_mantenimiento();

CREATE OR REPLACE FUNCTION public.fn_guard_factura_mantenimiento_item()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_estado text;
  v_fac_id uuid;
BEGIN
  IF public.is_admin_jwt() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  v_fac_id := COALESCE(NEW.factura_id, OLD.factura_id);
  SELECT estado_clasificacion INTO v_estado FROM public.factura_mantenimiento WHERE id = v_fac_id;
  IF v_estado = 'Validada' THEN
    RAISE EXCEPTION 'No se pueden modificar ni eliminar ítems de una factura ya Validada.' USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_factura_mantenimiento_item ON public.factura_mantenimiento_item;
CREATE TRIGGER trg_guard_factura_mantenimiento_item
  BEFORE INSERT OR UPDATE OR DELETE ON public.factura_mantenimiento_item
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_factura_mantenimiento_item();

ALTER TABLE public.factura_mantenimiento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.factura_mantenimiento_item ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS aguacol_fac_select ON public.factura_mantenimiento;
CREATE POLICY aguacol_fac_select ON public.factura_mantenimiento FOR SELECT TO mant_admin, mant_authenticated USING (true);
DROP POLICY IF EXISTS aguacol_fac_insert ON public.factura_mantenimiento;
CREATE POLICY aguacol_fac_insert ON public.factura_mantenimiento FOR INSERT TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());
DROP POLICY IF EXISTS aguacol_fac_update ON public.factura_mantenimiento;
CREATE POLICY aguacol_fac_update ON public.factura_mantenimiento FOR UPDATE TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras())
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

DROP POLICY IF EXISTS aguacol_faci_select ON public.factura_mantenimiento_item;
CREATE POLICY aguacol_faci_select ON public.factura_mantenimiento_item FOR SELECT TO mant_admin, mant_authenticated USING (true);
DROP POLICY IF EXISTS aguacol_faci_insert ON public.factura_mantenimiento_item;
CREATE POLICY aguacol_faci_insert ON public.factura_mantenimiento_item FOR INSERT TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());
DROP POLICY IF EXISTS aguacol_faci_update ON public.factura_mantenimiento_item;
CREATE POLICY aguacol_faci_update ON public.factura_mantenimiento_item FOR UPDATE TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras())
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());
DROP POLICY IF EXISTS aguacol_faci_delete ON public.factura_mantenimiento_item;
CREATE POLICY aguacol_faci_delete ON public.factura_mantenimiento_item FOR DELETE TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras());

GRANT SELECT, INSERT, UPDATE ON public.factura_mantenimiento TO mant_admin, mant_authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.factura_mantenimiento_item TO mant_admin, mant_authenticated;
REVOKE DELETE ON public.factura_mantenimiento FROM mant_authenticated;

-- ============================================================================
-- 9. SOLICITUDES DE MEJORA DEL ERP (INDEPENDIENTE DEL KANBAN DE OT)
-- ============================================================================

CREATE SEQUENCE IF NOT EXISTS public.seq_mejora_erp START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS public.solicitud_mejora_erp (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE,
  fecha_solicitud date NOT NULL DEFAULT CURRENT_DATE,
  solicitante_id uuid DEFAULT public.app_uid(),
  solicitante_nombre text NOT NULL,
  modulo_afectado text NOT NULL,
  tipo_mejora text NOT NULL DEFAULT 'Flujo'
    CHECK (tipo_mejora IN ('Nuevo campo', 'Validación', 'Flujo', 'Reporte', 'Error', 'Mejora visual')),
  prioridad text NOT NULL DEFAULT 'Media' CHECK (prioridad IN ('Baja', 'Media', 'Alta', 'Urgente')),
  problema_oportunidad text NOT NULL,
  propuesta_funcional text NOT NULL,
  beneficio_esperado text,
  evidencia_nombre text,
  evidencia_data text,
  estado text NOT NULL DEFAULT 'Propuesta'
    CHECK (estado IN ('Propuesta', 'En revisión', 'Aprobada', 'En desarrollo', 'Implementada', 'Rechazada')),
  comentario_admin text,
  resuelto_por uuid,
  resuelto_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.solicitud_mejora_erp IS
  'Canal independiente para solicitudes de mejora funcional del ERP. Nunca se mezcla con el Kanban de OT de mantenimiento.';

CREATE INDEX IF NOT EXISTS idx_mejora_erp_estado ON public.solicitud_mejora_erp (estado, created_at DESC);

CREATE OR REPLACE FUNCTION public.fn_guard_solicitud_mejora_erp()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF COALESCE(BTRIM(NEW.codigo), '') = '' THEN
    NEW.codigo := 'MEJ-' || LPAD(nextval('public.seq_mejora_erp')::text, 4, '0');
  END IF;
  NEW.updated_at := now();

  IF NOT public.is_admin_jwt() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.estado := 'Propuesta';
      NEW.comentario_admin := NULL;
      NEW.resuelto_por := NULL;
      NEW.resuelto_at := NULL;
      NEW.solicitante_id := COALESCE(public.app_uid(), NEW.solicitante_id);
      NEW.solicitante_nombre := COALESCE(NULLIF(BTRIM(NEW.solicitante_nombre), ''), public.jwt_user_nombre());
    ELSIF TG_OP = 'UPDATE' THEN
      IF OLD.estado <> 'Propuesta' THEN
        RAISE EXCEPTION 'Solo se pueden editar solicitudes de mejora mientras están en estado Propuesta.' USING ERRCODE = '42501';
      END IF;
      IF NEW.estado <> 'Propuesta' THEN
        RAISE EXCEPTION 'Solo el administrador puede cambiar el estado de una solicitud de mejora.' USING ERRCODE = '42501';
      END IF;
      NEW.comentario_admin := OLD.comentario_admin;
      NEW.resuelto_por := OLD.resuelto_por;
      NEW.resuelto_at := OLD.resuelto_at;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_solicitud_mejora_erp ON public.solicitud_mejora_erp;
CREATE TRIGGER trg_guard_solicitud_mejora_erp
  BEFORE INSERT OR UPDATE ON public.solicitud_mejora_erp
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_solicitud_mejora_erp();

ALTER TABLE public.solicitud_mejora_erp ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS aguacol_mejora_select ON public.solicitud_mejora_erp;
CREATE POLICY aguacol_mejora_select ON public.solicitud_mejora_erp FOR SELECT
  TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras());

DROP POLICY IF EXISTS aguacol_mejora_insert ON public.solicitud_mejora_erp;
CREATE POLICY aguacol_mejora_insert ON public.solicitud_mejora_erp FOR INSERT
  TO mant_admin, mant_authenticated
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

DROP POLICY IF EXISTS aguacol_mejora_update ON public.solicitud_mejora_erp;
CREATE POLICY aguacol_mejora_update ON public.solicitud_mejora_erp FOR UPDATE
  TO mant_admin, mant_authenticated
  USING (public.is_admin_jwt() OR public.is_practicante_compras())
  WITH CHECK (public.is_admin_jwt() OR public.is_practicante_compras());

GRANT SELECT, INSERT, UPDATE ON public.solicitud_mejora_erp TO mant_admin, mant_authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.seq_mejora_erp TO mant_admin, mant_authenticated;
REVOKE DELETE ON public.solicitud_mejora_erp FROM mant_authenticated;

-- ============================================================================
-- 10. RPCs ADMINISTRATIVOS EXCLUSIVOS (SOLO mant_admin)
-- ============================================================================

-- 10.1 Aprobar propuesta de repuesto -> crea el repuesto en maestro SIN modificar stock
CREATE OR REPLACE FUNCTION public.aprobar_propuesta_repuesto(
  p_propuesta_id uuid,
  p_comentario text DEFAULT NULL
)
RETURNS public.repuesto
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prop public.propuesta_repuesto;
  v_rep public.repuesto;
BEGIN
  IF NOT public.is_admin_jwt() THEN
    RAISE EXCEPTION 'Solo el administrador/jefatura puede aprobar propuestas de repuestos.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_prop FROM public.propuesta_repuesto WHERE id = p_propuesta_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Propuesta de repuesto no encontrada.' USING ERRCODE = 'P0002';
  END IF;
  IF v_prop.estado = 'Aprobada' THEN
    RAISE EXCEPTION 'Esta propuesta ya fue aprobada anteriormente.' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.repuesto WHERE UPPER(codigo) = UPPER(v_prop.codigo_propuesto)) THEN
    RAISE EXCEPTION 'Ya existe un repuesto en el maestro con el código %.', v_prop.codigo_propuesto USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.repuesto (
    codigo, nombre, categoria, fabricante, numero_parte, unidad_medida,
    stock_minimo, criticidad, estado, precio_compra, moneda_compra,
    descripcion_tecnica, familia, subfamilia, modelo,
    especificaciones_tecnicas, dimensiones, foto_url, equipos_compatibles
  ) VALUES (
    UPPER(BTRIM(v_prop.codigo_propuesto)),
    BTRIM(v_prop.nombre_normalizado),
    COALESCE(NULLIF(BTRIM(v_prop.categoria), ''), 'Mecánica'),
    v_prop.fabricante,
    v_prop.numero_parte,
    COALESCE(NULLIF(BTRIM(v_prop.unidad_medida), ''), 'UND'),
    0,
    COALESCE(v_prop.criticidad, 'Media'),
    'Activo',
    v_prop.precio_referencia_real,
    COALESCE(v_prop.moneda, 'CLP'),
    v_prop.descripcion_tecnica,
    v_prop.familia,
    v_prop.subfamilia,
    v_prop.modelo,
    v_prop.especificaciones_tecnicas,
    v_prop.dimensiones,
    v_prop.foto_url,
    COALESCE(v_prop.equipos_compatibles, '{}')
  )
  RETURNING * INTO v_rep;

  IF v_prop.proveedor_sugerido_id IS NOT NULL THEN
    INSERT INTO public.repuesto_proveedor (
      repuesto_id, proveedor_id, codigo_proveedor, marca, modelo, precio, moneda, es_preferente
    ) VALUES (
      v_rep.id, v_prop.proveedor_sugerido_id, v_prop.codigo_proveedor_sugerido,
      v_prop.fabricante, v_prop.modelo, v_prop.precio_referencia_real, COALESCE(v_prop.moneda, 'CLP'), false
    )
    ON CONFLICT (repuesto_id, proveedor_id) DO NOTHING;
  END IF;

  UPDATE public.propuesta_repuesto
  SET
    estado = 'Aprobada',
    revisado_por = public.app_uid(),
    revisado_por_nombre = public.jwt_user_nombre(),
    revisado_at = now(),
    comentario_jefatura = NULLIF(BTRIM(COALESCE(p_comentario, '')), ''),
    repuesto_aprobado_id = v_rep.id,
    updated_at = now()
  WHERE id = p_propuesta_id;

  RETURN v_rep;
END;
$$;

-- 10.2 Resolver Orden de Compra (Aprobar / Observar / Emitir / Cancelar — solo mant_admin)
CREATE OR REPLACE FUNCTION public.resolver_orden_compra(
  p_oc_id uuid,
  p_nuevo_estado text,
  p_observacion text DEFAULT NULL
)
RETURNS public.orden_compra
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_oc public.orden_compra;
BEGIN
  IF NOT public.is_admin_jwt() THEN
    RAISE EXCEPTION 'Solo el administrador/jefatura puede aprobar, emitir o cambiar el estado oficial de una Orden de Compra.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_oc FROM public.orden_compra WHERE id = p_oc_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orden de compra no encontrada.' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.orden_compra
  SET
    estado = p_nuevo_estado,
    aprobado_por = CASE WHEN p_nuevo_estado = 'Aprobada' THEN COALESCE(public.app_uid(), aprobado_por) ELSE aprobado_por END,
    aprobado_por_nombre = CASE WHEN p_nuevo_estado = 'Aprobada' THEN public.jwt_user_nombre() ELSE aprobado_por_nombre END,
    fecha_aprobacion = CASE WHEN p_nuevo_estado = 'Aprobada' THEN now() ELSE fecha_aprobacion END,
    observaciones_aprobacion = COALESCE(NULLIF(BTRIM(COALESCE(p_observacion, '')), ''), observaciones_aprobacion),
    updated_at = now()
  WHERE id = p_oc_id
  RETURNING * INTO v_oc;

  -- Si la OC se aprueba y tiene solicitud vinculada, marcar solicitud como Convertida en orden de compra
  IF p_nuevo_estado = 'Aprobada' AND v_oc.solicitud_compra_id IS NOT NULL THEN
    UPDATE public.solicitud_compra
    SET estado = 'Convertida en orden de compra', updated_at = now()
    WHERE id = v_oc.solicitud_compra_id;
  END IF;

  RETURN v_oc;
END;
$$;

-- 10.3 Autorizar ingreso a bodega de una recepción de OC (solo mant_admin, anti-duplicado)
CREATE OR REPLACE FUNCTION public.autorizar_recepcion_oc_bodega(
  p_recepcion_id uuid
)
RETURNS public.orden_compra_recepcion
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec public.orden_compra_recepcion;
  v_oc public.orden_compra;
  v_mov_id uuid;
BEGIN
  IF NOT public.is_admin_jwt() THEN
    RAISE EXCEPTION 'Solo el administrador/jefatura puede autorizar ingresos a bodega.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_rec FROM public.orden_compra_recepcion WHERE id = p_recepcion_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registro de recepción no encontrado.' USING ERRCODE = 'P0002';
  END IF;
  IF v_rec.ingreso_bodega_autorizado = true OR v_rec.movimiento_inventario_id IS NOT NULL THEN
    RAISE EXCEPTION 'Esta recepción ya fue ingresada a bodega anteriormente (prevención de duplicado).' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_oc FROM public.orden_compra WHERE id = v_rec.orden_compra_id;

  IF v_rec.repuesto_id IS NOT NULL AND v_rec.cantidad_recibida > 0 THEN
    INSERT INTO public.movimiento_inventario (
      repuesto_id, tipo_movimiento, cantidad, fecha, documento_referencia, usuario_id, observaciones
    ) VALUES (
      v_rec.repuesto_id,
      'Entrada',
      v_rec.cantidad_recibida,
      COALESCE(v_rec.fecha_recepcion, CURRENT_DATE),
      COALESCE(v_oc.codigo, 'OC') || COALESCE(' · ' || NULLIF(BTRIM(v_rec.documento_respaldo), ''), ''),
      public.app_uid(),
      'Ingreso autorizado desde recepción OC ' || COALESCE(v_oc.codigo, '')
    )
    RETURNING id INTO v_mov_id;
  END IF;

  IF v_rec.orden_compra_item_id IS NOT NULL THEN
    UPDATE public.orden_compra_item
    SET cantidad_recibida = cantidad_recibida + v_rec.cantidad_recibida
    WHERE id = v_rec.orden_compra_item_id;
  END IF;

  UPDATE public.orden_compra_recepcion
  SET
    ingreso_bodega_autorizado = true,
    movimiento_inventario_id = v_mov_id,
    autorizado_por = public.app_uid(),
    autorizado_por_nombre = public.jwt_user_nombre(),
    autorizado_at = now()
  WHERE id = p_recepcion_id
  RETURNING * INTO v_rec;

  RETURN v_rec;
END;
$$;

GRANT EXECUTE ON FUNCTION public.aprobar_propuesta_repuesto(uuid, text) TO mant_admin;
GRANT EXECUTE ON FUNCTION public.resolver_orden_compra(uuid, text, text) TO mant_admin;
GRANT EXECUTE ON FUNCTION public.autorizar_recepcion_oc_bodega(uuid) TO mant_admin;
REVOKE EXECUTE ON FUNCTION public.aprobar_propuesta_repuesto(uuid, text) FROM PUBLIC, mant_anon, mant_authenticated;
REVOKE EXECUTE ON FUNCTION public.resolver_orden_compra(uuid, text, text) FROM PUBLIC, mant_anon, mant_authenticated;
REVOKE EXECUTE ON FUNCTION public.autorizar_recepcion_oc_bodega(uuid) FROM PUBLIC, mant_anon, mant_authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
