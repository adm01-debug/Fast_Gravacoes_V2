-- ---------------------------------------------------------------------------
-- A tecnica 'tamposec' nao existe em nenhum seed nem migration deste repo: foi
-- criada a mao no banco de producao com name 'Tampografia' e short_name 'TAM',
-- os MESMOS valores da tecnica 'tampografia'. Em public.techniques as duas
-- linhas ficam indistinguiveis no seletor de tecnica do cadastro de OS
-- (NewJobPage.tsx:339 percorre todas as tecnicas), entao o operador escolhe
-- "Tampografia" sem saber qual das duas e.
--
-- Renomear resolve a ambiguidade sem tocar no id: jobs.technique_id tem FK para
-- techniques.id e um job ja usa 'tamposec'. Somente dados, sem DDL.
--
-- O catalogo oficial de personalizacao (Vision360, "Cadastro - Tecnicas -
-- Tipos - Personalizacao.xlsx", 37 tecnicas) so tem 'Tampografia' (TP): nao ha
-- "Tampografia Seca" nem "Flexografia". Por isso nenhuma das duas recebe
-- destino em integration_technique_map do Promo Design.
--
-- Idempotente: o WHERE exige name = 'Tampografia', entao reexecutar nao muda
-- nada depois da primeira aplicacao.
-- ---------------------------------------------------------------------------
UPDATE public.techniques
   SET name = 'Tampografia Seca',
       short_name = 'T-SEC'
 WHERE id = 'tamposec'
   AND name = 'Tampografia';
