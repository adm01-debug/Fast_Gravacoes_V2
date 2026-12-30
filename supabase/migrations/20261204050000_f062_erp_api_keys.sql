-- Etapa 062 — EDG-04: a API do ERP autenticava por `x-api-key` consultando
-- `erp_api_keys`, tabela que NUNCA existiu em produção. O caminho de chave
-- caía sempre em `return false`: quem tentasse integrar pelo contrato
-- documentado (`docs/operacoes/openapi-edge-functions.yaml`) recebia 401 sem
-- explicação.
--
-- Decisão: criar a tabela (não remover o caminho). A função `erp-api` já está
-- escrita para ela — colunas `id`, `key_hash`, `is_active`, `last_used_at`,
-- gravando SHA-256 da chave (nunca a chave em si) — então a tabela é a peça que
-- faltava. As colunas do plano que o código não lê (`expires_at`, `scopes`)
-- não são criadas: coluna sem leitor é trabalho morto.
--
-- RLS: só `service_role` (que já ignora RLS) e a própria função `erp-api`,
-- que usa a service key. `authenticated` e `anon` sem policy nenhuma = negado
-- por padrão. Grant explícito porque DML padrão do Postgres não é dado a
-- `authenticated` nesta tabela.
--
-- Cadastro de chave: `INSERT INTO public.erp_api_keys (name, key_hash)
-- VALUES ('ERP', encode(sha256('chave-segura'::bytea), 'hex'))` — a função
-- compara o SHA-256 do cabeçalho `x-api-key`.

CREATE TABLE IF NOT EXISTS public.erp_api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);

ALTER TABLE public.erp_api_keys ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public'
       AND tablename = 'erp_api_keys'
       AND policyname = 'Managers and admins can manage API keys'
  ) THEN
    CREATE POLICY "Managers and admins can manage API keys"
      ON public.erp_api_keys
      FOR ALL
      TO authenticated
      USING (
        app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)
        OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)
      )
      WITH CHECK (
        app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)
        OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)
      );
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.erp_api_keys TO authenticated;
    REVOKE ALL ON public.erp_api_keys FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.erp_api_keys TO service_role;
  END IF;
END $$;

COMMENT ON TABLE public.erp_api_keys IS
  'Chaves de API do ERP (edge function erp-api). Guarda somente o SHA-256 da chave (coluna key_hash); a chave original nunca e persistida.';