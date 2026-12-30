-- AT.47: restaurar OS arquivada era duas chamadas do cliente
-- (src/pages/ArchivedJobsPage.tsx: INSERT em jobs e depois DELETE em
-- archived_jobs). Se o DELETE falhasse, a mesma OS passava a existir nas duas
-- tabelas: a tela de arquivadas continuava mostrando a linha com o botao
-- "Restaurar" e um segundo clique batia no unique de jobs.order_number.
-- Agora as duas escritas acontecem na mesma transacao: qualquer erro desfaz
-- tudo e o historico continua intacto.
--
-- Nada se perde (regra do dono): o arquivo guarda em `children` tudo o que a OS tinha (etapas,
-- remessas, fotos, perdas). Restaurar devolvia so a OS, e o DELETE levava o resto embora. Agora o
-- pacote inteiro vai antes para archived_jobs_restauradas, e as remessas voltam para a tabela delas:
-- sem isso, OS que teve envio batia na chave jobs_shipment_id_fkey e ficava presa no arquivo.

-- jobs ganhou esta coluna em 20261223170000 e o arquivo nao: a data-limite sumia ao arquivar.
-- archive_jobs copia por nome, entao basta a coluna existir.
ALTER TABLE public.archived_jobs ADD COLUMN IF NOT EXISTS dispatch_deadline date;

CREATE TABLE IF NOT EXISTS public.archived_jobs_restauradas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL,
  restaurada_em timestamptz NOT NULL DEFAULT now(),
  restaurada_por uuid,
  pacote jsonb NOT NULL
);
COMMENT ON TABLE public.archived_jobs_restauradas IS
  'Copia inteira da linha de archived_jobs (com children) no momento em que a OS foi restaurada. So cresce.';
CREATE INDEX IF NOT EXISTS idx_archived_jobs_restauradas_job ON public.archived_jobs_restauradas (job_id);
ALTER TABLE public.archived_jobs_restauradas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.archived_jobs_restauradas FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.archived_jobs_restauradas TO authenticated, service_role;
DROP POLICY IF EXISTS "Staff le archived_jobs_restauradas" ON public.archived_jobs_restauradas;
CREATE POLICY "Staff le archived_jobs_restauradas" ON public.archived_jobs_restauradas
  FOR SELECT TO authenticated USING ((SELECT public.is_staff()));

