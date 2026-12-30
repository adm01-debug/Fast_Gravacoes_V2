"""Deterministic architecture evidence derived from the selected local corpus.

These reports deliberately complement, rather than replace, Graphify's AST graph.
They use conservative text patterns only to expose review candidates.  They never
claim a runtime path, a live database schema, or a security guarantee.
"""
from collections import Counter, defaultdict
from pathlib import Path
import html
import json
import posixpath
import re
import subprocess

import networkx as nx

# Nomes emitidos pelo graphify 0.9.x: `re_exports` e `dynamic_import` (os antigos
# `reexports`/`dynamic_imports` ficam por compatibilidade). Sem eles, arquivo alcançado
# só por barrel (`export … from`) ou `import()` virava candidato a código morto.
IMPORT_RELATIONS = {'imports_from', 'imports', 're_exports', 'dynamic_import', 'reexports', 'dynamic_imports'}
SNAPSHOT_REF = 'origin/contexto:docs/contexto/supabase/snapshot.json'
TEST_FILE = re.compile(r'(?:\.(?:test|spec|unit)\.[cm]?[jt]sx?$|(?:^|/)(?:tests?|__tests__|e2e)/|(?:^|/)test_\w+\.py$)')


def _write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def _relative(root, path):
    return path.relative_to(root).as_posix()


def _text(path):
    return path.read_text(encoding='utf-8', errors='replace')


def _matches(root, paths, expression, *, limit=5000):
    """Return source locations, capped so an unusual file cannot explode output."""
    pattern = re.compile(expression, re.IGNORECASE)
    found = []
    for path in paths:
        for number, line in enumerate(_text(path).splitlines(), start=1):
            if pattern.search(line):
                found.append({'file': _relative(root, path), 'line': number, 'text': line.strip()[:300]})
                if len(found) >= limit:
                    return found
    return found


def _source_paths(root, files):
    return [path for path in files if path.is_file() and path.resolve().is_relative_to(root.resolve())]


def _snapshot(root):
    """Snapshot de produção publicado na branch `contexto`; None quando o ref não está disponível."""
    try:
        done = subprocess.run(['git', '-C', str(root), 'show', SNAPSHOT_REF],
                              capture_output=True, check=True, timeout=30)
        database = json.loads(done.stdout)['db']
    except (OSError, subprocess.SubprocessError, ValueError, KeyError):
        return None
    return database if {'tables', 'views', 'functions', 'policies'} <= set(database) else None


def _resolve_import(importer, specifier, known):
    """Arquivo do corpus apontado por um import relativo ou `@/`; None para pacote ou fora do corpus."""
    if specifier.startswith('@/'):
        base = 'src/' + specifier[2:]
    elif specifier.startswith('.'):
        base = posixpath.normpath(posixpath.join(posixpath.dirname(importer), specifier))
    else:
        return None
    extensions = ('.ts', '.tsx', '.js', '.jsx', '.mjs')
    options = [base, *(base + ext for ext in extensions), *(f'{base}/index{ext}' for ext in extensions)]
    if base.endswith('.js'):
        options += [base[:-3] + '.ts', base[:-3] + '.tsx']
    return next((option for option in options if option in known), None)


def _routes(root):
    path = root / 'src/routes/AppRoutes.tsx'
    if not path.is_file():
        return []
    constants_file = root / 'src/routes/routePaths.ts'
    constants = dict(re.findall(r'^\s*(\w+):\s*[\'"]([^\'"]+)[\'"]', _text(constants_file), re.M)) \
        if constants_file.is_file() else {}
    entries = []
    for number, line in enumerate(_text(path).splitlines(), start=1):
        match = re.search(r'<Route\s+path=(?:["\']([^"\']+)|\{\s*ROUTE_PATHS\.(\w+)\s*\})', line)
        if match:
            route = match.group(1) or constants.get(match.group(2), f'ROUTE_PATHS.{match.group(2)}')
            entries.append({'path': route, 'file': _relative(root, path), 'line': number,
                            'source': line.strip()[:300]})
    return entries


