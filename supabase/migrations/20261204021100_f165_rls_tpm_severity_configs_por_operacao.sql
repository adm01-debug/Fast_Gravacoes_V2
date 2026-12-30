-- Etapa 165 — BD-08: separa por operação a policy ampla de tpm_severity_configs.
--
-- Antes: "Active roles can manage severity configs" (ALL) deixava qualquer papel ativo
-- reescrever ou apagar as regras de severidade do TPM (que decidem alerta e notificação).
-- Uso (src/features/maintenance/components/TPMSeverityConfigs.tsx):
--   SELECT (:34) leitura das configurações — mantida para papel ativo
--   UPSERT (:58) INSERT + ON CONFLICT UPDATE — precisa das duas policies
--   DELETE (:74) remover configuração
-- Regra: configurar severidade é decisão de supervisão (coordinator/manager/admin).

BEGIN;

CREATE POLICY "Elevated roles can insert severity configs"
  ON public.tpm_severity_configs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Elevated roles can update severity configs"
  ON public.tpm_severity_configs
  FOR UPDATE
  TO authenticated
  USING (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  )
  WITH CHECK (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Elevated roles can delete severity configs"
  ON public.tpm_severity_configs
  FOR DELETE
  TO authenticated
  USING (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Active roles can manage severity configs" ON public.tpm_severity_configs;

COMMIT;