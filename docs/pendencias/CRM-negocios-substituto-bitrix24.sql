-- NAO APLICAR. Guardado para consulta, fora de supabase/migrations de proposito (27/12/2026).
--
-- Era a migration 20261230140000_crm_negocios_substituto_bitrix24 (#1218). Nunca chegou ao banco:
-- tinha o numero da barramento_kit_eventos_0201 e travaria o deploy com "duplicate key".
--
-- Por que nao entra: o dono dos negocios e o Promo Champions. O Fast nao mantem um segundo cadastro.
-- Alem disso, aqui excluir um negocio apaga o historico dele (ON DELETE CASCADE), e historico nao
-- se apaga. A tela /crm mostra "Em preparacao" ate ler os negocios do Champions.
--
-- O que aproveitar quando a leitura chegar: a ligacao negocio -> O.S. (job_id) e o aviso de mudanca
-- da O.S. na linha do tempo, que deve ir para o Champions pelo barramento, e nao para tabela daqui.

-- Substituicao do Bitrix24: CRM de negocios nativo.
-- O Bitrix24 era o CRM onde os negocios nasciam e viravam OS (order_number BTX-*).
-- Este modulo traz o funil para dentro do sistema: negocios com estagio, historico
-- imutavel de mudancas, conversao em OS (jobs) e espelho das mudancas de status da OS
-- no proprio historico do negocio. As tabelas legadas bitrix24_* sao preservadas
-- (nao ha DROP) para auditoria; nenhuma funcionalidade nova depende delas.

CREATE SEQUENCE IF NOT EXISTS public.crm_negocios_numero_seq;

CREATE TABLE IF NOT EXISTS public.crm_negocios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero text NOT NULL DEFAULT (
    'NEG-' || to_char(now(), 'YYYYMMDD') || '-' ||
    lpad(nextval('public.crm_negocios_numero_seq')::text, 4, '0')
  ),
  titulo text NOT NULL,
  cliente text NOT NULL,
  contato text,
  produto text NOT NULL,
  quantidade integer NOT NULL CHECK (quantidade > 0),
  tecnica_id text REFERENCES public.techniques(id),
  prioridade text NOT NULL DEFAULT 'medium' CHECK (prioridade IN ('low', 'medium', 'high', 'urgent')),
  cor_gravura text,
  data_prevista date,
  duracao_estimada_min integer NOT NULL DEFAULT 60 CHECK (duracao_estimada_min > 0),
  valor_estimado numeric(12, 2) CHECK (valor_estimado IS NULL OR valor_estimado >= 0),
  observacoes text,
  estagio text NOT NULL DEFAULT 'novo' CHECK (estagio IN ('novo', 'qualificado', 'proposta', 'negociacao', 'ganho', 'perdido')),
  motivo_perda text,
  responsavel_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  job_id uuid CONSTRAINT crm_negocios_job_id_fkey REFERENCES public.jobs(id) ON DELETE SET NULL,
  origem text NOT NULL DEFAULT 'nativo' CHECK (origem IN ('nativo', 'importado_bitrix')),
  legado_bitrix_deal_id text CONSTRAINT crm_negocios_legado_bitrix_key UNIQUE,
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  fechado_em timestamptz,
  CONSTRAINT crm_negocios_numero_key UNIQUE (numero)
);

COMMENT ON TABLE public.crm_negocios IS 'CRM nativo: negocios comerciais que antecedem a OS (substitui os deals do Bitrix24).';
COMMENT ON COLUMN public.crm_negocios.estagio IS 'Funil: novo, qualificado, proposta, negociacao, ganho, perdido.';
COMMENT ON COLUMN public.crm_negocios.job_id IS 'OS gerada a partir deste negocio (1 negocio -> 1 OS).';
COMMENT ON COLUMN public.crm_negocios.origem IS 'nativo = criado no sistema; importado_bitrix = backfill de OS legadas BTX-*.';
COMMENT ON COLUMN public.crm_negocios.legado_bitrix_deal_id IS 'Id do deal no Bitrix24 quando o negocio veio do legado; mantido so para rastreabilidade.';

CREATE INDEX IF NOT EXISTS idx_crm_negocios_estagio ON public.crm_negocios (estagio);
CREATE INDEX IF NOT EXISTS idx_crm_negocios_cliente ON public.crm_negocios (cliente);
CREATE INDEX IF NOT EXISTS idx_crm_negocios_job_id ON public.crm_negocios (job_id);
CREATE INDEX IF NOT EXISTS idx_crm_negocios_criado_em ON public.crm_negocios (created_at DESC);

