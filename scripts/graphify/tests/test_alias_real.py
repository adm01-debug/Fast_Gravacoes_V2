"""Alias `@/` e barrel sobre arquivos reais do `src`, não sobre um grafo montado à mão."""
from pathlib import Path
import contextlib
import io
import sys
import tempfile
import unittest

from graphify.extract import extract

REPO = Path(__file__).resolve().parents[3]
CONSUMER = 'src/components/shift/CreateHandoverModal.tsx'
BARREL = 'src/features/auth/index.ts'
TARGET = 'src/features/auth/hooks/useAuth.ts'


class AliasBarrelRealTests(unittest.TestCase):
    def test_import_por_alias_atravessa_o_barrel(self):
        # Se o consumidor deixar de importar pelo barrel, troque o trio acima.
        self.assertIn("from '@/features/auth'", (REPO / CONSUMER).read_text(encoding='utf-8'))
        files = [REPO / name for name in (CONSUMER, BARREL, TARGET)]
        with tempfile.TemporaryDirectory(prefix='fast-graphify-alias-') as cache, \
                contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            raw = extract(files, cache_root=Path(cache), root=REPO, max_workers=1)
        node = {item['id']: (item.get('source_file'), item.get('label')) for item in raw['nodes']}
        edges = [(node.get(e['source'], (None,))[0], e['relation'], node.get(e['target'], (None, None)))
                 for e in raw['edges']]
        self.assertIn((CONSUMER, 'imports_from', (BARREL, 'index.ts')), edges)
        self.assertIn((BARREL, 're_exports', (TARGET, 'useAuth.ts')), edges)
        # O símbolo importado chega ao arquivo que o define, não para no barrel.
        self.assertTrue(any(source == CONSUMER and relation == 'imports' and target[0] == TARGET
                            for source, relation, target in edges))


if __name__ == '__main__':
    unittest.main()
