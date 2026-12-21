-- ============================================================================
-- Migración 95: Timbre Digital de Validación para Envío a Reparación (Tercero)
--               Exclusivo de la cuenta Álvaro Carrasco (acarrasco@aguacol.cl)
--
-- Complementa la Migración 92 (V°B° de recepción de reparación):
--   - Agrega columnas auditables tercero_envio_* en public.orden_trabajo.
--   - Extiende el trigger fn_guard_ot_tercero_vb para proteger tanto tercero_vb_*
--     como tercero_envio_* contra cualquier cuenta distinta de acarrasco@aguacol.cl.
--   - Expone RPC public.registrar_envio_ot_tercero(p_ot_id, p_aprobado, p_observacion).
-- ============================================================================

BEGIN;

ALTER TABLE public.orden_trabajo
  ADD COLUMN IF NOT EXISTS tercero_envio_aprobado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tercero_envio_fecha timestamptz,
  ADD COLUMN IF NOT EXISTS tercero_envio_usuario_id uuid,
  ADD COLUMN IF NOT EXISTS tercero_envio_usuario_email text,
  ADD COLUMN IF NOT EXISTS tercero_envio_usuario_nombre text,
  ADD COLUMN IF NOT EXISTS tercero_envio_observacion text,
  ADD COLUMN IF NOT EXISTS tercero_envio_codigo text;

CREATE INDEX IF NOT EXISTS idx_orden_trabajo_tercero_envio
  ON public.orden_trabajo (tercero_envio_aprobado)
  WHERE es_servicio_tercero = true;

COMMENT ON COLUMN public.orden_trabajo.tercero_envio_aprobado IS 'Timbre digital de autorización/validación de envío a reparación externa (exclusivo acarrasco@aguacol.cl).';
COMMENT ON COLUMN public.orden_trabajo.tercero_envio_fecha IS 'Fecha y hora exacta de emisión del timbre de envío a reparación.';
COMMENT ON COLUMN public.orden_trabajo.tercero_envio_usuario_id IS 'UUID de la cuenta que emitió el timbre de envío.';
COMMENT ON COLUMN public.orden_trabajo.tercero_envio_usuario_email IS 'Correo de la cuenta que emitió el timbre de envío.';
COMMENT ON COLUMN public.orden_trabajo.tercero_envio_usuario_nombre IS 'Nombre visible impreso en el timbre de envío.';
COMMENT ON COLUMN public.orden_trabajo.tercero_envio_observacion IS 'Observación opcional del timbre de envío a reparación.';
COMMENT ON COLUMN public.orden_trabajo.tercero_envio_codigo IS 'Código verificable del timbre de envío (ej. ENV-OT-000122-20261221-A1B2).';

-- Extender trigger de protección para cubrir AMBOS timbres (envío y VB° recepción)
CREATE OR REPLACE FUNCTION public.fn_guard_ot_tercero_vb()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_claims_text text;
  v_protected_changed boolean := false;