CREATE TABLE IF NOT EXISTS public.crm_negocio_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id uuid NOT NULL CONSTRAINT crm_negocio_historico_negocio_id_fkey REFERENCES public.crm_negocios(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('criacao', 'edicao', 'mudanca_estagio', 'os_gerada', 'atualizacao_os', 'exclusao')),
  estagio_anterior text,
  estagio_novo text,
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  usuario_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.crm_negocio_historico IS 'Linha do tempo do negocio: criacao, mudancas de estagio, OS gerada e mudancas de status da OS.';
CREATE INDEX IF NOT EXISTS idx_crm_negocio_historico_negocio ON public.crm_negocio_historico (negocio_id, criado_em DESC);

-- fechado_em coerente com o estagio + motivo obrigatorio ao marcar perdido.
CREATE OR REPLACE FUNCTION public.crm_negocio_antes_de_salvar()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.estagio IN ('ganho', 'perdido') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.fechado_em := COALESCE(NEW.fechado_em, now());
    ELSIF NEW.estagio IS DISTINCT FROM OLD.estagio OR NEW.fechado_em IS NULL THEN
      NEW.fechado_em := COALESCE(NEW.fechado_em, now());
    END IF;
  ELSE
    NEW.fechado_em := NULL;
  END IF;

  IF NEW.estagio = 'perdido' AND COALESCE(trim(NEW.motivo_perda), '') = '' THEN
    RAISE EXCEPTION 'Informe o motivo da perda para marcar o negocio como perdido.';
  END IF;

  IF NEW.estagio <> 'perdido' THEN
    NEW.motivo_perda := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS crm_negocios_antes_de_salvar ON public.crm_negocios;
CREATE TRIGGER crm_negocios_antes_de_salvar
BEFORE INSERT OR UPDATE ON public.crm_negocios
FOR EACH ROW EXECUTE FUNCTION public.crm_negocio_antes_de_salvar();

-- Historico automatico (roda como definer para gravar mesmo com a RLS de leitura apenas).
CREATE OR REPLACE FUNCTION public.crm_negocio_registrar_historico()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.crm_negocio_historico (negocio_id, tipo, estagio_novo, detalhes, usuario_id)
    VALUES (
      NEW.id, 'criacao', NEW.estagio,
      jsonb_build_object('cliente', NEW.cliente, 'produto', NEW.produto, 'quantidade', NEW.quantidade, 'origem', NEW.origem),
      COALESCE(auth.uid(), NEW.created_by)
    );
    RETURN NEW;
  END IF;

  IF NEW.estagio IS DISTINCT FROM OLD.estagio THEN
    INSERT INTO public.crm_negocio_historico (negocio_id, tipo, estagio_anterior, estagio_novo, detalhes, usuario_id)
    VALUES (
      NEW.id, 'mudanca_estagio', OLD.estagio, NEW.estagio,
      jsonb_build_object('motivo_perda', NEW.motivo_perda),
      auth.uid()
    );
  END IF;

  IF NEW.job_id IS DISTINCT FROM OLD.job_id AND NEW.job_id IS NOT NULL THEN
    INSERT INTO public.crm_negocio_historico (negocio_id, tipo, detalhes, usuario_id)
    VALUES (NEW.id, 'os_gerada', jsonb_build_object('job_id', NEW.job_id), auth.uid());
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS crm_negocios_registrar_historico ON public.crm_negocios;
CREATE TRIGGER crm_negocios_registrar_historico
AFTER INSERT OR UPDATE ON public.crm_negocios
FOR EACH ROW EXECUTE FUNCTION public.crm_negocio_registrar_historico();