def _providers(root):
    path = root / 'src/providers/AppProviders.tsx'
    if not path.is_file():
        return []
    providers = []
    for number, line in enumerate(_text(path).splitlines(), start=1):
        for name in re.findall(r'<([A-Z][A-Za-z0-9]*(?:Provider|Context))\b', line):
            providers.append({'name': name, 'file': _relative(root, path), 'line': number})
    return providers


def _edge_functions(root, paths):
    function_root = root / 'supabase/functions'
    functions = []
    scheduled = {}
    for path in paths:
        relative = _relative(root, path)
        if relative.startswith('supabase/migrations/') and path.suffix == '.sql':
            sql = re.sub(r'--[^\n]*', '', _text(path))
            if 'cron.schedule' in sql:
                scheduled[relative] = sql
    if function_root.is_dir():
        for index in sorted(function_root.glob('*/index.ts')):
            if index.parent.name.startswith('_'):
                continue
            content = _text(index)
            sources = '\n'.join(_text(item) for item in sorted(index.parent.rglob('*.ts'))
                                if not item.name.endswith('.test.ts'))
            shared = set(re.findall(r'from\s+[\'"](?:\.\./)+_shared/(cors|logger)(?:\.ts)?[\'"]', sources))
            called = re.compile(rf'/{re.escape(index.parent.name)}(?![\w-])')
            functions.append({
                'name': index.parent.name,
                'entry': _relative(root, index),
                'handler': bool(re.search(r'\b(?:Deno\.serve|serve)\s*\(', content)),
                'auth_guards': sorted(set(re.findall(r'\b(require(?:Auth|Role|Aal2|ElevatedAal2)|getAuthUser)\b', content))),
                'service_role_reference': bool(re.search(r'(service[_-]?role|SUPABASE_SERVICE_ROLE)', content, re.I)),
                'cors': 'cors' in shared,
                'logger': 'logger' in shared,
                'cron_migrations': sorted(name for name, sql in scheduled.items() if called.search(sql)),
            })
    consumers = _matches(root, paths, r"\.functions\.invoke\(\s*(['\"`])[A-Za-z0-9_-]+")
    for item in consumers:
        # Anchored no texto do invoke (não no primeiro entre aspas da linha):
        # um prefixo de variável (ex.: invoke(coisa) ou invoke(`fn`)) vira
        # 'unknown' em vez de crashar ou apontar o nome errado.
        match = re.search(r"\.functions\.invoke\(\s*(['\"`])([A-Za-z0-9_-]+)", item['text'])
        item['function'] = match.group(2) if match else 'unknown'
    return functions, consumers


def _sql_history(root, paths):
    migrations = [p for p in paths if 'supabase/migrations/' in _relative(root, p) and p.suffix == '.sql']
    objects = []
    policies = []
    schedules = []
    for path in migrations:
        relative = _relative(root, path)
        content = _text(path)
        for number, line in enumerate(content.splitlines(), start=1):
            object_match = re.search(r'\b(CREATE|ALTER|DROP)\s+(?:OR\s+REPLACE\s+)?(TABLE|FUNCTION|TYPE|VIEW|INDEX|TRIGGER)\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?([\w.\"]+)', line, re.I)
            if object_match:
                objects.append({'file': relative, 'line': number, 'operation': object_match.group(1).upper(),
                                'kind': object_match.group(2).upper(), 'name': object_match.group(3)})
            policy = re.search(r'\b(?:CREATE|ALTER|DROP)\s+POLICY\s+(?:IF\s+EXISTS\s+)?("[^"]+"|\w+)', line, re.I)
            if policy:
                policies.append({'file': relative, 'line': number, 'operation': line.strip()[:300],
                                 'policy': policy.group(1)})
            if re.search(r'\b(?:cron\.schedule|pg_cron|schedule)\b', line, re.I):
                schedules.append({'file': relative, 'line': number, 'text': line.strip()[:300]})
    return {'migrations': [_relative(root, path) for path in migrations], 'objects': objects,
            'policies': policies, 'schedules': schedules,
            'limitation': 'Histórico de migrations; não representa nem consulta o schema ou as políticas efetivas do banco.'}


