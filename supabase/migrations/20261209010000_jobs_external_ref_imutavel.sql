-- external_ref e a chave de idempotencia da integracao com o Promo Design.
-- A RLS de jobs deixa o operador fazer UPDATE nas linhas das maquinas dele, sem
-- restricao de coluna: ele poderia trocar o external_ref do job e sequestrar a
-- chave de idempotencia (o reenvio do Design passaria a devolver esse job, e um
-- job novo com a mesma chave estouraria o indice unico).
--
-- A RLS nao filtra coluna, entao a defesa fica no trigger. service_role (o
-- erp-api) e auth.role() IS NULL (migrations, psql, cron) continuam podendo
-- gravar o valor; para todo o resto, external_ref so nasce IMUTAVEL.

CREATE OR REPLACE FUNCTION public.validate_job_external_ref_imutavel()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_uid  uuid := auth.uid();
  v_role text := coalesce(auth.role(), '');
  v_admin boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF v_role IN ('service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  v_admin := app_private.has_role(v_uid, 'admin'::app_role);

  IF TG_OP = 'INSERT' THEN
    IF NEW.external_ref IS NOT NULL AND NOT v_admin THEN
      RAISE EXCEPTION 'external_ref e reservado a integracao externa'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.external_ref IS DISTINCT FROM OLD.external_ref AND NOT v_admin THEN
    RAISE EXCEPTION 'external_ref e imutavel (chave de idempotencia da integracao)'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.validate_job_external_ref_imutavel() IS
  'Impede que usuario logado grave ou altere jobs.external_ref; apenas admin e service_role.';

DROP TRIGGER IF EXISTS trg_validate_job_external_ref ON public.jobs;
CREATE TRIGGER trg_validate_job_external_ref
  BEFORE INSERT OR UPDATE ON public.jobs
  FOR EACH ROW EXECUTE FUNCTION public.validate_job_external_ref_imutavel();

REVOKE ALL ON FUNCTION public.validate_job_external_ref_imutavel() FROM PUBLIC;