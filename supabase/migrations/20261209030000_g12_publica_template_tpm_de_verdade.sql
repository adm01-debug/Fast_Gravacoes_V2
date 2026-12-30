-- G12 -- "Publicar template TPM sempre falha".
--
-- O botao Publicar do TPMNotificationTemplates fazia
--   .upsert({ template_id, ... }, { onConflict: 'template_id' })
-- em public.tpm_notification_templates_published. Duas coisas faltavam:
--
--   1. Nao existia indice unico em template_id. O Postgres responde
--      "there is no unique or exclusion constraint matching the ON CONFLICT
--      specification" (42P10) e a publicacao falhava SEMPRE. O que existia era
--      um CREATE INDEX comum (20260619201917).
--   2. A tabela so tinha policy de SELECT. Mesmo sem o ON CONFLICT, o INSERT do
--      snapshot nao passaria pelo RLS: nenhuma policy de escrita, nenhum GRANT.
--
-- Efeito no negocio: o que o tecnico recebia era sempre a ultima versao publicada
-- por seed, nunca o texto aprovado pelo gestor -- o "rascunho" salvava, o
-- "publicar" dava erro e a fila de notificacao continuava com o texto antigo.
--
-- Esta migration torna o snapshot idempotente por template_id e libera a escrita
-- para quem ja pode editar os templates (coordinator/manager/admin via has_role),
-- que e o mesmo criterio da policy de 20260719130000.

-- 1. um snapshot por template. Antes disso, linhas repetidas do mesmo template
--    (a copia do seed + cada tentativa antiga) passariam a violar o indice;
--    manter a mais recente de cada template_id e descartar o resto.
DELETE FROM public.tpm_notification_templates_published p
  USING public.tpm_notification_templates_published q
 WHERE p.template_id IS NOT NULL
   AND p.template_id = q.template_id
   AND (COALESCE(p.published_at, '-infinity'::timestamptz), p.id)
     < (COALESCE(q.published_at, '-infinity'::timestamptz), q.id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tpm_notification_templates_published_template
  ON public.tpm_notification_templates_published (template_id);

-- 2. escrita no snapshot: mesmo conjunto de papeis que edita o template.
DROP POLICY IF EXISTS "tpm_notification_templates_published_write"
  ON public.tpm_notification_templates_published;

CREATE POLICY "tpm_notification_templates_published_write"
  ON public.tpm_notification_templates_published
  FOR ALL
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'coordinator')
    OR public.has_role(auth.uid(), 'manager')
    OR public.has_role(auth.uid(), 'admin')
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'coordinator')
    OR public.has_role(auth.uid(), 'manager')
    OR public.has_role(auth.uid(), 'admin')
  );

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.tpm_notification_templates_published TO authenticated;

COMMENT ON INDEX public.uq_tpm_notification_templates_published_template IS
  'G12: suporta o ON CONFLICT (template_id) da publicacao de template TPM.';