def _relation_catalog(raw):
    nodes = {node.get('id') for node in raw.get('nodes', []) if node.get('id')}
    relations = []
    unresolved = []
    groups = defaultdict(list)
    for position, edge in enumerate(raw.get('edges', [])):
        source, target = edge.get('source'), edge.get('target')
        item = {'id': f'raw-{position}', 'source': source, 'target': target,
                'relation': edge.get('relation', 'unknown'), 'confidence': edge.get('confidence', 'EXTRACTED'),
                'source_file': edge.get('source_file')}
        if source in nodes and target in nodes:
            relations.append(item)
            groups[(source, target)].append(item['id'])
        else:
            unresolved.append(item)
    parallel = [{'source': source, 'target': target, 'relations': ids, 'count': len(ids)}
                for (source, target), ids in groups.items() if len(ids) > 1]
    return {'schema_version': 1, 'relations': relations, 'unresolved_relations': unresolved,
            'parallel_groups': parallel,
            'limitation': 'Catálogo bruto preserva relações paralelas; graph.json continua sendo uma projeção DiGraph navegável.'}


def _classify_cycle(graph, component):
    relations = Counter(data.get('relation', 'unknown')
                        for _, _, data in graph.subgraph(component).edges(data=True))
    files = sorted({str(graph.nodes[node].get('source_file', '')) for node in component} - {''})
    if set(relations) <= IMPORT_RELATIONS:
        kind = 'importacao'
    elif set(relations) <= {'calls', 'indirect_call'}:
        kind = 'chamada'
    else:
        kind = 'misto'
    return {'kind': kind, 'scope': 'um-arquivo' if len(files) <= 1 else 'entre-arquivos',
            'test_only': bool(files) and all(TEST_FILE.search(file) for file in files),
            'files': files[:50], 'relations': dict(sorted(relations.items()))}


def _cycles(graph):
    components = [sorted(component) for component in nx.strongly_connected_components(graph) if len(component) > 1]
    samples = []
    for component in components[:100]:
        subgraph = graph.subgraph(component)
        try:
            cycle = nx.find_cycle(subgraph, orientation='original')
        except nx.NetworkXNoCycle:
            continue
        samples.append({'nodes': [edge[0] for edge in cycle], 'edges': len(cycle)})
    classification = [_classify_cycle(graph, component) for component in components]
    summary = Counter(f"{item['kind']}/{item['scope']}" for item in classification)
    return {'strongly_connected_components': len(components), 'components': components[:100],
            'cycle_samples': samples, 'classification': classification[:100], 'summary': dict(sorted(summary.items())),
            'limitation': 'Ciclos são estruturais no grafo estático; não provam recursão ou falha em produção.'}


DEAD_CODE_REASONS = {
    'declaracao': ('manter', 'Declaração de tipos, carregada pelo TypeScript sem import.'),
    'teste': ('manter', 'Arquivo de teste, executado pelo runner sem import.'),
    'lazy': ('falso-positivo', 'Carregado por import() que a AST não ligou ao arquivo.'),
    'import-nao-resolvido': ('falso-positivo', 'Há import apontando para o arquivo que a AST não ligou.'),
    'ferramenta': ('manter', 'Script chamado por nome em package.json, workflow ou outro script.'),
    'barrel': ('revisar', 'Barrel (`export … from`) que ninguém importa.'),
    'sem-importador': ('revisar', 'Nenhuma importação encontrada; confirmar por grep antes de remover.'),
}


