-- Volta da 20261222131500 (A.9.78 coordenador ve e resolve alerta de KPI).
-- Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- ATENCAO: sem isto o coordenador para de enxergar alerta de KPI e a tela perde o botao de resolver.

BEGIN;

DROP POLICY IF EXISTS "Gestores e coordenadores veem alertas" ON public.kpi_alerts;

DROP POLICY IF EXISTS "Admins can view all alerts" ON public.kpi_alerts;
CREATE POLICY "Admins can view all alerts"
  ON public.kpi_alerts
  FOR SELECT
  TO authenticated
  -- Como esta na main depois da 20260620000001_optimize_rls_select_auth_uid.sql:829
  -- (admin OU manager, so SELECT, com (select auth.uid())).
  USING (public.has_role((select auth.uid()), 'admin') OR public.has_role((select auth.uid()), 'manager'));

-- resolve_kpi_alert ja existia (20261129231500): volta o corpo original, nao some.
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

GRANT EXECUTE ON FUNCTION public.resolve_kpi_alert(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.resolve_kpi_alert(uuid) FROM anon, PUBLIC;

COMMIT;
