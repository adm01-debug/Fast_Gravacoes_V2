// A.22b.96 (A0013): o `supabase db push` ordena as migrations pelo prefixo de 14 dígitos e grava esse
// prefixo como versão. Nome fora do padrão é ignorado pela CLI; versão repetida quebra o deploy.
// A unicidade da versão ainda não é cobrada: em 26/12/2026 a main tem duas migrations 20261230140000
// (barramento_kit_eventos_0201 e crm_negocios_substituto_bitrix24). Cobrar junto com essa correção.
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const arquivos = readdirSync(resolve(process.cwd(), 'supabase/migrations'));

describe('migrations: nome', () => {
  it('todo arquivo segue AAAAMMDDHHMMSS_nome.sql', () => {
    expect(arquivos.length).toBeGreaterThan(0);
    expect(arquivos.filter((nome) => !/^\d{14}_[\w-]+\.sql$/.test(nome))).toEqual([]);
  });
});
