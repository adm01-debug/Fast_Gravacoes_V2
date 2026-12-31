-- DESFAZER de 20261222131500_a9_78_kpi_alerts_coordenador.
-- Devolve a policy, a RPC de resolucao e os grants exatamente como estavam
-- em producao em 31/12/2026 (medidos em pg_get_functiondef).
BEGIN;

DROP POLICY IF EXISTS "Gestores e coordenadores veem alertas" ON public.kpi_alerts;

DO $guarda$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policy p
      JOIN pg_class c ON c.oid = p.polrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = 'kpi_alerts'
       AND p.polname = 'Admins can view all alerts'
  ) THEN
    ALTER POLICY "Admins can view all alerts" ON public.kpi_alerts
      USING (
        app_private.has_role((SELECT auth.uid()), 'admin'::public.app_role)
        OR app_private.has_role((SELECT auth.uid()), 'manager'::public.app_role)
      );
  END IF;
END
$guarda$;

CREATE OR REPLACE FUNCTION public.resolve_kpi_alert(p_alert_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_autorizado boolean;
BEGIN
    SELECT app_private.has_role(auth.uid(), 'admin'::app_role)
        OR app_private.has_role(auth.uid(), 'manager'::app_role)
      INTO v_autorizado;

    IF coalesce(v_autorizado, false) = false THEN
        RAISE EXCEPTION 'sem permissao para resolver alertas de KPI'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.kpi_alerts
       SET is_resolved = true
     WHERE id = p_alert_id
       AND is_resolved IS DISTINCT FROM true;

    RETURN FOUND;
END;
$function$;

REVOKE ALL ON FUNCTION public.resolve_kpi_alert(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_kpi_alert(uuid) TO authenticated, service_role;

COMMIT;