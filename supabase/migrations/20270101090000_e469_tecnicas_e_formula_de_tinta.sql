-- E469: tecnicas de personalizacao que faltavam no dicionario e campo de
-- formula de tinta na ficha de gravacao.
-- 1) techniques.color ja existe (NOT NULL, padrao '#3b82f6'). Os ids abaixo
--    seguem a convencao das tecnicas existentes (minusculas, sem acento).
--    Cor escolhida entre as ainda nao usadas no dicionario.
-- 2) technical_sheets.ink_formula: formula de tinta da ficha, texto livre
--    opcional (aceita vazio para nao quebrar fichas antigas). Separada de
--    techniques.color e de ink_specifications.
INSERT INTO public.techniques (id, name, short_name, color, setup_time) VALUES
  ('uv-digital',          'UV Digital',          'UV-D', '#A78BFA', 10),
  ('adesivo-resinado',    'Adesivo Resinado',    'RES',  '#FB923C', 15),
  ('filme-de-recorte',    'Filme de Recorte',    'F-REC','#2DD4BF', 10)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.technical_sheets
  ADD COLUMN IF NOT EXISTS ink_formula text;

COMMENT ON COLUMN public.technical_sheets.ink_formula IS
  'Formula de tinta da ficha (E469). Texto livre, opcional; vazio quando nao informada.';
