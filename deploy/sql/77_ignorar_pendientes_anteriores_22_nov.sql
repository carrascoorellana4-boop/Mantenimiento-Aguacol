-- ============================================================================
-- Migración 77: Ignorar registros pendientes anteriores a la semana 22-11 al 29-11-2026
-- (Provenientes de la importación previa a la activación del filtro de filas amarillas)
-- ============================================================================

UPDATE public.bitacora_importacion_pendiente
SET
  estado = 'Ignorado',
  motivo_pendiente = 'Ignorado: Trabajo anterior a la semana 22-11 al 29-11',
  motivo_ignorado = 'Trabajo anterior a la semana 22-11 al 29-11',
  resolved_at = now()
WHERE COALESCE(estado, 'Pendiente') = 'Pendiente'
  AND (fecha_hora AT TIME ZONE 'America/Santiago')::date < DATE '2026-11-22';

NOTIFY pgrst, 'reload schema';
