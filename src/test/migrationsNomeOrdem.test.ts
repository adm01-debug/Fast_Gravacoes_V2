// A.22b.96 (A0013): o `supabase db push` ordena as migrations pelo prefixo de 14 dígitos e grava esse
// prefixo como versão. Nome fora do padrão é ignorado pela CLI; versão repetida quebra o deploy com
// "duplicate key", e o dry-run não acusa (aconteceu em 26/12/2026 com dois pares na main).
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const arquivos = readdirSync(resolve(process.cwd(), 'supabase/migrations'));

describe('migrations: nome', () => {
  it('todo arquivo segue AAAAMMDDHHMMSS_nome.sql', () => {
    expect(arquivos.length).toBeGreaterThan(0);
    expect(
      arquivos.filter((nome) => !/^\d{14}_[\w-]+\.sql$/.test(nome))
    ).toEqual([]);
  });

  it('nenhuma versão (prefixo de 14 dígitos) se repete', () => {
    const versoes = arquivos.map((nome) => nome.slice(0, 14));
    expect(
      arquivos.filter(
        (_, i) =>
          versoes.indexOf(versoes[i]) !== versoes.lastIndexOf(versoes[i])
      )
    ).toEqual([]);
  });

  it('nenhuma versão se repete', () => {
    const versoes = arquivos.map((nome) => nome.slice(0, 14));
    expect(versoes.filter((v, i) => versoes.indexOf(v) !== i)).toEqual([]);
  });

  it('nenhuma versão se repete', () => {
    const versoes = arquivos.map((nome) => nome.slice(0, 14));
    expect(versoes.filter((v, i) => versoes.indexOf(v) !== i)).toEqual([]);
  });
});
