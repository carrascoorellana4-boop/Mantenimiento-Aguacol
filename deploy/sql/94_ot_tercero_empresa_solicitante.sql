-- ============================================================================
-- Migración 94: Empresa solicitante (Razón Social y RUT) en OT de Terceros
--
-- Permite identificar formalmente la sociedad solicitante (ej. Plásticos:
-- "Industria elaboradora de objeto de plásticos y similares AGUACOL LIMITADA",
-- RUT 76.155.566-9) en la OT y su documento PDF de respaldo.
-- ============================================================================

BEGIN;

ALTER TABLE public.orden_trabajo
  ADD COLUMN IF NOT EXISTS tercero_solicitante_empresa text,
  ADD COLUMN IF NOT EXISTS tercero_solicitante_rut text;

COMMENT ON COLUMN public.orden_trabajo.tercero_solicitante_empresa IS 'Razón social de la empresa solicitante AGUACOL para el documento de servicio a tercero.';
COMMENT ON COLUMN public.orden_trabajo.tercero_solicitante_rut IS 'RUT de la empresa solicitante AGUACOL para el documento de servicio a tercero.';

COMMIT;

NOTIFY pgrst, 'reload schema';
