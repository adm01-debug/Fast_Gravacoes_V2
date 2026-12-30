"""Classificações e ligações que o enriquecimento acrescenta aos relatórios."""
from pathlib import Path
import sys
import tempfile
import unittest

import networkx as nx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import enrich


class ClassificacaoTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='fast-graphify-classes-')
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)

    def write(self, name, text):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding='utf-8')
        return path

    def test_codigo_morto_por_motivo(self):
        files = {
            'src/lib/solto.ts': 'export const x = 1;\n',
            'src/lib/preguicoso.ts': 'export const x = 1;\n',
            'src/lib/usado.ts': 'export const x = 1;\n',
            'src/lib/usado.test.ts': "import { x } from './usado';\nimport('@/lib/preguicoso');\n",
            'src/barrel/index.ts': "export * from '../lib/usado';\n",
            'src/env.d.ts': 'declare const y: number;\n',
            'scripts/roda.mjs': 'console.log(1);\n',
            'supabase/functions/f/index.ts': 'Deno.serve(() => new Response());\n',
        }
        paths = [self.write(name, text) for name, text in files.items()]
        self.write('package.json', '{"scripts": {"roda": "node scripts/roda.mjs"}}')
        graph = nx.DiGraph()
        report = enrich._dead_code_candidates(self.root, graph, paths)
        categories = {item['file']: (item['category'], item['action']) for item in report['candidates']}
        self.assertEqual(categories, {
            'scripts/roda.mjs': ('ferramenta', 'manter'),
            'src/barrel/index.ts': ('barrel', 'revisar'),
            'src/env.d.ts': ('declaracao', 'manter'),
            'src/lib/preguicoso.ts': ('lazy', 'falso-positivo'),
            'src/lib/solto.ts': ('sem-importador', 'revisar'),
            'src/lib/usado.test.ts': ('teste', 'manter'),
            'src/lib/usado.ts': ('import-nao-resolvido', 'falso-positivo'),
        })
        self.assertEqual(report['excluded_without_importer'], {'deno': 1})

    def test_ciclos_por_tipo_e_alcance(self):
        graph = nx.DiGraph()
        for node, file in [('a', 'src/a.ts'), ('b', 'src/b.ts'), ('f', 'src/c.ts'), ('g', 'src/c.ts')]:
            graph.add_node(node, source_file=file)
        graph.add_edge('a', 'b', relation='imports_from')
        graph.add_edge('b', 'a', relation='re_exports')
        graph.add_edge('f', 'g', relation='calls')
        graph.add_edge('g', 'f', relation='calls')
        report = enrich._cycles(graph)
        self.assertEqual(report['summary'], {'chamada/um-arquivo': 1, 'importacao/entre-arquivos': 1})
        self.assertEqual(len(report['classification']), report['strongly_connected_components'])

    def test_rota_por_constante(self):
        self.write('src/routes/routePaths.ts', "export const ROUTE_PATHS = {\n  newJob: '/new-job',\n} as const;\n")
        self.write('src/routes/AppRoutes.tsx', '<Route path={ROUTE_PATHS.newJob} element={<A />} />\n'
                                               '<Route path="/jobs" element={<B />} />\n')
        self.assertEqual([item['path'] for item in enrich._routes(self.root)], ['/new-job', '/jobs'])

    def test_edge_function_com_cors_logger_e_cron(self):
        self.write('supabase/functions/limpa/index.ts', "import { c } from '../_shared/cors.ts';\nimport './h.ts';\n")
        self.write('supabase/functions/limpa/h.ts', "import { l } from '../_shared/logger.ts';\n")
        self.write('supabase/functions/outra/index.ts', 'Deno.serve(() => new Response());\n')
        migration = self.write('supabase/migrations/001.sql',
                               "-- /outra não é agendada\nSELECT cron.schedule('j', '* * * * *', '/limpa');\n")
        functions, _ = enrich._edge_functions(self.root, [migration])
        flags = {item['name']: (item['cors'], item['logger'], item['cron_migrations']) for item in functions}
        self.assertEqual(flags, {'limpa': (True, True, ['supabase/migrations/001.sql']),
                                 'outra': (False, False, [])})

    def test_subetapas_com_id(self):
        self.write('docs/plano-graphify-50-etapas.md',
                   '### Etapa 3 — Três\n\n1. primeiro.\n2. segundo.\n\nCheckpoint: ok.\n3. fora.\n')
        self.write('docs/plano-mestre-10-10.md',
                   '**Etapa 7 — Sete**\nSubetapas: 1) mapear; 2) validar.\nCheckpoint: ok.\n')
        report = enrich._requirements(self.root)
        self.assertEqual([item['id'] for item in report['stages'][0]['substeps']], ['3.1', '3.2'])
        self.assertEqual([(item['id'], item['text']) for item in report['master_stages'][0]['substeps']],
                         [('7.1', 'mapear'), ('7.2', 'validar')])

    def test_math_random_por_uso(self):
        def category(file, text):
            return enrich._classify_randomness({'file': file, 'text': text})
        self.assertEqual(category('src/a.test.ts', 'Math.random()'), 'teste')
        self.assertEqual(category('src/components/design-system/X.tsx', 'Math.random()'), 'demo')
        self.assertEqual(category('src/a.ts', '* G21: o painel lia Math.random()'), 'comentario')
        self.assertEqual(category('src/a.ts', 'const k = Math.random().toString(36);'), 'identificador')
        self.assertEqual(category('src/a.ts', 'const jitter = d * Math.random();'), 'jitter-ou-amostragem')
        self.assertEqual(category('src/painel.tsx', 'const vendas = Math.random() * 100;'), 'dado-a-revisar')

    def test_acesso_a_dados_e_policies_contra_o_snapshot(self):
        database = {'tables': [{'schema': 'public', 'name': 'jobs', 'rls_enabled': True},
                               {'schema': 'public', 'name': 'solta', 'rls_enabled': False}],
                    'views': [], 'functions': [{'name': 'contar'}], 'storage': [{'name': 'fotos'}],
                    'policies': [{'schema': 'public', 'table': 'jobs', 'name': 'le', 'cmd': 'SELECT'}]}
        access = [{'file': 'src/a.ts', 'line': 1, 'text': "db.from('jobs'); db.rpc('sumiu'); Array.from('ab')"},
                  {'file': 'src/a.ts', 'line': 2, 'text': "db.storage.from('fotos'); db.from('fantasma')"}]
        summary = enrich._link_data_access(access, database)
        self.assertEqual((summary['unknown_tables'], summary['unknown_rpcs']), (['fantasma'], ['sumiu']))
        self.assertEqual(access[0]['targets'], [{'kind': 'table', 'name': 'jobs', 'known': True},
                                                {'kind': 'rpc', 'name': 'sumiu', 'known': False}])
        sql = {'policies': [{'policy': '"antiga"', 'operation': 'CREATE POLICY "antiga" ON public.jobs'}]}
        report = enrich._database_policies(sql, database)
        self.assertEqual(report['rls_disabled'], ['public.solta'])
        self.assertEqual(report['migration_policies_absent_from_snapshot'], ['antiga'])
        without = enrich._link_data_access(access, None)
        self.assertFalse(without['snapshot_available'])
        self.assertIsNone(access[0]['targets'][0]['known'])
        self.assertEqual(enrich._database_policies(sql, None), {'snapshot_available': False})
        self.assertIsNone(enrich._snapshot(self.root))

    def test_import_de_teste_resolvido(self):
        paths = [self.write('src/lib/a.ts', 'export const a = 1;\n'),
                 self.write('src/lib/a.test.ts',
                            "import { a } from './a';\nimport { b } from '@/lib/a';\nimport z from 'zod';\n")]
        imports = enrich._test_contracts(self.root, paths)['tests'][0]['imports']
        self.assertEqual([item['resolved'] for item in imports], ['src/lib/a.ts', 'src/lib/a.ts', None])

    def test_html_da_jornada_escapa_conteudo(self):
        page = enrich._journey_html({'journey': 'auth', 'terms': ['auth'], 'total_nodes': 1,
                                     'nodes': [{'id': '<x>', 'source_file': 'src/a.ts', 'source_location': 'L1'}]},
                                    'limite')
        self.assertIn('&lt;x&gt;', page)
        self.assertNotIn('<x>', page)


if __name__ == '__main__':
    unittest.main()
