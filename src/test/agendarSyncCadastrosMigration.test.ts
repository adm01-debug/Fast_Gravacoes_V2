import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * `sync_agendamentos` aceita 'cadastros' desde a G20 (CHECK
 * `sync_agendamentos_integracao_check`), mas `agendar_sync` so conhecia
 * 'bitrix24' e 'erp' — e 'erp' apontava para `/erp-api?action=jobs`, que nao
 * executa nada (sem caminho depois de `/erp-api` a edge devolve a documentacao
 * da API). Este teste guarda o `case` corrigido.
 */
const MIGRATION = 'supabase/migrations/20261217021000_int02_agenda_do_espelho_de_cadastros.sql';

const sql = (): string => readFileSync(resolve(process.cwd(), MIGRATION), 'utf8');

/** So o DDL: o cabecalho cita o `case` antigo de proposito. */
const ddl = (): string => sql().slice(sql().indexOf('BEGIN;'));

describe('agendar_sync aceita o espelho de cadastros', () => {
  it('mapeia cadastros e o nome legado para o snapshot real', () => {
    const corpo = sql();
    expect(corpo).toContain("when 'cadastros' then v_path := '/erp-api/cadastros/snapshot';");
    expect(corpo).toContain("when 'erp' then v_path := '/erp-api/cadastros/snapshot';");
  });

  it('nao deixa nenhum caminho apontando para a raiz da erp-api', () => {
    expect(ddl()).not.toContain("v_path := '/erp-api?action=");
  });

  it('mantem os horarios da tela e recusa expressao cron arbitraria', () => {
    const corpo = sql();
    for (const h of ['15min', '1hora', '6horas', 'diario']) {
      expect(corpo).toContain(`when '${h}' then v_cron :=`);
    }
    expect(corpo).toContain("raise exception 'Horario invalido: %', p_horario");
  });

  it('preserva o gate de papel e os grants que a funcao ja tinha', () => {
    const corpo = sql();
    expect(corpo).toContain('if not public.has_any_active_role() then');
    expect(corpo).toContain('revoke all on function public.agendar_sync(text, text) from public, anon;');
    expect(corpo).toContain(
      'grant execute on function public.agendar_sync(text, text) to authenticated, service_role;',
    );
  });

  it('nao escreve segredo no texto do job do cron', () => {
    const corpo = sql();
    expect(corpo).toContain("SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''");
    expect(corpo).not.toMatch(/v_auth/);
  });
});
