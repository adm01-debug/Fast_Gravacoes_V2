-- Volta da 20261230130000: restaurar execucao ampla de eventos_publicar nao e feito (nunca existiu).
\set ON_ERROR_STOP on
BEGIN;
-- A 20261230130000 so restringiu a execucao de eventos_publicar ao service_role (a base nunca dava a authenticated/anon).
-- O estado anterior em producao era exatamente este: PUBLIC sem EXECUTE, service_role com EXECUTE.
-- Nada a alterar; arquivo existe para o desfazer ser completo e auditavel.
SELECT 1;
COMMIT;
