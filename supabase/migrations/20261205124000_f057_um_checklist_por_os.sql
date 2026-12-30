-- F057 -- um checklist de pre-producao por OS, e rascunho nao libera producao.
--
-- Causa: o botao "Salvar Parcial" gravava a linha com completed_at nulo e a
-- tela chamava onComplete de qualquer jeito, entao o modal liberava a OS para
-- producao com os quatro itens desmarcados -- o checklist obrigatorio existia
-- so de enfeite. Corrigido no componente (PreProductionChecklist.tsx).
--
-- Falta o que o banco precisa garantir para a correcao funcionar:
--   * jobs/pre_production_checklists nao tem unicidade em job_id (so um
--     indice comum), entao concluir um rascunho criava SEGUNDA linha em vez de
--     atualizar -- a tela passaria a mostrar "concluido" mas o rascunho
--     antigo ficaria para tras;
--   * a tela passou a fazer upsert por job_id, que precisa do indice unico.
--
-- Duplicatas antigas: mantem a linha mais completa (a concluida vence a
-- rascunho; entre iguais, a que marcou mais itens; depois a mais nova) e apaga
-- as demais. Nenhuma OS fica sem checklist.

BEGIN;

WITH ranqueado AS (
  SELECT id,
         row_number() OVER (
           PARTITION BY job_id
           ORDER BY (completed_at IS NOT NULL) DESC,
                    (material_verified::int + color_verified::int
                     + machine_clean::int + tools_ready::int) DESC,
                    created_at DESC,
                    id DESC
         ) AS posicao
    FROM public.pre_production_checklists
), removidas AS (
  DELETE FROM public.pre_production_checklists c
   USING ranqueado r
   WHERE c.id = r.id AND r.posicao > 1
  RETURNING 1
)
SELECT count(*) AS duplicatas_removidas FROM removidas;

CREATE UNIQUE INDEX IF NOT EXISTS uq_pre_production_checklists_job
  ON public.pre_production_checklists (job_id);

COMMENT ON INDEX public.uq_pre_production_checklists_job IS
  'F057: um checklist por OS. A tela faz upsert por job_id (rascunho -> concluido na mesma linha).';

COMMIT;
