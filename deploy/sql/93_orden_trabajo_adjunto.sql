-- ============================================================================
-- Migración 93: Archivos Adjuntos en Órdenes de Trabajo (Servicio a Tercero)
--               Tabla public.orden_trabajo_adjunto para persistir imágenes,
--               PDFs (cotizaciones, planos, informes) y anexos exportables al PDF
--               de la OT.
--
-- Idempotente y no destructiva:
--   - No modifica registros existentes de public.orden_trabajo.
--   - Eliminación en cascada (ON DELETE CASCADE) si se elimina la OT.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.orden_trabajo_adjunto (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ot_id uuid NOT NULL REFERENCES public.orden_trabajo(id) ON DELETE CASCADE,
  nombre_archivo text NOT NULL,
  tipo_mime text NOT NULL DEFAULT 'application/octet-stream',
  tamano_bytes integer NOT NULL DEFAULT 0 CHECK (tamano_bytes >= 0 AND tamano_bytes <= 15728640),
  contenido_base64 text NOT NULL,
  subido_por text,
  created_by uuid DEFAULT public.app_uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orden_trabajo_adjunto_ot_id
  ON public.orden_trabajo_adjunto (ot_id, created_at ASC);

COMMENT ON TABLE public.orden_trabajo_adjunto IS 'Archivos adjuntos (imágenes, PDFs, documentos) asociados a Órdenes de Trabajo para consulta y anexado en exportación PDF.';

ALTER TABLE public.orden_trabajo_adjunto ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON TABLE public.orden_trabajo_adjunto TO mant_admin, mant_authenticated;

DROP POLICY IF EXISTS ot_adjunto_select ON public.orden_trabajo_adjunto;
CREATE POLICY ot_adjunto_select
  ON public.orden_trabajo_adjunto
  FOR SELECT
  TO mant_admin, mant_authenticated
  USING (true);

DROP POLICY IF EXISTS ot_adjunto_insert ON public.orden_trabajo_adjunto;
CREATE POLICY ot_adjunto_insert
  ON public.orden_trabajo_adjunto
  FOR INSERT
  TO mant_admin, mant_authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS ot_adjunto_delete ON public.orden_trabajo_adjunto;
CREATE POLICY ot_adjunto_delete
  ON public.orden_trabajo_adjunto
  FOR DELETE
  TO mant_admin, mant_authenticated
  USING (true);

COMMIT;

NOTIFY pgrst, 'reload schema';