def _dead_code_candidates(root, graph, paths):
    texts = {_relative(root, path): _text(path) for path in paths}
    inbound = Counter()
    for source, target, attributes in graph.edges(data=True):
        if attributes.get('relation') not in IMPORT_RELATIONS:
            continue
        target_file = str(graph.nodes[target].get('source_file', ''))
        if target_file:
            inbound[target_file] += 1
    excluded = {
        'entrada-ou-rota': ('src/main.', 'src/App.', 'src/routes/', 'src/pages/', 'src/providers/'),
        'teste': ('src/test/', 'tests/'),
        'deno': ('supabase/functions/',),
        'migration': ('supabase/migrations/',),
    }
    orphans, skipped = [], Counter()
    for file in sorted(texts):
        if inbound[file]:
            continue
        group = next((name for name, prefixes in excluded.items() if file.startswith(prefixes)), None)
        if group:
            skipped[group] += 1
        else:
            orphans.append(file)

    lazy, static = set(), set()
    for importer, text in texts.items():
        for pattern, found in ((r'\bimport\s*\(\s*[\'"]([^\'"\n]+)[\'"]', lazy),
                               (r'(?:\bfrom\s*|\brequire\s*\(\s*|^\s*import\s+|new URL\(\s*)[\'"]([^\'"\n]+)[\'"]', static)):
            for specifier in re.findall(pattern, text, re.M):
                target = _resolve_import(importer, specifier, texts)
                if target and target != importer:
                    found.add(target)
    callers = [root / 'package.json', *(root / '.github/workflows').glob('*.yml')]
    calls = '\n'.join(_text(path) for path in callers if path.is_file())

    def category(file):
        name = posixpath.basename(file)
        if file.endswith('.d.ts'):
            return 'declaracao'
        if TEST_FILE.search(file):
            return 'teste'
        if file in lazy:
            return 'lazy'
        if file in static:
            return 'import-nao-resolvido'
        if file.startswith('scripts/') and (
                name in calls or any(name in text for other, text in texts.items() if other != file)):
            return 'ferramenta'
        if name.startswith('index.') and re.search(r'^export\b[^;]*?\bfrom\b', texts[file], re.M):
            return 'barrel'
        return 'sem-importador'

    candidates = []
    for file in orphans:
        key = category(file)
        action, reason = DEAD_CODE_REASONS[key]
        candidates.append({'file': file, 'category': key, 'action': action, 'reason': reason})
    return {'candidates': candidates,
            'summary': dict(sorted(Counter(item['category'] for item in candidates).items())),
            'excluded_without_importer': dict(sorted(skipped.items())),
            'limitation': 'Candidatos não são autorização para remover: rotas lazy, convenções, Deno e imports dinâmicos podem ser legítimos.'}


def _requirements(root):
    def parse(path, expression):
        if not path.is_file():
            return []
        stages, current = [], None
        for number, line in enumerate(_text(path).splitlines(), start=1):
            stage = re.match(expression, line)
            if stage:
                current = {'stage': int(stage.group(1)), 'title': stage.group(2).strip(),
                           'file': _relative(root, path), 'line': number, 'checkpoint': None,
                           'substeps_detected': 0, 'substeps': []}
                stages.append(current)
            elif current and line.startswith('Checkpoint:'):
                current['checkpoint'] = line.strip()
            elif current and current['checkpoint'] is None:
                # Plano mestre: "Subetapas: 1) …; 2) …". Plano do Graphify: lista numerada.
                if line.startswith('Subetapas:'):
                    items = re.findall(r'(\d+)\)\s*(.+?)(?=;\s*\d+\)|$)', line)
                else:
                    items = re.findall(r'^(\d+)\.\s+(.+)$', line)
                for index, text in items:
                    current['substeps'].append({'id': f"{current['stage']}.{index}", 'line': number,
                                                'text': text.strip().rstrip('.')[:300]})
                current['substeps_detected'] = len(current['substeps'])
        return stages
    graphify = parse(root / 'docs/plano-graphify-50-etapas.md', r'###\s+Etapa\s+(\d+)\s+—\s+(.+)')
    master = parse(root / 'docs/plano-mestre-10-10.md', r'\*\*Etapa\s+(\d+)\s+—\s+(.+?)\*\*')
    return {'stages': graphify, 'master_stages': master,
            'limitation': 'Rastreabilidade documental. IDs/checkpoints são extraídos; vínculo requisito→código→teste→ambiente requer evidência humana explícita.'}


