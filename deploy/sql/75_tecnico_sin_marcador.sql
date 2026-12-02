-- OT sin técnico: se guarda NULL en lugar del texto 'Sin asignar'.
-- Se hace en el trigger de escritura para cubrir cualquier camino de inserción (funciones RPC, API directa, importaciones).
BEGIN;
ALTER TABLE public.orden_trabajo DISABLE TRIGGER trg_orden_trabajo_before_write;
UPDATE public.orden_trabajo SET tecnico = NULL WHERE btrim(tecnico) ~* '^(sin asignar|por asignar)$';
ALTER TABLE public.orden_trabajo ENABLE TRIGGER trg_orden_trabajo_before_write;

CREATE OR REPLACE FUNCTION public.trg_fn_orden_trabajo_before_write()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at := now();

    -- "Sin asignar" es un marcador de pantalla, no un técnico: se guarda NULL (la interfaz muestra "Sin asignar" al leer)
    IF NEW.tecnico IS NOT NULL AND btrim(NEW.tecnico) ~* '^(sin asignar|por asignar)$' THEN
        NEW.tecnico := NULL;
    END IF;

    -- Generación automática de codigo_ot si no viene provisto
    IF NEW.codigo_ot IS NULL OR btrim(NEW.codigo_ot) = '' THEN
        IF NEW.numero_ot IS NOT NULL THEN
            NEW.codigo_ot := 'OT-' || lpad(NEW.numero_ot::text, 6, '0');
        END IF;
    END IF;

    -- Regla: Al pasar a En curso, sellar fecha de inicio si estaba vacía
    IF NEW.estado = 'En curso' THEN
        IF NEW.fecha_inicio IS NULL THEN
            NEW.fecha_inicio := now();
        END IF;
        IF NEW.fecha_hora_inicio_trabajo IS NULL THEN
            NEW.fecha_hora_inicio_trabajo := NEW.fecha_inicio;
        END IF;
    END IF;

    -- Regla: No permitir Finalizada sin solucion_definitiva
    IF NEW.estado = 'Finalizada' THEN
        IF NEW.solucion_definitiva IS NULL OR btrim(NEW.solucion_definitiva) = '' THEN
            RAISE EXCEPTION 'No es posible finalizar la OT sin registrar una solución definitiva.';
        END IF;
        IF NEW.fecha_finalizacion IS NULL THEN
            NEW.fecha_finalizacion := now();
        END IF;
        IF NEW.fecha_hora_fin_trabajo IS NULL THEN
            NEW.fecha_hora_fin_trabajo := NEW.fecha_finalizacion;
        END IF;
    END IF;

    -- Regla: Si se reabre (Finalizada -> En curso) o vuelve a Pendiente, limpiar fecha_finalizacion y fecha_hora_fin_trabajo
    IF TG_OP = 'UPDATE' AND OLD.estado = 'Finalizada' AND NEW.estado <> 'Finalizada' THEN
        NEW.fecha_finalizacion := NULL;
        NEW.fecha_hora_fin_trabajo := NULL;
    END IF;

    -- Regla: En curso -> Pendiente conserva fecha_inicio histórica
    IF TG_OP = 'UPDATE' AND OLD.fecha_inicio IS NOT NULL AND NEW.fecha_inicio IS NULL THEN
        NEW.fecha_inicio := OLD.fecha_inicio;
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.fecha_hora_inicio_trabajo IS NOT NULL AND NEW.fecha_hora_inicio_trabajo IS NULL THEN
        NEW.fecha_hora_inicio_trabajo := OLD.fecha_hora_inicio_trabajo;
    END IF;

    RETURN NEW;
END;
$function$;

COMMIT;
