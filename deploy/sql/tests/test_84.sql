-- Entorno aislado de prueba. No ejecutarlo en el servidor real.
\set ON_ERROR_STOP on
CREATE ROLE mant_anon NOLOGIN;
CREATE ROLE mant_authenticated NOLOGIN;
CREATE ROLE mant_admin NOLOGIN;
CREATE OR REPLACE FUNCTION public.app_uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;
CREATE TABLE public.proveedor(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 rut_identificador text NOT NULL UNIQUE,
 razon_social text NOT NULL,
 contacto text,
 telefono text,
 email text,
 estado text NOT NULL
);
CREATE TABLE public.repuesto (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 codigo text NOT NULL UNIQUE,
 nombre text NOT NULL
);
CREATE TABLE public.repuesto_proveedor (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 repuesto_id uuid NOT NULL REFERENCES public.repuesto(id),
 proveedor_id uuid NOT NULL REFERENCES public.proveedor(id),
 codigo_proveedor text,
 precio numeric,
 moneda text,
 lead_time_dias int,
 es_preferente boolean NOT NULL DEFAULT false,
 UNIQUE (repuesto_id, proveedor_id)
);
GRANT USAGE ON SCHEMA public TO mant_admin, mant_authenticated;
GRANT SELECT ON public.repuesto TO mant_admin, mant_authenticated;
\i deploy/sql/84_proveedores_compras_historicas.sql

INSERT INTO public.proveedor(id,rut_identificador,razon_social,estado)
VALUES ('00000000-0000-4000-8000-000000000001','11111111-1','Proveedor Prueba','Activo');
INSERT INTO public.repuesto(id,codigo,nombre)
VALUES ('00000000-0000-4000-8000-000000000002','REP-PRUEBA','Repuesto Prueba');
SET ROLE mant_admin;
INSERT INTO public.compra_repuesto(proveedor_id,repuesto_id,fecha_compra,cantidad,precio_unitario,moneda)
VALUES ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','2026-11-15',2,15000,'CLP');
-- Una compra retrospectiva debe conservar precio de compra más reciente (NO el último ingresado).
INSERT INTO public.compra_repuesto(proveedor_id,repuesto_id,fecha_compra,cantidad,precio_unitario,moneda)
VALUES ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','2026-11-01',3,12000,'CLP');
DO $$
BEGIN
  IF (SELECT count(*) FROM public.compra_repuesto) <> 2 THEN
    RAISE EXCEPTION 'Faltan compras históricas';
  END IF;
  IF (SELECT count(*) FROM public.repuesto_proveedor) <> 1 THEN
    RAISE EXCEPTION 'Debe existir un vínculo único de proveedor y repuesto';
  END IF;
  IF (SELECT precio FROM public.repuesto_proveedor LIMIT 1) <> 15000 THEN
    RAISE EXCEPTION 'El precio de última compra no se preservó por fecha real';
  END IF;
END;
$$;
RESET ROLE;
SET ROLE mant_authenticated;
SELECT count(*) AS compras_legibles FROM public.compra_repuesto;
DO $$
BEGIN
  BEGIN
    INSERT INTO public.compra_repuesto(proveedor_id,repuesto_id,fecha_compra,cantidad,precio_unitario,moneda)
    VALUES ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','2026-11-30',1,1,'CLP');
    RAISE EXCEPTION 'Usuario visualizador pudo escribir historial';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;
RESET ROLE;
SELECT 'OK - migracion 84 y permisos' AS resultado;
