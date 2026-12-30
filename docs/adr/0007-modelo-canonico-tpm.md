# ADR 0007 — Modelo canônico do TPM: `maintenance_records` é a execução

- **Status:** aceito (registra o que já está em produção) — 2026-12-25
- **Contexto:** existiam dois candidatos a "execução de manutenção": `maintenance_records` e
  `tpm_executions`. As tabelas filhas chegaram a apontar para uma enquanto a tela gravava na outra
  (`20261001143400_realign_tpm_execution_fks.sql`), e havia leitura com fallback entre as duas.
- **Decisão:**
  1. Plano: `maintenance_schedules` (periodicidade e próxima data); avisos em `maintenance_alerts`.
  2. Execução: **`maintenance_records`**, a única que o app grava. Ciclo de `status`:
     `in_progress` → `completed` → `approved`; `completed` pode virar `correction_requested`, que o
     técnico reabre para `in_progress`; `cancelled` é o cancelamento.
  3. Filhas (`tpm_execution_*`, `tpm_parameter_alerts`) usam `execution_id` = `maintenance_records.id`;
     as respostas do checklist usam `maintenance_item_responses.record_id`.
  4. Concluir e aprovar passam pelas RPCs `complete_maintenance_record` e `approve_maintenance_record`,
     que fazem tudo numa transação; o aprovador vem de `auth.uid()` e não pode ser quem executou.
     O checklist de qualidade é gravado em `maintenance_records.quality_responses`.
  5. `tpm_executions` é **cópia congelada** da execução aprovada, com o mesmo `id`, escrita só pelo
     gatilho `trg_freeze_tpm_execution_on_approval`
     (`20261209120000_tpm_executions_congela_execucao_aprovada.sql`). O app só a lê
     (`useTPMFrozenExecution`); `quality_responses` vai para `quality_checklist_results`.
- **Consequências:**
  - Relatório, alerta ou função nova lê `maintenance_records`; `tpm_executions` não serve para
    execução em andamento e não recebe `INSERT`/`UPDATE` do app.
  - O gatilho engole a própria falha (só `RAISE WARNING`) para não bloquear a aprovação: uma execução
    aprovada pode ficar sem cópia congelada, e quem lê a cópia precisa tratar `null`.
  - A cópia usa `ON CONFLICT DO NOTHING`: não é atualizada depois de criada.
