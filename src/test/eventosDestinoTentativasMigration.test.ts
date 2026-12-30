import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import path from 'path';

// Destino salvo sem informar tentativas nasce com o mesmo padrão da coluna (7). Vale a
// última definição: uma nova cópia do kit com outro padrão reprova aqui.
const PASTA = path.resolve(__dirname, '../../supabase/migrations');
const SQL = readdirSync(PASTA)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(path.join(PASTA, f), 'utf-8').replace(/--.*$/gm, ''))
  .join('\n');

const ultimo = (re: RegExp) => [...SQL.matchAll(re)].at(-1)?.[1];

describe('barramento de eventos: tentativas do destino', () => {
  it('eventos_destino_salvar usa o padrão da coluna', () => {
    const coluna = ultimo(/alter column max_tentativas set default (\d+)/gi);
    const funcao = ultimo(
      /create or replace function public\.eventos_destino_salvar\s*\([^)]*p_max_tentativas int default (\d+)/gi,
    );
    expect(coluna).toBe('7');
    expect(funcao).toBe(coluna);
  });
});
