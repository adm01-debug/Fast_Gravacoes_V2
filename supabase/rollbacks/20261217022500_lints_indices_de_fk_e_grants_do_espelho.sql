-- Desfaz 20261217022500_lints_indices_de_fk_e_grants_do_espelho.
--
-- Volta as permissoes das duas tabelas espelho ao que estavam antes (medido em
-- producao em 31/12): authenticated e service_role com arwdDxtm, ou seja
-- SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN.
-- Os 7 indices novos NAO sao desfeitos: indice a mais nao muda comportamento
-- e remove-lo so tornaria a volta mais lenta.
-- Roda sozinho: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
BEGIN;

GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON public.cadastros_espelho TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON public.cadastros_espelho_fontes TO authenticated;

COMMIT;
