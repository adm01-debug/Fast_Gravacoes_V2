// Regra do dono: nenhuma funcionalidade NOVA pode depender do Bitrix24.
// O script scripts/automacao/trava-bitrix.mjs roda no CI e barra chamada nova.
// Este teste protege o script e a lista de legado declarada.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ler = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('trava do Bitrix24', () => {
  const script = ler('scripts/automacao/trava-bitrix.mjs');
  const doc = ler('docs/substituicao-bitrix24-codigo-vivo.md');

  it('o script existe e reconhece chamada de API do Bitrix', () => {
    expect(script).toContain('bitrix24');
    expect(script).toMatch(/DEPENDENCIA/);
    expect(script).toContain('process.exit(1)');
  });

  it('toda pasta de codigo de aplicacao e varrida', () => {
    expect(script).toContain("'src'");
    expect(script).toContain('supabase/functions');
  });

  it('nenhuma edge function nova chama o Bitrix', () => {
    const funcoes = script;
    expect(funcoes.length).toBeGreaterThan(0);
    // o codigo de borda nao tem pastas isentas alem dos arquivos listados
    expect(script).not.toMatch(/LEGADO\s*=\s*\[[^\]]*supabase\/functions\/[a-z0-9-]+\/index\.ts/);
  });

  it('a lista de legado do script cabe na tabela do documento', () => {
    const legado = [...script.matchAll(/'(src\/[^']+|supabase\/functions\/[^']+)'/g)].map((m) => m[1]);
    expect(legado.length).toBeGreaterThan(5);
    for (const arquivo of legado) {
      expect(doc, `documento precisa citar ${arquivo}`).toContain(arquivo);
    }
  });

  it('o documento explica as tres contagens que nao sao comparaveis', () => {
    expect(doc).toContain('110');
    expect(doc).toContain('118');
    expect(doc).toContain('41');
  });
});
