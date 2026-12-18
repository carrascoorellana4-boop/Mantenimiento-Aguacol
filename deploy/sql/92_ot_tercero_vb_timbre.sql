-- ============================================================================
-- Migración 92: Timbre Digital VB° de Reparación para OT de Servicio a Tercero
--               Exclusivo de la cuenta Álvaro Carrasco (acarrasco@aguacol.cl)
--
-- Seguridad en profundidad (BD + PostgREST + Frontend):
--   1. Agrega columnas auditables tercero_vb_* en public.orden_trabajo.
--   2. Protege las columnas tercero_vb_* mediante trigger BEFORE INSERT/UPDATE
--      que valida el JWT activo (email = acarrasco@aguacol.cl o sub = UUID real).
--   3. Expone RPC public.registrar_vb_ot_tercero(p_ot_id, p_aprobado, p_observacion)
--      que genera el código verificable del timbre y registra auditoría en
--      public.orden_trabajo_estado_historial.
-- ============================================================================

BEGIN;

ALTER TABLE public.orden_trabajo
  ADD COLUMN IF NOT EXISTS tercero_vb_aprobado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tercero_vb_fecha timestamptz,
  ADD COLUMN IF NOT EXISTS tercero_vb_usuario_id uuid,
  ADD COLUMN IF NOT EXISTS tercero_vb_usuario_email text,
  ADD COLUMN IF NOT EXISTS tercero_vb_usuario_nombre text,
  ADD COLUMN IF NOT EXISTS tercero_vb_observacion text,
  ADD COLUMN IF NOT EXISTS tercero_vb_codigo text;

CREATE INDEX IF NOT EXISTS idx_orden_trabajo_tercero_vb
  ON public.orden_trabajo (tercero_vb_aprobado)
  WHERE es_servicio_tercero = true;

COMMENT ON COLUMN public.orden_trabajo.tercero_vb_aprobado IS 'Timbre digital VB° de conformidad de reparación externa (exclusivo acarrasco@aguacol.cl).';
COMMENT ON COLUMN public.orden_trabajo.tercero_vb_fecha IS 'Fecha y hora exacta de emisión del timbre VB°.';
COMMENT ON COLUMN public.orden_trabajo.tercero_vb_usuario_id IS 'UUID de la cuenta que emitió el timbre VB°.';
COMMENT ON COLUMN public.orden_trabajo.tercero_vb_usuario_email IS 'Correo de la cuenta que emitió el timbre VB°.';
COMMENT ON COLUMN public.orden_trabajo.tercero_vb_usuario_nombre IS 'Nombre visible impreso en el timbre VB°.';
COMMENT ON COLUMN public.orden_trabajo.tercero_vb_observacion IS 'Observación opcional asociada al visto bueno de la reparación.';
COMMENT ON COLUMN public.orden_trabajo.tercero_vb_codigo IS 'Código verificable del timbre VB° (ej. VB-OT-000119-20261218-A1B2).';

-- Función verificadora estricta del JWT para el titular exclusivo del timbre VB°
CREATE OR REPLACE FUNCTION public.is_acarrasco_vb_autorizado()
RETURNS boolean
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_claims_text text;
  v_claims json;
  v_email text;
  v_sub text;
BEGIN
  v_claims_text := NULLIF(current_setting('request.jwt.claims', true), '');
  IF v_claims_text IS NULL THEN
    RETURN false;
  END IF;

  v_claims := v_claims_text::json;
  v_email := LOWER(BTRIM(COALESCE(v_claims ->> 'email', '')));
  v_sub := LOWER(BTRIM(COALESCE(v_claims ->> 'sub', '')));

  RETURN v_email = 'acarrasco@aguacol.cl'
      OR v_sub = '658930a1-e88f-4b8a-9aa5-99ab22cdb663';
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$$;

-- Trigger de protección: impide que cualquier otra cuenta de PostgREST altere campos tercero_vb_*
CREATE OR REPLACE FUNCTION public.fn_guard_ot_tercero_vb()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_claims_text text;
  v_vb_changed boolean := false;
BEGIN
  v_claims_text := NULLIF(current_setting('request.jwt.claims', true), '');
  -- Si no hay request.jwt.claims (migración/consola directa DBA), permitir.
  IF v_claims_text IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_vb_changed :=
      COALESCE(NEW.tercero_vb_aprobado, false) = true
      OR NEW.tercero_vb_fecha IS NOT NULL
      OR NEW.tercero_vb_usuario_id IS NOT NULL
      OR NEW.tercero_vb_usuario_email IS NOT NULL
      OR NEW.tercero_vb_usuario_nombre IS NOT NULL
      OR NEW.tercero_vb_observacion IS NOT NULL
      OR NEW.tercero_vb_codigo IS NOT NULL;
  ELSE
    v_vb_changed :=
      (NEW.tercero_vb_aprobado IS DISTINCT FROM OLD.tercero_vb_aprobado)
      OR (NEW.tercero_vb_fecha IS DISTINCT FROM OLD.tercero_vb_fecha)
      OR (NEW.tercero_vb_usuario_id IS DISTINCT FROM OLD.tercero_vb_usuario_id)
      OR (NEW.tercero_vb_usuario_email IS DISTINCT FROM OLD.tercero_vb_usuario_email)
      OR (NEW.tercero_vb_usuario_nombre IS DISTINCT FROM OLD.tercero_vb_usuario_nombre)
      OR (NEW.tercero_vb_observacion IS DISTINCT FROM OLD.tercero_vb_observacion)
      OR (NEW.tercero_vb_codigo IS DISTINCT FROM OLD.tercero_vb_codigo);
  END IF;

  IF v_vb_changed AND NOT public.is_acarrasco_vb_autorizado() THEN
    RAISE EXCEPTION 'Solo la cuenta de Álvaro Carrasco (acarrasco@aguacol.cl) está autorizada para emitir o modificar el timbre VB° de reparación.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_ot_tercero_vb ON public.orden_trabajo;