CREATE OR REPLACE FUNCTION public.restaurar_job_arquivado(p_job_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_colunas text;
  v_arq public.archived_jobs%ROWTYPE;
  v_origem uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sessao expirada. Faca login novamente.'
      USING ERRCODE = '28000';
  END IF;

  -- SECURITY DEFINER passa por cima da RLS das duas tabelas, entao repete
  -- aqui as duas exigencias que o caminho antigo atravessava: a policy
  -- "Coordinators and managers can insert jobs" (coordinator/manager/admin) e
  -- a policy "Staff grava archived_jobs" (is_staff()).
  IF NOT (
    public.is_staff()
    AND (
      public.has_role(v_uid, 'coordinator'::public.app_role)
      OR public.has_role(v_uid, 'manager'::public.app_role)
      OR app_private.has_role(v_uid, 'admin'::public.app_role)
    )
  ) THEN
    RAISE EXCEPTION 'Seu perfil nao pode restaurar uma OS arquivada.'
      USING ERRCODE = '42501';
  END IF;

  -- Trava a linha do arquivo: dois cliques simultaneos no botao "Restaurar"
  -- serializam, o segundo encontra a linha ja apagada e sai por "nao
  -- encontrada" em vez de tentar um INSERT duplicado em jobs.
  SELECT * INTO v_arq FROM public.archived_jobs WHERE id = p_job_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'OS arquivada nao encontrada.'
      USING ERRCODE = 'P0002';
  END IF;

  -- validate_job_external_ref_imutavel recusaria no meio, sem dizer o que fazer.
  IF v_arq.external_ref IS NOT NULL AND NOT app_private.has_role(v_uid, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'A OS % veio de outro sistema: so um administrador pode restaurar.', v_arq.order_number
      USING ERRCODE = '42501';
  END IF;

  -- Reposicao: a OS de origem volta antes, senao o vinculo se perderia.
  SELECT j.id INTO v_origem FROM public.jobs j WHERE j.id = v_arq.parent_job_id;
  IF v_origem IS NULL AND EXISTS (SELECT 1 FROM public.archived_jobs o WHERE o.id = v_arq.parent_job_id) THEN
    RAISE EXCEPTION 'A OS % e reposicao da OS %, que tambem esta arquivada. Restaure a OS % antes.',
      v_arq.order_number,
      (SELECT o.order_number FROM public.archived_jobs o WHERE o.id = v_arq.parent_job_id),
      (SELECT o.order_number FROM public.archived_jobs o WHERE o.id = v_arq.parent_job_id)
      USING ERRCODE = '23503';
  END IF;

  -- Colunas em comum, por nome: archived_jobs tem archived_at e children a
  -- mais, e jobs tem priority_rank (coluna gerada, que nao aceita INSERT).
  -- Coluna nova em jobs que ainda nao exista no arquivo fica de fora e o
  -- DEFAULT assume, como acontecia no INSERT montado pelo cliente.
  SELECT string_agg(quote_ident(c.column_name), ', ' ORDER BY c.ordinal_position)
    INTO v_colunas
    FROM information_schema.columns c
   WHERE c.table_schema = 'public'
     AND c.table_name = 'jobs'
     AND c.is_generated = 'NEVER'
     AND c.is_identity = 'NO'
     -- Entram depois: a remessa aponta para a OS e a OS para a remessa; e inserir com a origem
     -- preenchida mandaria de novo o aviso reposicao.criada.
     AND c.column_name NOT IN ('shipment_id', 'parent_job_id')
     AND EXISTS (
       SELECT 1 FROM information_schema.columns a
        WHERE a.table_schema = 'public'
          AND a.table_name = 'archived_jobs'
          AND a.column_name = c.column_name
     );

  EXECUTE format(
    'INSERT INTO public.jobs (%s) SELECT %s FROM public.archived_jobs WHERE id = $1',
    v_colunas, v_colunas
  ) USING p_job_id;

  -- As remessas voltam do pacote. Transportadora ou pessoa que nao existe mais fica em branco aqui e
  -- continua escrita no pacote.
  INSERT INTO public.shipments
  SELECT (jsonb_populate_record(NULL::public.shipments, s || jsonb_build_object(
            'provider_id', (SELECT p.id FROM public.shipping_providers p WHERE p.id = (s->>'provider_id')::uuid),
            'archived_by', (SELECT u.id FROM auth.users u WHERE u.id = (s->>'archived_by')::uuid)))).*
    FROM jsonb_array_elements(COALESCE(v_arq.children->'shipments', '[]'::jsonb)) s
   WHERE s->>'job_id' = p_job_id::text
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.jobs j
     SET parent_job_id = v_origem,
         shipment_id = (SELECT s.id FROM public.shipments s WHERE s.id = v_arq.shipment_id)
   WHERE j.id = p_job_id AND (v_origem IS NOT NULL OR v_arq.shipment_id IS NOT NULL);

  INSERT INTO public.archived_jobs_restauradas (job_id, restaurada_por, pacote)
  VALUES (v_arq.id, v_uid, to_jsonb(v_arq));

  DELETE FROM public.archived_jobs WHERE id = p_job_id;

  RETURN p_job_id;
END;
$$;

COMMENT ON FUNCTION public.restaurar_job_arquivado(uuid) IS
  'AT.47: devolve uma OS de archived_jobs para jobs numa transacao unica (INSERT + DELETE). Sem isto, falha no DELETE deixava a OS nas duas tabelas.';

-- Checagem de papel esta dentro da funcao; anon nao executa.
REVOKE ALL ON FUNCTION public.restaurar_job_arquivado(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.restaurar_job_arquivado(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.restaurar_job_arquivado(uuid) TO authenticated;
