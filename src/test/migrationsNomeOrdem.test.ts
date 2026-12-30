// A.22b.96 (A0013): o `supabase db push` ordena as migrations pelo prefixo de 14 dígitos e grava esse
// prefixo como versão. Nome fora do padrão é ignorado pela CLI; versão repetida quebra o deploy com
// "duplicate key", e o dry-run não acusa (aconteceu em 26/12/2026 com dois pares na main).
import { readdirSync, readFileSync } from 'node:fs';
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

  it('versão que já está no banco de produção tem arquivo com o mesmo conteúdo', () => {
    const ler = (nome: string) =>
      readFileSync(resolve(process.cwd(), 'supabase/migrations', nome), 'utf8');
    // Renomeada em 27/12/2026: a integração do Supabase parou e as rotinas ficaram quebradas.
    expect(
      ler('20261219120000_a23_poda_backup_por_storage_api.sql').endsWith(
        ler('20261219110000_a23_poda_backup_por_storage_api.sql')
      )
    ).toBe(true);
  });

  it('nenhuma versão se repete', () => {
    const versoes = arquivos.map((nome) => nome.slice(0, 14));
    expect(versoes.filter((v, i) => versoes.indexOf(v) !== i)).toEqual([]);
  });
});
