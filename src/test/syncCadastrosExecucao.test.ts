import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { endpointDeSync } from '@/components/integrations/syncEndpoints';

/**
 * Dois defeitos que faziam a sincronizacao de cadastros parecer que rodava:
 *
 * 1. `erp-api` chamava `marcar_execucao_sync` com `p_sucesso`, mas a funcao
 *    declara `p_ok` (migration 20261205153000_int02, linha 169). O PostgREST
 *    resolve RPC pelo nome dos argumentos, entao a chamada voltava PGRST202 e
 *    o erro nao era lido: `sync_agendamentos.ultima_execucao` nunca era
 *    gravada e a tela mostrava "Nunca rodou" depois de um sync bem-sucedido.
 *
 * 2. O botao "Rodar agora" mandava `erp-api?action=jobs`. O roteador da edge
 *    le o caminho depois de `/erp-api`; sem caminho ele devolve a documentacao
 *    da API com HTTP 200, ou seja: toast de sucesso e nenhum dado movido.
 */
const ler = (caminho: string): string =>
  readFileSync(resolve(process.cwd(), caminho), 'utf8');

describe('registro da execucao do sync de cadastros', () => {
  it('erp-api usa o nome de argumento que a funcao declara', () => {
    const edge = ler('supabase/functions/erp-api/index.ts');
    const migration = ler('supabase/migrations/20261205153000_int02_agendamento_de_sincronizacao.sql');

    expect(migration).toMatch(/create or replace function public\.marcar_execucao_sync\(\s*\n\s*p_integracao text,\s*\n\s*p_ok boolean/);
    expect(edge).toContain("p_ok: falhas === 0,");
    // So o codigo: o comentario do fix cita o nome antigo de proposito.
    expect(edge).not.toMatch(/p_sucesso\s*:/);
  });

  it('erp-api nao descarta a falha ao registrar a execucao', () => {
    const edge = ler('supabase/functions/erp-api/index.ts');
    expect(edge).toContain("const { error: erroMarcacao } = await supabase.rpc('marcar_execucao_sync'");
    expect(edge).toContain('aviso_registro: erroMarcacao.message');
  });
});

describe('endpoint do botao "Rodar agora"', () => {
  it('bitrix24 nao dispara mais o pull legado (substituido pelo CRM nativo)', () => {
    expect(endpointDeSync('bitrix24')).toBeNull();
  });

  it('o lado do ERP chama o snapshot de cadastros, nao a raiz da API', () => {
    expect(endpointDeSync('erp')).toBe('erp-api/cadastros/snapshot');
    expect(endpointDeSync('cadastros')).toBe('erp-api/cadastros/snapshot');
  });

  it('nenhuma tela chama a raiz da erp-api esperando que algo execute', () => {
    const painel = ler('src/components/integrations/SyncSchedulePanel.tsx');
    expect(painel).not.toContain('"erp-api?action=jobs"');
    expect(painel).toContain('const fn = endpointDeSync(id);');
  });
});