-- O que o push para o Bitrix fazia (status da OS -> deal) agora fica no nosso historico:
-- toda mudanca de status de OS vinculada a um negocio e registrada na linha do tempo.
CREATE OR REPLACE FUNCTION public.crm_negocio_espelhar_status_da_os()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_negocio_id uuid;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    SELECT id INTO v_negocio_id FROM public.crm_negocios WHERE job_id = NEW.id LIMIT 1;
    IF v_negocio_id IS NOT NULL THEN
      INSERT INTO public.crm_negocio_historico (negocio_id, tipo, detalhes, usuario_id)
      VALUES (
        v_negocio_id, 'atualizacao_os',
        jsonb_build_object('job_id', NEW.id, 'status_anterior', OLD.status, 'status_novo', NEW.status),
        auth.uid()
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS crm_negocio_espelhar_status_da_os ON public.jobs;
CREATE TRIGGER crm_negocio_espelhar_status_da_os
AFTER UPDATE OF status ON public.jobs
FOR EACH ROW EXECUTE FUNCTION public.crm_negocio_espelhar_status_da_os();

-- updated_at
DROP TRIGGER IF EXISTS update_crm_negocios_updated_at ON public.crm_negocios;
CREATE TRIGGER update_crm_negocios_updated_at
BEFORE UPDATE ON public.crm_negocios
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Backfill: OS legadas criadas pelo Bitrix (order_number BTX-<dealId>) viram
-- negocios ganhos no CRM nativo, vinculados a propria OS. Idempotente.
INSERT INTO public.crm_negocios (
  titulo, cliente, produto, quantidade, tecnica_id, prioridade, cor_gravura,
  data_prevista, duracao_estimada_min, observacoes, estagio, motivo_perda,
  job_id, origem, legado_bitrix_deal_id, created_at, updated_at, fechado_em
)
SELECT
  COALESCE(NULLIF(trim(j.product), ''), j.order_number),
  COALESCE(NULLIF(trim(j.client), ''), 'Cliente legado Bitrix24'),
  COALESCE(NULLIF(trim(j.product), ''), j.order_number),
  GREATEST(COALESCE(j.quantity, 1), 1),
  CASE WHEN EXISTS (SELECT 1 FROM public.techniques t WHERE t.id = j.technique_id)
    THEN j.technique_id ELSE NULL END,
  CASE WHEN j.priority IN ('low', 'medium', 'high', 'urgent') THEN j.priority ELSE 'medium' END,
  j.gravure_color,
  CASE WHEN j.scheduled_date::text ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
    THEN substring(j.scheduled_date::text from 1 for 10)::date ELSE NULL END,
  GREATEST(COALESCE(j.estimated_duration, 60), 1),
  j.notes,
  CASE WHEN j.status = 'cancelled' THEN 'perdido' ELSE 'ganho' END,
  CASE WHEN j.status = 'cancelled'
    THEN COALESCE(NULLIF(trim(j.cancel_reason), ''), 'OS cancelada importada do Bitrix24')
    ELSE NULL END,
  j.id,
  'importado_bitrix',
  substring(j.order_number from 5),
  j.created_at,
  COALESCE(j.updated_at, j.created_at),
  CASE WHEN j.status = 'cancelled' THEN COALESCE(j.updated_at, j.created_at) ELSE j.created_at END
FROM public.jobs j
WHERE j.order_number LIKE 'BTX-%'
  AND NOT EXISTS (
    SELECT 1 FROM public.crm_negocios c
    WHERE c.job_id = j.id
  );

-- Permissoes novas no RBAC (o has_permission le role_permissions).
INSERT INTO public.role_permissions (role, permission, resource, action, is_granted, created_by)
VALUES
  ('admin'::app_role, 'crm:read', 'crm', 'read', true, NULL),
  ('admin'::app_role, 'crm:write', 'crm', 'write', true, NULL),
  ('coordinator'::app_role, 'crm:read', 'crm', 'read', true, NULL),
  ('coordinator'::app_role, 'crm:write', 'crm', 'write', true, NULL),
  ('manager'::app_role, 'crm:read', 'crm', 'read', true, NULL),
  ('manager'::app_role, 'crm:write', 'crm', 'write', true, NULL)
ON CONFLICT DO NOTHING;

-- Grants + RLS
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_negocios TO authenticated;
GRANT SELECT ON public.crm_negocio_historico TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.crm_negocios_numero_seq TO authenticated;
GRANT ALL ON public.crm_negocios TO service_role;
GRANT ALL ON public.crm_negocio_historico TO service_role;
GRANT ALL ON SEQUENCE public.crm_negocios_numero_seq TO service_role;

ALTER TABLE public.crm_negocios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_negocio_historico ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "crm_negocios_leitura" ON public.crm_negocios;
CREATE POLICY "crm_negocios_leitura"
  ON public.crm_negocios FOR SELECT TO authenticated
  USING (public.has_permission('crm:read') OR public.has_permission('jobs:read'));

DROP POLICY IF EXISTS "crm_negocios_criacao" ON public.crm_negocios;
CREATE POLICY "crm_negocios_criacao"
  ON public.crm_negocios FOR INSERT TO authenticated
  WITH CHECK (public.has_permission('crm:write'));

DROP POLICY IF EXISTS "crm_negocios_atualizacao" ON public.crm_negocios;
CREATE POLICY "crm_negocios_atualizacao"
  ON public.crm_negocios FOR UPDATE TO authenticated
  USING (public.has_permission('crm:write'))
  WITH CHECK (public.has_permission('crm:write'));

DROP POLICY IF EXISTS "crm_negocios_exclusao" ON public.crm_negocios;
CREATE POLICY "crm_negocios_exclusao"
  ON public.crm_negocios FOR DELETE TO authenticated
  USING (public.has_permission('crm:write'));

DROP POLICY IF EXISTS "crm_negocio_historico_leitura" ON public.crm_negocio_historico;
CREATE POLICY "crm_negocio_historico_leitura"
  ON public.crm_negocio_historico FOR SELECT TO authenticated
  USING (public.has_permission('crm:read') OR public.has_permission('jobs:read'));
