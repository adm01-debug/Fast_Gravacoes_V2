-- Etapas 091 / 092 / 224 / 225 / 094 / 107 - higiene e endurecimento de RLS, storage e indices.
--
-- 091 (BD-12): seis trilhas de seguranca aceitavam INSERT do cliente, quatro delas
--   tambem com registro sem dono (user_id IS NULL). Nenhum gravador legitimo do
--   cliente existe: `grep -rn "from('security_events')..." src/` so encontra leituras
--   (hooks de admin e telas de consulta). Os gravadores reais sao as edge functions
--   com service role: validate-login-ip, check-login-lockout, security-alert,
--   tpm-notifications e cleanup-security-logs - todas passam por cima da RLS.
--   Acao: remove o INSERT do cliente e recria so a parte de staff, sem o ramo anonimo.
--
-- 092 / 224 / 225 (STO-04): production-photos e technical-documents tinham apenas
--   INSERT e SELECT; sem UPDATE/DELETE nao ha como corrigir nem remover um arquivo
--   enviado por engano. Copia literal das policies de execution-evidence/tpm-evidences.
--   Em technical-documents o DELETE fica so para papel elevado (documento publicado).
--
-- 094 (STO-03): quatro policies de `tpm_signatures`, balde que nao existe.
--
-- 107 (BD-18): tres indices identicos em audit_log sobre (entity_type, entity_id,
--   created_at); dois sem uso registrado (stats.md). Mantem audit_log_entity_idx.
--   Em inventory_items ha tres CHECK com a mesma expressao; mantem stock_non_negative.

BEGIN;

-- ---------------------------------------------------------------------------
-- 091 - trilhas de seguranca: cliente nao escreve mais.
-- ---------------------------------------------------------------------------
DO $mig$
DECLARE
  t text;
  novas text[] := ARRAY[
    'public.security_events',
    'public.login_audit',
    'public.geo_blocking_logs',
    'public.query_telemetry',
    'public.rate_limit_logs',
    'public.tpm_notification_logs'
  ];
BEGIN

  FOREACH t IN ARRAY novas LOOP
    IF to_regclass(t) IS NULL THEN
      RAISE NOTICE 'etapa 091: % nao existe, pulando', t;
      CONTINUE;
    END IF;

    EXECUTE format('DROP POLICY IF EXISTS %I ON %s', 'Users can insert own log entries', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %s', 'Staff can insert own log entries', t);

    -- Staff continua podendo registrar, mas nunca um registro sem dono.
    EXECUTE format(
      'CREATE POLICY %I ON %s FOR INSERT TO authenticated WITH CHECK ('
      'user_id = (SELECT auth.uid()) AND public.has_any_active_role())',
      'Staff can insert own log entries', t
    );
  END LOOP;
END;
$mig$;

-- ---------------------------------------------------------------------------
-- 092 / 224 / 225 - UPDATE e DELETE nos baldes de fotos e documentos.
-- ---------------------------------------------------------------------------
DO $sto$
DECLARE
  par text;
  balde text;
  cmd text;
begin
  FOREACH par IN ARRAY ARRAY['production-photos', 'technical-documents'] LOOP
    CONTINUE WHEN to_regclass('storage.objects') IS NULL;

    FOREACH cmd IN ARRAY ARRAY['UPDATE', 'DELETE'] LOOP
      balde := CASE
        WHEN par = 'production-photos' AND cmd = 'UPDATE' THEN 'Owners and staff can update production-photos'
        WHEN par = 'production-photos' THEN 'Owners and staff can delete production-photos'
        WHEN cmd = 'UPDATE' THEN 'Owners and staff can update technical-documents'
        ELSE 'Owners and staff can delete technical-documents'
      END;
      EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', balde);
      EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', 'Elevated roles can delete technical documents');

      -- Documento tecnico publicado: so papel elevado apaga.
      IF par = 'technical-documents' AND cmd = 'DELETE' THEN
        EXECUTE format(
          'CREATE POLICY %I ON storage.objects FOR DELETE TO authenticated USING ('
          'bucket_id = %L AND (app_private.has_role(auth.uid(), ''coordinator''::app_private.app_role) '
          'OR app_private.has_role(auth.uid(), ''manager''::app_private.app_role)))',
          'Elevated roles can delete technical documents', par
        );
        CONTINUE;
      END IF;

      EXECUTE format(
        'CREATE POLICY %I ON storage.objects FOR %s TO authenticated USING ('
        'bucket_id = %L AND (owner = auth.uid() '
        'OR app_private.has_role(auth.uid(), ''coordinator''::app_private.app_role) '
        'OR app_private.has_role(auth.uid(), ''manager''::app_private.app_role)))',
        balde, cmd, par
      );
    END LOOP;
  END LOOP;
END;
$sto$;

-- ---------------------------------------------------------------------------
-- 094 - balde tpm_signatures nao existe; as policies dele eram ruido.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active roles can upload own tpm signatures" ON storage.objects;
DROP POLICY IF EXISTS "Owner or staff view tpm signatures" ON storage.objects;
DROP POLICY IF EXISTS "Owners and staff can update tpm_signatures" ON storage.objects;
DROP POLICY IF EXISTS "Owners and staff can delete tpm_signatures" ON storage.objects;

-- ---------------------------------------------------------------------------
-- 107 - indices e restricoes duplicados.
-- ---------------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_audit_log_entity;
DROP INDEX IF EXISTS public.idx_audit_log_entity_created;

DO $ix$
DECLARE
  restricao text;
BEGIN
  IF to_regclass('public.inventory_items') IS NULL THEN
    RETURN;
  END IF;
  FOREACH restricao IN ARRAY ARRAY['check_positive_stock', 'inventory_stock_positive', 'stock_non_negative'] LOOP
    CONTINUE WHEN NOT EXISTS (
      SELECT 1 FROM pg_constraint
       WHERE conrelid = 'public.inventory_items'::regclass
         AND conname = restricao
         AND contype = 'c'
    );
    IF restricao <> 'stock_non_negative' THEN
      EXECUTE format('ALTER TABLE public.inventory_items DROP CONSTRAINT %I', restricao);
    END IF;
  END LOOP;
END;
$ix$;

COMMIT;