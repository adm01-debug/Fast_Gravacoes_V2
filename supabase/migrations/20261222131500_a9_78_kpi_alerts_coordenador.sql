-- A.9.78 — o coordenador abre /kpis e via a lista de alertas vazia.
--
-- A rota /kpis libera `coordinator` e `manager` (AppRoutes.tsx:223), mas a policy
-- de SELECT em `kpi_alerts` (20260516174623_...sql:17) só liberava admin e
-- manager: para o coordenador o RLS devolvia zero linhas, indistinguível de
-- "nenhum alerta".
--
-- O coordenador responde pelo turno e é quem enxerga os alertas de limiar no
-- painel (PersistedKPIAlerts), então passa a ler e a resolver os alertas.
-- `operator` continua sem acesso.
--
-- Idempotente e sem DROP desnecessario: a policy existente passa a incluir o
-- coordenador e continua valendo nas execucoes seguintes; se ela nao existir
-- (banco fora da linha do tempo), a policy nova e criada.
--
-- A expressao usa `app_private.has_role` com cast explicito porque
-- 20260620000001_optimize_rls_select_auth_uid.sql:829 deixou a policy com
-- `public.has_role(..., 'admin'|'manager')` sem qualificar o enum, e
-- 20261127120000_isolate_public_has_role.sql revogou aquela funcao do schema
-- exposto para authenticated: sem este ALTER, o coordenador (e qualquer usuario
-- do painel) depende de uma funcao que o papel authenticated nao executa.

DO $$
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
        OR app_private.has_role((SELECT auth.uid()), 'coordinator'::public.app_role)
      );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
      JOIN pg_class c ON c.oid = p.polrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = 'kpi_alerts'
       AND p.polname IN ('Admins can view all alerts', 'Gestores e coordenadores veem alertas')
  ) THEN
    CREATE POLICY "Gestores e coordenadores veem alertas"
    ON public.kpi_alerts
    FOR SELECT
    TO authenticated
    USING (
      app_private.has_role((SELECT auth.uid()), 'admin'::public.app_role)
      OR app_private.has_role((SELECT auth.uid()), 'manager'::public.app_role)
      OR app_private.has_role((SELECT auth.uid()), 'coordinator'::public.app_role)
    );
  END IF;
END
$$;

-- A RPC de resolução exigia admin/manager (20261129231500_...sql); o
-- coordenador vê o alerta, então precisa poder encerrá-lo.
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
        OR app_private.has_role(auth.uid(), 'coordinator'::app_role)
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
