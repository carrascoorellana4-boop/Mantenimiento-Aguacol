-- ============================================================================
-- Migración 105: Las OT de Servicio a Tercero NO suman tiempo ni detenciones KPI
--   1. Trigger en public.orden_trabajo: fuerza tiempo_detencion_minutos = NULL
--      y kpi_validado = false en toda OT marcada como es_servicio_tercero = true.
--   2. Actualiza RPC public.validar_tiempo_detencion_ot para bloquear cualquier
--      imputación de horas a registro_disponibilidad desde una OT de tercero.
--   3. Limpia cualquier tiempo residual en OTs de tercero existentes (idempotente).
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.fn_ot_tercero_sin_tiempo()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF COALESCE(NEW.es_servicio_tercero, false) = true THEN
    NEW.tiempo_detencion_minutos := NULL;
    NEW.kpi_validado := false;
    NEW.kpi_horas_aprobadas := 0;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ot_tercero_sin_tiempo ON public.orden_trabajo;
CREATE TRIGGER trg_ot_tercero_sin_tiempo
  BEFORE INSERT OR UPDATE ON public.orden_trabajo
  FOR EACH ROW EXECUTE FUNCTION public.fn_ot_tercero_sin_tiempo();

-- Limpiar cualquier tiempo o registro KPI residual de OTs de servicio a tercero
DELETE FROM public.registro_disponibilidad rd
USING public.orden_trabajo ot
WHERE ot.es_servicio_tercero = true
  AND ot.kpi_registro_id IS NOT NULL
  AND rd.id = ot.kpi_registro_id;

UPDATE public.orden_trabajo
SET
  tiempo_detencion_minutos = NULL,
  kpi_validado = false,
  kpi_horas_aprobadas = 0,
  kpi_registro_id = NULL
WHERE es_servicio_tercero = true
  AND (tiempo_detencion_minutos IS NOT NULL OR kpi_validado = true OR kpi_registro_id IS NOT NULL);

-- Blindar el RPC de validación KPI para rechazar siempre OTs de servicio a tercero
CREATE OR REPLACE FUNCTION public.validar_tiempo_detencion_ot(
  p_ot_id uuid,
  p_horas numeric,
  p_usuario text DEFAULT 'Administrador'
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ot record;
  v_eq record;
  v_reg_id uuid;
  v_codigo text;
  v_nombre text;
  v_area text;
  v_fecha date;
  v_horas numeric;
BEGIN
  SELECT * INTO v_ot
  FROM public.orden_trabajo
  WHERE id = p_ot_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('ok', false, 'error', 'Orden de trabajo no encontrada');
  END IF;

  IF COALESCE(v_ot.es_servicio_tercero, false) = true THEN
    RETURN json_build_object('ok', false, 'error', 'Las OT de Servicio a Tercero no suman tiempo de detención ni horas en KPI.');
  END IF;

  IF v_ot.equipo_id IS NOT NULL THEN
    SELECT * INTO v_eq
    FROM public.equipo
    WHERE id = v_ot.equipo_id;
  END IF;

  v_horas := ROUND(COALESCE(p_horas, (COALESCE(v_ot.tiempo_detencion_minutos, 0)::numeric / 60.0)), 2);
  v_fecha := COALESCE(v_ot.fecha_reporte::date, CURRENT_DATE);
  v_codigo := COALESCE(v_eq.codigo, 'EQ-PLANTA');
  v_nombre := COALESCE(v_eq.nombre, v_ot.equipo_solicitado, 'Equipo en planta');
  v_area := COALESCE(v_eq.area, v_ot.area, 'Producción');

  IF v_ot.kpi_registro_id IS NOT NULL THEN
    DELETE FROM public.registro_disponibilidad WHERE id = v_ot.kpi_registro_id;
  END IF;

  INSERT INTO public.registro_disponibilidad (
    id,
    fecha,
    equipo_id,
    codigo_equipo,
    nombre_equipo,
    area,
    linea,
    horas_disponibles,
    horas_mantencion,
    horas_efectivas_mantenimiento,
    turnos_produccion,
    turnos_mantencion,
    tipo_detencion,
    motivo,
    turno,
    observaciones,
    origen_importacion,
    registrado_por,
    cobertura
  ) VALUES (
    gen_random_uuid(),
    v_fecha,
    v_ot.equipo_id,
    v_codigo,
    v_nombre,
    v_area,
    NULL,
    0,
    v_horas,
    v_horas,
    0,
    ROUND(v_horas / 8.0, 2),
    'Falla / Mantenimiento Correctivo (OT)',
    COALESCE(v_ot.codigo_ot, 'OT-' || v_ot.numero_ot) || ': ' || COALESCE(v_ot.trabajo, 'Detención validada'),
    'Turno mantenimiento',
    'Validado por ' || COALESCE(p_usuario, 'Administrador') || '. Tiempo reportado: ' || COALESCE(v_ot.tiempo_detencion_minutos, 0) || ' min.',
    'Validación ' || COALESCE(v_ot.codigo_ot, 'OT-' || v_ot.numero_ot),
    COALESCE(p_usuario, 'Administrador'),
    'Validada'
  )
  RETURNING id INTO v_reg_id;

  UPDATE public.orden_trabajo
  SET
    kpi_validado = true,
    kpi_omitido = false,
    kpi_validado_el = NOW(),
    kpi_validado_por = COALESCE(p_usuario, 'Administrador'),
    kpi_horas_aprobadas = v_horas,
    kpi_registro_id = v_reg_id
  WHERE id = p_ot_id;

  RETURN json_build_object(
    'ok', true,
    'ot_id', p_ot_id,
    'registro_id', v_reg_id,
    'horas', v_horas
  );
END;
$$;

COMMIT;

NOTIFY pgrst, 'reload schema';
