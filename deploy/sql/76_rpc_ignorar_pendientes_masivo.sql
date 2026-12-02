-- ============================================================================
-- Migración 75: Acciones masivas para ignorar pendientes y sacar trabajos de bitácora
-- ============================================================================

-- 1. RPC para ignorar múltiples registros pendientes de validación en un solo lote
CREATE OR REPLACE FUNCTION public.ignorar_importaciones_pendientes_masivo(
  p_ids uuid[],
  p_motivo text DEFAULT 'Rutina operativa',
  p_user_id uuid DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_motivo text;
  v_count integer;
BEGIN
  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN json_build_object('ok', false, 'error', 'No se recibieron registros para ignorar.');
  END IF;

  v_motivo := COALESCE(NULLIF(TRIM(p_motivo), ''), 'Rutina operativa');

  UPDATE public.bitacora_importacion_pendiente
  SET
    estado = 'Ignorado',
    motivo_pendiente = 'Ignorado: ' || v_motivo,
    motivo_ignorado = v_motivo,
    resolved_at = now(),
    resolved_by = p_user_id
  WHERE id = ANY(p_ids)
    AND COALESCE(estado, 'Pendiente') <> 'Ignorado';

  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN json_build_object(
    'ok', true,
    'count', v_count,
    'motivo', v_motivo
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.ignorar_importaciones_pendientes_masivo(uuid[], text, uuid)
  TO mant_admin, mant_authenticated;

-- 2. Permitir a administradores sacar/eliminar múltiples trabajos seleccionados de bitacora_mantenimiento
GRANT DELETE ON public.bitacora_mantenimiento TO mant_admin;

CREATE OR REPLACE FUNCTION public.eliminar_bitacora_masivo(
  p_ids uuid[]
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_count integer;
BEGIN
  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN json_build_object('ok', false, 'error', 'No se recibieron registros para eliminar.');
  END IF;

  DELETE FROM public.bitacora_mantenimiento
  WHERE id = ANY(p_ids);

  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN json_build_object(
    'ok', true,
    'count', v_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.eliminar_bitacora_masivo(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.eliminar_bitacora_masivo(uuid[]) TO mant_admin;

-- 3. Recargar esquema en PostgREST
NOTIFY pgrst, 'reload schema';
