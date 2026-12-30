#!/usr/bin/env node
// Trava da regra do dono: nenhuma funcionalidade NOVA depende do Bitrix24.
// Falha quando aparece chamada nova a bitrix24.com fora dos arquivos legados listados.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const RAIZ = process.cwd();
const PASTAS = ['src', 'supabase/functions'];
const EXT = /\.(ts|tsx|js|jsx|mjs)$/;
const IGNORAR_DIR = new Set(['node_modules', 'dist', 'build', '.git', 'coverage']);

// Arquivos que PODEM citar o Bitrix (legado declarado em docs/substituicao-bitrix24-codigo-vivo.md)
const LEGADO = [
  'src/components/integrations/IntegrationHub.tsx',
  'src/features/crm/services/crmService.ts',
  'src/features/crm/services/crmService.test.ts',
  'src/pages/CrmPipelinePage.tsx',
  'src/integrations/supabase/types.ts',
  'supabase/functions/_shared/promo-tarefas/contrato.test.ts',
  'supabase/functions/_shared/promo-tarefas/contratos.gerado.ts',
  'src/test/agendarSyncCadastrosMigration.test.ts',
  'src/test/routePathMaps.test.ts',
  'src/test/syncAgendaSemBitrix24Migration.test.ts',
];

// Padrao que denuncia DEPENDENCIA (chamada de rede/API), nao mencao em comentario.
const DEPENDENCIA = /https?:\/\/[^\s'"`]*bitrix24|bitrix24\.(com|ru)|api\.bitrix/i;

function* arquivos(dir) {
  let itens = [];
  try { itens = readdirSync(dir); } catch { return; }
  for (const nome of itens) {
    if (IGNORAR_DIR.has(nome)) continue;
    const p = join(dir, nome);
    const st = statSync(p);
    if (st.isDirectory()) yield* arquivos(p);
    else if (EXT.test(nome)) yield p;
  }
}

const legado = new Set(LEGADO.map((f) => f.split('/').join(sep)));
const achados = [];

for (const pasta of PASTAS) {
  for (const arquivo of arquivos(join(RAIZ, pasta))) {
    const rel = relative(RAIZ, arquivo);
    if (legado.has(rel)) continue;
    const texto = readFileSync(arquivo, 'utf8');
    if (!/bitrix/i.test(texto)) continue;
    const linhas = texto.split('\n');
    linhas.forEach((linha, i) => {
      if (DEPENDENCIA.test(linha)) {
        achados.push(`${rel}:${i + 1}  ${linha.trim().slice(0, 120)}`);
      }
    });
  }
}

if (achados.length > 0) {
  console.error('Trava do Bitrix24: dependencia nova encontrada fora do legado declarado.');
  console.error('Se for intencional, justifique no PR e atualize docs/substituicao-bitrix24-codigo-vivo.md.\n');
  for (const a of achados) console.error('  ' + a);
  process.exit(1);
}

console.log(`Trava do Bitrix24: nenhuma dependencia nova (${LEGADO.length} arquivos legados isentos).`);
