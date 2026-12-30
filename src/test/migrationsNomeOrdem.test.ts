// A.22b.96 (A0013): o `supabase db push` ordena as migrations pelo prefixo de 14 dígitos e grava esse
// prefixo como versão. Nome fora do padrão é ignorado pela CLI; versão repetida quebra o deploy.
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const arquivos = readdirSync(resolve(process.cwd(), 'supabase/migrations'));

describe('migrations: nome e ordem', () => {
  it('todo arquivo segue AAAAMMDDHHMMSS_nome.sql', () => {
    expect(arquivos.length).toBeGreaterThan(0);
    expect(arquivos.filter((nome) => !/^\d{14}_[\w-]+\.sql$/.test(nome))).toEqual([]);
  });

  it('cada versão aparece uma única vez, então a ordem de aplicação é única', () => {
    const versoes = arquivos.map((nome) => nome.slice(0, 14));
    expect(versoes.filter((versao, i) => versoes.indexOf(versao) !== i)).toEqual([]);
  });
});
