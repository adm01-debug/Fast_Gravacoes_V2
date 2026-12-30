"""Fixtures SQL/PL-pgSQL para o parser que o grafo usa nas migrations."""
from pathlib import Path
import contextlib
import io
import sys
import tempfile
import unittest

from graphify.extract import extract

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from enrich import _sql_history

FIXTURE = """\
CREATE TABLE public.pedidos (id uuid PRIMARY KEY, atualizado_em timestamptz);
CREATE TABLE public.itens (id uuid PRIMARY KEY, pedido_id uuid REFERENCES public.pedidos(id));

CREATE OR REPLACE FUNCTION public.tocar_atualizado_em()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.atualizado_em := now();
  RAISE NOTICE 'CREATE TABLE public.falsa (x int);';
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_pedidos_atualizado BEFORE UPDATE ON public.pedidos
  FOR EACH ROW EXECUTE FUNCTION public.tocar_atualizado_em();

ALTER TABLE public.pedidos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Dono le os pedidos" ON public.pedidos;
CREATE POLICY "Dono le os pedidos" ON public.pedidos FOR SELECT USING (true);

CREATE FUNCTION public.total_pedidos() RETURNS bigint
LANGUAGE sql AS $fn$ SELECT count(*) FROM public.pedidos $fn$;
"""


class SqlParserTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='fast-graphify-sql-')
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve()
        self.migration = self.root / 'supabase/migrations/001_fixture.sql'
        self.migration.parent.mkdir(parents=True)
        self.migration.write_text(FIXTURE, encoding='utf-8')

    def test_tabelas_funcoes_trigger_e_referencias(self):
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            raw = extract([self.migration], cache_root=self.root, root=self.root, max_workers=1)
        label = {item['id']: item['label'] for item in raw['nodes']}
        self.assertTrue({'public.pedidos', 'public.itens', 'public.tocar_atualizado_em()',
                         'public.total_pedidos()', 'trg_pedidos_atualizado'} <= set(label.values()))
        self.assertNotIn('public.falsa', label.values())
        edges = {(label.get(e['source']), e['relation'], label.get(e['target'])) for e in raw['edges']}
        self.assertTrue({('public.itens', 'references', 'public.pedidos'),
                         ('trg_pedidos_atualizado', 'triggers', 'public.pedidos'),
                         ('trg_pedidos_atualizado', 'executes', 'public.tocar_atualizado_em()'),
                         ('public.total_pedidos()', 'reads_from', 'public.pedidos')} <= edges)

    def test_policy_com_nome_entre_aspas(self):
        history = _sql_history(self.root, [self.migration])
        self.assertEqual({item['policy'] for item in history['policies']}, {'"Dono le os pedidos"'})


if __name__ == '__main__':
    unittest.main()