def _journeys(graph):
    """Small, static review views; a match is a starting point, not a runtime path."""
    definitions = {
        'auth': ['auth', 'aal', 'mfa', 'role'],
        'production': ['production', 'machine', 'job'],
        'tpm': ['tpm', 'maintenance'],
        'offline': ['offline', 'sync'],
        'communication': ['notification', 'email', 'push', 'webhook'],
    }
    views = []
    for name, terms in definitions.items():
        matches = []
        for node_id, data in graph.nodes(data=True):
            haystack = f"{node_id} {data.get('label', '')} {data.get('source_file', '')}".lower()
            if any(term in haystack for term in terms):
                matches.append({'id': node_id, 'source_file': data.get('source_file'), 'source_location': data.get('source_location')})
        views.append({'journey': name, 'terms': terms, 'nodes': matches[:250], 'total_nodes': len(matches)})
    return {'views': views,
            'limitation': 'Filtros lexicais para revisão, não jornadas executadas; confirme cada elo em fonte/teste antes de decisão.'}


def _journey_html(view, limitation):
    rows = ''.join(
        '<tr>' + ''.join(f'<td>{html.escape(str(node[key] or ""))}</td>'
                         for key in ('source_file', 'source_location', 'id')) + '</tr>\n'
        for node in sorted(view['nodes'], key=lambda item: (str(item['source_file'] or ''), str(item['id']))))
    title = html.escape(f"Jornada: {view['journey']}")
    return (f'<!doctype html>\n<html lang="pt-BR"><head><meta charset="utf-8"><title>{title}</title>'
            '<style>body{font:14px system-ui;margin:2rem}table{border-collapse:collapse}'
            'td,th{border:1px solid #ccc;padding:4px 8px;text-align:left}</style></head><body>\n'
            f'<h1>{title}</h1>\n<p>{html.escape(limitation)}</p>\n'
            f'<p>Termos: {html.escape(", ".join(view["terms"]))}. Mostrando {len(view["nodes"])} de '
            f'{view["total_nodes"]} nós.</p>\n'
            f'<table><thead><tr><th>Arquivo</th><th>Local</th><th>Nó</th></tr></thead><tbody>\n{rows}'
            '</tbody></table></body></html>\n')


def _test_contracts(root, paths):
    """List direct test imports and schema references without inferring coverage."""
    records = []
    known = {_relative(root, path) for path in paths}
    for path in paths:
        relative = _relative(root, path)
        if not re.search(r'(?:\.(?:test|spec)\.[jt]sx?$|/tests?/)', relative):
            continue
        imports = []
        contracts = []
        for number, line in enumerate(_text(path).splitlines(), start=1):
            source = re.search(r"\bfrom\s+['\"]([^'\"]+)['\"]", line)
            if source:
                imports.append({'line': number, 'module': source.group(1),
                                'resolved': _resolve_import(relative, source.group(1), known)})
            if re.search(r'\b(?:zod|z\.|schema)\b', line, re.I):
                contracts.append({'line': number, 'text': line.strip()[:300]})
        records.append({'file': relative, 'imports': imports, 'contract_mentions': contracts})
    return {'tests': records,
            'limitation': 'Somente imports e referências explícitas. `resolved` aponta o arquivo de import relativo ou `@/` (null: pacote ou fora do perfil). Não calcula cobertura nem prova execução.'}