CREATE TRIGGER trg_guard_ot_tercero_vb
  BEFORE INSERT OR UPDATE ON public.orden_trabajo
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_guard_ot_tercero_vb();

-- RPC dedicado para estampar o revocar el timbre VB° con generación de código y auditoría
CREATE OR REPLACE FUNCTION public.registrar_vb_ot_tercero(
  p_ot_id uuid,
  p_aprobado boolean DEFAULT true,
  p_observacion text DEFAULT NULL
)
RETURNS public.orden_trabajo
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ot public.orden_trabajo;
  v_now timestamptz := NOW();
  v_codigo_ot text;
  v_vb_codigo text;
  v_obs text;
BEGIN
  IF NOT public.is_acarrasco_vb_autorizado() THEN
    RAISE EXCEPTION 'Solo la cuenta de Álvaro Carrasco (acarrasco@aguacol.cl) está autorizada para emitir o revocar el timbre VB° de reparación.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_ot FROM public.orden_trabajo WHERE id = p_ot_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orden de Trabajo no encontrada.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT COALESCE(v_ot.es_servicio_tercero, false) THEN
    RAISE EXCEPTION 'El timbre VB° de servicio externo solo aplica a Órdenes de Trabajo marcadas como Servicio a Tercero.'
      USING ERRCODE = '22023';
  END IF;

  v_obs := NULLIF(BTRIM(COALESCE(p_observacion, '')), '');
  v_codigo_ot := COALESCE(NULLIF(v_ot.codigo_ot, ''), 'OT-' || LPAD(v_ot.numero_ot::text, 6, '0'));

  IF p_aprobado THEN
    v_vb_codigo := 'VB-' || v_codigo_ot || '-' ||
      TO_CHAR(v_now AT TIME ZONE 'America/Santiago', 'YYYYMMDD') || '-' ||
      UPPER(SUBSTR(MD5(v_ot.id::text || v_now::text), 1, 4));

    UPDATE public.orden_trabajo
    SET
      tercero_vb_aprobado = true,
      tercero_vb_fecha = v_now,
      tercero_vb_usuario_id = '658930a1-e88f-4b8a-9aa5-99ab22cdb663'::uuid,
      tercero_vb_usuario_email = 'acarrasco@aguacol.cl',
      tercero_vb_usuario_nombre = 'Álvaro Carrasco',
      tercero_vb_observacion = v_obs,
      tercero_vb_codigo = v_vb_codigo,
      updated_at = v_now
    WHERE id = p_ot_id
    RETURNING * INTO v_ot;

    INSERT INTO public.orden_trabajo_estado_historial (
      ot_id, estado_anterior, estado_nuevo, fecha_hora, usuario_id, usuario_nombre, comentario
    ) VALUES (
      p_ot_id,
      v_ot.estado,
      v_ot.estado,
      v_now,
      '658930a1-e88f-4b8a-9aa5-99ab22cdb663'::uuid,
      'Álvaro Carrasco',
      'Timbre VB° de reparación emitido (' || v_vb_codigo || ')' || COALESCE(' · Obs: ' || v_obs, '')
    );
  ELSE
    UPDATE public.orden_trabajo
    SET
      tercero_vb_aprobado = false,
      tercero_vb_fecha = NULL,
      tercero_vb_usuario_id = NULL,
      tercero_vb_usuario_email = NULL,
      tercero_vb_usuario_nombre = NULL,
      tercero_vb_observacion = NULL,
      tercero_vb_codigo = NULL,
      updated_at = v_now
    WHERE id = p_ot_id
    RETURNING * INTO v_ot;

    INSERT INTO public.orden_trabajo_estado_historial (
      ot_id, estado_anterior, estado_nuevo, fecha_hora, usuario_id, usuario_nombre, comentario
    ) VALUES (
      p_ot_id,
      v_ot.estado,
      v_ot.estado,
      v_now,
      '658930a1-e88f-4b8a-9aa5-99ab22cdb663'::uuid,
      'Álvaro Carrasco',
      'Timbre VB° de reparación revocado por titular'
    );
  END IF;

  RETURN v_ot;
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_acarrasco_vb_autorizado() TO mant_admin, mant_authenticated, mant_anon;
GRANT EXECUTE ON FUNCTION public.registrar_vb_ot_tercero(uuid, boolean, text) TO mant_admin, mant_authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
