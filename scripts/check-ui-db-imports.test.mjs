// Testes do ratchet de import do client na UI - `node --test scripts/check-ui-db-imports.test.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decidir, listarViolacoes } from './check-ui-db-imports.mjs';

function fixture(arquivos) {
  const raiz = mkdtempSync(join(tmpdir(), 'ui-db-'));
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    const alvo = join(raiz, caminho);
    mkdirSync(join(alvo, '..'), { recursive: true });
    writeFileSync(alvo, conteudo);
  }
  return { raiz, done: () => rmSync(raiz, { recursive: true, force: true }) };
}

const COM_IMPORT = "import { supabase } from '@/integrations/supabase/client';\nexport const a = supabase;\n";
const SEM_IMPORT = 'export const a = 1;\n';

test('conta componente e pagina que importam o client', () => {
  const f = fixture({
    'src/components/A.tsx': COM_IMPORT,
    'src/pages/B.tsx': COM_IMPORT,
    'src/components/C.tsx': SEM_IMPORT,
  });
  try {
    assert.deepEqual(listarViolacoes(f.raiz), ['src/components/A.tsx', 'src/pages/B.tsx']);
  } finally { f.done(); }
});

test('hook, lib e arquivo de teste ficam fora do escopo', () => {
  const f = fixture({
    'src/hooks/useX.ts': COM_IMPORT,
    'src/lib/x.ts': COM_IMPORT,
    'src/components/A.test.tsx': COM_IMPORT,
    'src/pages/B.spec.tsx': COM_IMPORT,
  });
  try {
    assert.deepEqual(listarViolacoes(f.raiz), []);
  } finally { f.done(); }
});

test('import com aspas duplas ou caminho relativo ao client tambem conta', () => {
  const f = fixture({
    'src/pages/D.tsx': 'import { supabase } from "@/integrations/supabase/client";\n',
  });
  try {
    assert.deepEqual(listarViolacoes(f.raiz), ['src/pages/D.tsx']);
  } finally { f.done(); }
});

test('decidir: aumento reprova, igual passa, reducao passa local e reprova em CI', () => {
  assert.equal(decidir({ total: 49, baseline: 48, ci: false }).ok, false);
  assert.match(decidir({ total: 49, baseline: 48, ci: false }).motivo, /1 novo/);
  assert.equal(decidir({ total: 48, baseline: 48, ci: true }).ok, true);
  assert.equal(decidir({ total: 40, baseline: 48, ci: false }).ok, true);
  assert.equal(decidir({ total: 40, baseline: 48, ci: true }).ok, false);
  assert.equal(decidir({ total: 48, baseline: null, ci: false }).ok, false);
});