def _benchmark(root, graph, profile='all'):
    path = root / 'graphify-benchmark.json'
    if not path.is_file():
        return {'questions': [], 'passed': 0, 'total': 0, 'skipped': 0, 'limitation': 'Arquivo de benchmark ausente.'}
    spec = json.loads(path.read_text(encoding='utf-8'))
    haystack = '\n'.join(
        f"{node_id} {node.get('label', '')} {node.get('source_file', '')}"
        for node_id, node in graph.nodes(data=True)
    ).lower()
    results = []
    for question in spec.get('questions', []):
        expected = [term.lower() for term in question.get('expected_terms', [])]
        base = {'id': question.get('id'), 'question': question.get('question'), 'profile': question.get('profile'),
                'expected_terms': expected}
        # Num snapshot de perfil (security/frontend/backend) só valem as perguntas daquele
        # perfil: o corpus não contém o resto e a pergunta falharia sem ser regressão.
        if profile != 'all' and question.get('profile') not in (profile, 'all', None):
            results.append({**base, 'missing_terms': [], 'pass': None, 'skipped': f'pergunta do perfil {question.get("profile")}'})
            continue
        # Pergunta sem termos esperados não verifica nada: reprova em vez de passar por vacuidade.
        missing = [term for term in expected if term not in haystack]
        results.append({**base, 'missing_terms': missing, 'pass': bool(expected) and not missing})
    applicable = [item for item in results if item['pass'] is not None]
    return {'schema_version': 1, 'method': 'Presença de termos esperados no snapshot; não mede precisão humana nem custo real.',
            'profile': profile, 'questions': results, 'passed': sum(item['pass'] for item in applicable),
            'total': len(applicable), 'skipped': len(results) - len(applicable)}


def _link_data_access(access, database):
    """Liga cada .from()/.rpc() às tabelas, views, funções e buckets do snapshot."""
    relations = functions = buckets = set()
    if database:
        relations = {item['name'] for item in database['tables'] + database['views']}
        functions = {item['name'] for item in database['functions']}
        buckets = {item['name'] for item in database.get('storage') or []}
    unknown = {'table': set(), 'rpc': set()}
    for item in access:
        item['targets'] = []
        for owner, operation, name in re.findall(r'(\w*)\.(from|rpc)\(\s*[\'"]([A-Za-z0-9_.-]+)', item['text']):
            if owner in ('Array', 'Buffer'):
                continue
            if operation == 'rpc':
                kind, names = 'rpc', functions
            elif owner == 'storage' or (name in buckets and name not in relations):
                kind, names = 'bucket', buckets
            else:
                kind, names = 'table', relations
            found = name in names if database else None
            item['targets'].append({'kind': kind, 'name': name, 'known': found})
            production = item['file'].startswith(('src/', 'supabase/functions/')) and not TEST_FILE.search(item['file'])
            if found is False and kind in unknown and production:
                unknown[kind].add(name)
    return {'snapshot_available': database is not None,
            'unknown_tables': sorted(unknown['table']), 'unknown_rpcs': sorted(unknown['rpc'])}


def _classify_randomness(item):
    """Para que serve cada Math.random(); só `dado-a-revisar` pede olhar humano."""
    file, text = item['file'], item['text']
    if text.startswith(('//', '*', '/*')):
        return 'comentario'
    if TEST_FILE.search(file):
        return 'teste'
    if re.search(r'design-system|demo', file, re.I):
        return 'demo'
    if re.search(r'simulat', file, re.I):
        return 'simulacao'
    if re.search(r'toString\(36\)|\b(?:id|uuid|filename|sufixo)\b', text, re.I):
        return 'identificador'
    if re.search(r'jitter|delay\)|amostra|sample', text, re.I):
        return 'jitter-ou-amostragem'
    if re.search(r'celebrat|confetti|spinner|skeleton', file, re.I):
        return 'efeito-visual'
    return 'dado-a-revisar'


