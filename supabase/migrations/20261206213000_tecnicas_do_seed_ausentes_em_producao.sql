-- ---------------------------------------------------------------------------
-- Tecnicas do seed original (20251212212803_e2782029-...sql:80-96) que nunca
-- chegaram ao banco de producao. O Promo Design (PR #261) passa a mandar estes
-- ids no evento os.closed; sem a linha aqui o job nao nasce (FK
-- jobs.technique_id -> techniques.id).
--
-- Valores copiados sem alteracao do seed (id, name, short_name, color,
-- setup_time). ON CONFLICT DO NOTHING: tecnica que ja existir, inclusive com
-- ajuste local feito pela operacao, nao e sobrescrita. Idempotente.
-- Somente dados: sem tabela, coluna ou funcao nova (RLS/policies de
-- public.techniques continuam as vigentes).
-- ---------------------------------------------------------------------------
INSERT INTO public.techniques (id, name, short_name, color, setup_time) VALUES
  ('silk-textile',        'Silk Têxtil',               'SLK-T',  '#10B981', 20),
  ('silk-vinyl-flat',     'Silk Vinílico/UV Plano',    'SLK-VP', '#F59E0B', 20),
  ('silk-vinyl-rotative', 'Silk Vinílico/UV Rotativo', 'SLK-VR', '#EF4444', 20),
  ('silk-decal',          'Silk Decalque',             'SLK-D',  '#8B5CF6', 20),
  ('fiber-laser',         'Fiber Laser',               'F-LAS',  '#06B6D4', 5),
  ('laser-co2',           'Laser CO2',                 'CO2',    '#EC4899', 5),
  ('laser-uv',            'Laser UV',                  'UV',     '#84CC16', 5),
  ('thermal-press',       'Prensa Térmica',            'P-TER',  '#A855F7', 10),
  ('sublimation-mug',     'Sublimação Caneca',         'SUBL',   '#14B8A6', 10),
  ('decal-oven',          'Decalque Forno',            'D-FOR',  '#FB7185', 15),
  ('dtf-uv-application',  'Aplicação DTF-UV',          'DTF-A',  '#38BDF8', 10)
ON CONFLICT (id) DO NOTHING;
