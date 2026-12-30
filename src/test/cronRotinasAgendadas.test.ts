import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = process.cwd();
const MIGRACOES = join(RAIZ, 'supabase', 'migrations');
const FUNCOES = join(RAIZ, 'supabase', 'functions');

/**
 * Etapa 063 deixou rotinas no ar sem agendamento e a cron-cleanup nunca rodou.
 * Estas garantias impedem que o mesmo volte a acontecer: toda rota que uma
 * migration agenda precisa existir como edge function, e a limpeza diaria
 * precisa estar na lista.
 */
function rotinasAgendadas(): Map<string, string> {
  const encontradas = new Map<string, string>();

  for (const arquivo of readdirSync(MIGRACOES).filter((n) => n.endsWith('.sql'))) {
    const texto = readFileSync(join(MIGRACOES, arquivo), 'utf8');
    if (!texto.includes('cron.schedule')) continue;

    // Cada cron.schedule monta o comando com format(...) concatenando a base
    // com a rota: `url := %L || '/backup-scheduler'` ou `v_base_url,
    // '/cron-cleanup'`. As duas formas aparecem no repositorio.
    const regex = /(%L|v_base_url)\s*(?:\|\||,)\s*'\/([a-z0-9-]+)'/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(texto)) !== null) {
      encontradas.set(m[2], arquivo);
    }
  }

  return encontradas;
}

describe('rotinas agendadas por cron', () => {
  const rotinas = rotinasAgendadas();

  it('encontra as rotinas ja agendadas no repositorio', () => {
    expect(rotinas.size).toBeGreaterThan(0);
  });

  it('toda rota agendada existe como edge function', () => {
    const funcoes = new Set(readdirSync(FUNCOES, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name));

    const faltando = [...rotinas.keys()].filter((rota) => !funcoes.has(rota));

    expect(faltando).toEqual([]);
  });

  it('a limpeza diaria (cron-cleanup) esta agendada', () => {
    expect([...rotinas.keys()]).toContain('cron-cleanup');
  });

  it('o backup diario esta agendado', () => {
    expect([...rotinas.keys()]).toContain('backup-scheduler');
  });
});