def _database_policies(sql, database):
    if database is None:
        return {'snapshot_available': False}
    live = defaultdict(list)
    for policy in database['policies']:
        live[f"{policy['schema']}.{policy['table']}"].append(
            {key: policy.get(key) for key in ('name', 'cmd', 'permissive', 'roles')})
    tables = {f"{item['schema']}.{item['name']}": item for item in database['tables']}
    names = {policy['name'] for policy in database['policies']}
    created = {item['policy'].strip('"') for item in sql['policies']
               if re.search(r'\bCREATE\s+POLICY\b', item['operation'], re.I)}
    return {'snapshot_available': True, 'tables': dict(sorted(live.items())),
            'rls_enabled_without_policy': sorted(n for n, t in tables.items() if t.get('rls_enabled') and n not in live),
            'rls_disabled': sorted(n for n, t in tables.items() if not t.get('rls_enabled')),
            'migration_policies_absent_from_snapshot': sorted(created - names)}


def enrich(root, files, raw, graph, stage, profile='all'):
    """Write integrity-preserving, review-oriented artifacts into a staged build."""
    paths = _source_paths(root, files)
    functions, consumers = _edge_functions(root, paths)
    sql = _sql_history(root, paths)
    catalog = _relation_catalog(raw)
    access = _matches(root, paths, r"\.(?:from|rpc)\(\s*['\"][A-Za-z0-9_.-]+")
    simulations = _matches(root, paths, r'\bMath\.random\s*\(')
    for item in simulations:
        item['category'] = _classify_randomness(item)
    database = _snapshot(root)
    access_summary = _link_data_access(access, database)
    notification_hits = _matches(root, paths, r'\b(?:notification|push|email|resend|webhook)\b')
    architecture = {
        'schema_version': 1,
        'routes': _routes(root),
        'provider_order': _providers(root),
        'edge_functions': functions,
        'edge_function_consumers': consumers,
        'data_access_candidates': access,
        'data_access_summary': access_summary,
        'notification_candidates': notification_hits,
        'simulation_candidates': simulations,
        'simulation_summary': dict(sorted(Counter(item['category'] for item in simulations).items())),
        'limitation': 'Mapas estáticos para revisão: chamadas indiretas, variáveis e runtime podem não ser resolvidos.'
    }
    security = {
        'edge_function_guards': [{'name': item['name'], 'entry': item['entry'], 'guards': item['auth_guards'],
                                  'service_role_reference': item['service_role_reference']} for item in functions],
        'migration_policies': sql['policies'],
        'database_policies': _database_policies(sql, database),
        'service_role_mentions': _matches(root, paths, r'(?:service[_-]?role|SUPABASE_SERVICE_ROLE)'),
        'limitation': 'Guard é evidência de código; `database_policies` é o snapshot do ref local `origin/contexto` no momento do build (refaça com --rebuild após fetch), não verificação de privilégio efetivo.'
    }
    overview = {
        'schema_version': 1, 'files': len(paths), 'routes': len(architecture['routes']), 'providers': len(architecture['provider_order']),
        'edge_functions': len(functions), 'edge_function_consumers': len(consumers), 'migration_files': len(sql['migrations']),
        'raw_relations': len(raw.get('edges', [])), 'preserved_relations': len(catalog['relations']),
        'unresolved_relations': len(catalog['unresolved_relations']), 'parallel_relation_groups': len(catalog['parallel_groups']),
        'static_only': True,
    }
    _write(stage / 'architecture.json', architecture)
    _write(stage / 'security-map.json', security)
    _write(stage / 'sql-history.json', sql)
    _write(stage / 'relation-catalog.json', catalog)
    _write(stage / 'cycle-report.json', _cycles(graph))
    _write(stage / 'dead-code-candidates.json', _dead_code_candidates(root, graph, paths))
    _write(stage / 'requirements-traceability.json', _requirements(root))
    journeys = _journeys(graph)
    _write(stage / 'journey-views.json', journeys)
    for view in journeys['views']:
        (stage / f"journey-{view['journey']}.html").write_text(
            _journey_html(view, journeys['limitation']), encoding='utf-8')
    _write(stage / 'test-contract-map.json', _test_contracts(root, paths))
    _write(stage / 'benchmark.json', _benchmark(root, graph, profile))
    _write(stage / 'overview.json', overview)
    return overview
