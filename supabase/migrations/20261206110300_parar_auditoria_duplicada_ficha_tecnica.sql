-- Para a auditoria duplicada de public.technical_sheets.
--
-- Toda alteracao de ficha tecnica era gravada DUAS vezes, em duas tabelas:
--   tr_audit_technical_sheets -> audit_technical_sheet_changes()
--       -> public.technical_sheet_audit (action/previous_data/new_data/change_summary)
--   tr_log_technical_sheet_changes -> log_technical_sheet_change()
--       -> public.technical_sheet_audit_logs (changes jsonb com old/new)
--
-- Qual sobrevive, com evidencia:
--   * technical_sheet_audit tem 8 colunas (previous_data e new_data separados,
--     mais change_summary); technical_sheet_audit_logs tem 6 e amontoa tudo
--     num unico `changes`.
--   * policy de technical_sheet_audit e `has_any_active_role()`, que a tela
--     consegue ler; a de technical_sheet_audit_logs exige
--     coordinator/manager/admin ou ficha publicada.
--   * a tela de historico da ficha le technical_sheet_audit
--     (src/hooks/technical-sheets/useTechnicalSheetsQueries.ts:215);
--     technical_sheet_audit_logs nao tem tela nenhuma.
-- Logo o gatilho redundante e tr_log_technical_sheet_changes.
--
-- A funcao log_technical_sheet_change() so era usada por esse gatilho e FICA no
-- banco (regra do dono: funcao orfa nao e apagada); so o gatilho redundante cai.
--
-- NAO mexe em public.technical_sheet_audit_logs: as linhas ja gravadas sao
-- historico e apagar a tabela e decisao do dono.

BEGIN;

DROP TRIGGER IF EXISTS tr_log_technical_sheet_changes ON public.technical_sheets;

COMMIT;