BEGIN
  v_claims_text := NULLIF(current_setting('request.jwt.claims', true), '');
  IF v_claims_text IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_protected_changed :=
      COALESCE(NEW.tercero_vb_aprobado, false) = true
      OR NEW.tercero_vb_fecha IS NOT NULL
      OR NEW.tercero_vb_usuario_id IS NOT NULL
      OR NEW.tercero_vb_usuario_email IS NOT NULL
      OR NEW.tercero_vb_usuario_nombre IS NOT NULL
      OR NEW.tercero_vb_observacion IS NOT NULL
      OR NEW.tercero_vb_codigo IS NOT NULL
      OR COALESCE(NEW.tercero_envio_aprobado, false) = true
      OR NEW.tercero_envio_fecha IS NOT NULL
      OR NEW.tercero_envio_usuario_id IS NOT NULL
      OR NEW.tercero_envio_usuario_email IS NOT NULL
      OR NEW.tercero_envio_usuario_nombre IS NOT NULL
      OR NEW.tercero_envio_observacion IS NOT NULL
      OR NEW.tercero_envio_codigo IS NOT NULL;
  ELSE
    v_protected_changed :=
      (NEW.tercero_vb_aprobado IS DISTINCT FROM OLD.tercero_vb_aprobado)
      OR (NEW.tercero_vb_fecha IS DISTINCT FROM OLD.tercero_vb_fecha)
      OR (NEW.tercero_vb_usuario_id IS DISTINCT FROM OLD.tercero_vb_usuario_id)
      OR (NEW.tercero_vb_usuario_email IS DISTINCT FROM OLD.tercero_vb_usuario_email)
      OR (NEW.tercero_vb_usuario_nombre IS DISTINCT FROM OLD.tercero_vb_usuario_nombre)
      OR (NEW.tercero_vb_observacion IS DISTINCT FROM OLD.tercero_vb_observacion)
      OR (NEW.tercero_vb_codigo IS DISTINCT FROM OLD.tercero_vb_codigo)
      OR (NEW.tercero_envio_aprobado IS DISTINCT FROM OLD.tercero_envio_aprobado)
      OR (NEW.tercero_envio_fecha IS DISTINCT FROM OLD.tercero_envio_fecha)
      OR (NEW.tercero_envio_usuario_id IS DISTINCT FROM OLD.tercero_envio_usuario_id)
      OR (NEW.tercero_envio_usuario_email IS DISTINCT FROM OLD.tercero_envio_usuario_email)
      OR (NEW.tercero_envio_usuario_nombre IS DISTINCT FROM OLD.tercero_envio_usuario_nombre)
      OR (NEW.tercero_envio_observacion IS DISTINCT FROM OLD.tercero_envio_observacion)
      OR (NEW.tercero_envio_codigo IS DISTINCT FROM OLD.tercero_envio_codigo);
  END IF;

  IF v_protected_changed AND NOT public.is_acarrasco_vb_autorizado() THEN
    RAISE EXCEPTION 'Solo la cuenta de Álvaro Carrasco (acarrasco@aguacol.cl) está autorizada para emitir o modificar timbres de validación en OT de terceros.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

-- RPC exclusivo para emitir o revocar el timbre de Validación de Envío a Reparación
CREATE OR REPLACE FUNCTION public.registrar_envio_ot_tercero(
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
  v_envio_codigo text;
  v_obs text;
BEGIN
  IF NOT public.is_acarrasco_vb_autorizado() THEN
    RAISE EXCEPTION 'Solo la cuenta de Álvaro Carrasco (acarrasco@aguacol.cl) está autorizada para emitir o revocar el timbre de envío a reparación.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_ot FROM public.orden_trabajo WHERE id = p_ot_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orden de Trabajo no encontrada.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT COALESCE(v_ot.es_servicio_tercero, false) THEN
    RAISE EXCEPTION 'El timbre de envío a reparación solo aplica a Órdenes de Trabajo marcadas como Servicio a Tercero.'
      USING ERRCODE = '22023';
  END IF;

  v_obs := NULLIF(BTRIM(COALESCE(p_observacion, '')), '');
  v_codigo_ot := COALESCE(NULLIF(v_ot.codigo_ot, ''), 'OT-' || LPAD(v_ot.numero_ot::text, 6, '0'));

  IF p_aprobado THEN
    v_envio_codigo := 'ENV-' || v_codigo_ot || '-' ||
      TO_CHAR(v_now AT TIME ZONE 'America/Santiago', 'YYYYMMDD') || '-' ||
      UPPER(SUBSTR(MD5(v_ot.id::text || v_now::text || 'ENVIO'), 1, 4));

    UPDATE public.orden_trabajo
    SET
      tercero_envio_aprobado = true,
      tercero_envio_fecha = v_now,
      tercero_envio_usuario_id = '658930a1-e88f-4b8a-9aa5-99ab22cdb663'::uuid,
      tercero_envio_usuario_email = 'acarrasco@aguacol.cl',
      tercero_envio_usuario_nombre = 'Álvaro Carrasco',
      tercero_envio_observacion = v_obs,
      tercero_envio_codigo = v_envio_codigo,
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
      'Timbre de validación envío a reparación emitido (' || v_envio_codigo || ')' || COALESCE(' · Obs: ' || v_obs, '')
    );
  ELSE
    UPDATE public.orden_trabajo
    SET
      tercero_envio_aprobado = false,
      tercero_envio_fecha = NULL,
      tercero_envio_usuario_id = NULL,
      tercero_envio_usuario_email = NULL,
      tercero_envio_usuario_nombre = NULL,
      tercero_envio_observacion = NULL,
      tercero_envio_codigo = NULL,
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
      'Timbre de validación envío a reparación revocado por titular'
    );
  END IF;

  RETURN v_ot;
END;
$$;

GRANT EXECUTE ON FUNCTION public.registrar_envio_ot_tercero(uuid, boolean, text) TO mant_admin, mant_authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
