import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { DELETE_ALLOWED_STATUSES } from '@/features/jobs/lib/pending-queue';

// Etapa 253 (RN-04): trava da regra que impede excluir OS com producao registrada.
//
// A regra vive no banco: `trg_validate_job_delete_allowed` (BEFORE DELETE ON
// public.jobs) -> public.validate_job_delete_allowed(). O banco e o unico ponto
// por onde as quatro rotas de exclusao passam, e por isso a trava e aqui e nao
// no front: o espelho do front (bulkDeleteBlocker, PendingQueue.test.tsx:177 e
// jobsService.test.ts:202) ja tem teste, mas ele e contornavel (outra rota, a
// API do ERP, o SQL do painel) — remover o gatilho deixaria a exclusao livre
// sem nenhum teste vermelho.
//
// Nao ha banco nesta suite, entao a trava e sobre o SQL que define a regra:
// pega a ULTIMA definicao da funcao e do gatilho em supabase/migrations (uma
// migration posterior que enfraqueca ou derrube a regra passa a ser a vigente)
// e exige que o bloqueio continue la. Hoje quem define e
// supabase/migrations/20261128100000_block_delete_job_with_production.sql.
const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');

function migrationFiles(): string[] {
  return readdirSync(migrationsDir)
    .filter(name => name.endsWith('.sql'))
    .sort();
}

/**
 * Corpo da ultima definicao de `validate_job_delete_allowed` na linha do tempo.
 *
 * Aceita a forma sem o prefixo `public.`: ha precedente no repo
 * (20241231000000_saved_filters.sql, 20241224000002_notification_preferences.sql
 * declaram funcoes sem qualificar o schema), e uma redefinicao nao qualificada
 * substitui a mesma funcao em producao.
 *
 * `DROP FUNCTION` conta como ultima palavra: derrubar a funcao desliga a regra
 * sem reescrever uma linha do corpo.
 */
function effectiveFunctionBody(): { file: string; body: string } {
  let found: { file: string; body: string } | null = null;
  for (const file of migrationFiles()) {
    const sql = readFileSync(path.join(migrationsDir, file), 'utf8');
    const matches = [
      ...sql.matchAll(
        /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?validate_job_delete_allowed\s*\([\s\S]*?\$(\w*)\$([\s\S]*?)\$\1\$|DROP\s+FUNCTION(?:\s+IF\s+EXISTS)?\s+(?:public\.)?validate_job_delete_allowed\b/gi
      ),
    ];
    const last = matches.at(-1);
    if (last) {
      if (/^DROP/i.test(last[0])) {
        throw new Error(
          `${file}: DROP FUNCTION derruba validate_job_delete_allowed — regra desligada em producao`
        );
      }
      found = { file, body: last[2] };
    }
  }
  if (!found) throw new Error('nenhuma migration define public.validate_job_delete_allowed');
  return found;
}

type IfBlock = { condition: string; body: string };

/** Blocos `IF ... THEN ... END IF;` do corpo, na ordem em que aparecem. */
function ifBlocks(body: string): IfBlock[] {
  return [...body.matchAll(/\bIF\s+([\s\S]*?)\s+THEN([\s\S]*?)END\s+IF\s*;/gi)].map(match => ({
    condition: match[1],
    body: match[2],
  }));
}

/**
 * Ultima instrucao que decide se o gatilho esta valendo em producao.
 *
 * Alem de CREATE/DROP TRIGGER, conta `ALTER TABLE ... DISABLE TRIGGER` (inclusive
 * `ALL`/`USER`; precedente no repo: 20260522141232_30905d8c-....sql desliga
 * tr_audit_role_changes assim) e `DROP FUNCTION ... CASCADE`, que leva o gatilho
 * embora junto com a funcao. Qualquer um deles como ultima palavra = regra
 * desligada sem apagar o CREATE TRIGGER do historico.
 */
function effectiveTriggerStatement(): { file: string; statement: string } | null {
  let found: { file: string; statement: string } | null = null;
  for (const file of migrationFiles()) {
    const sql = readFileSync(path.join(migrationsDir, file), 'utf8');
    const matches = [
      ...sql.matchAll(
        /(?:CREATE\s+(?:OR\s+REPLACE\s+)?TRIGGER|DROP\s+TRIGGER(?:\s+IF\s+EXISTS)?)\s+trg_validate_job_delete_allowed[\s\S]*?;|ALTER\s+TABLE\s+(?:ONLY\s+)?(?:public\.)?jobs\s+(?:DISABLE|ENABLE)\s+(?:ALWAYS\s+|REPLICA\s+)?TRIGGER\s+(?:trg_validate_job_delete_allowed|ALL|USER)\s*;|DROP\s+FUNCTION(?:\s+IF\s+EXISTS)?\s+(?:public\.)?validate_job_delete_allowed\s*(?:\([^)]*\))?\s*CASCADE\s*;/gi
      ),
    ];
    const last = matches.at(-1);
    if (last) found = { file, statement: last[0] };
  }
  return found;
}

describe('regra de exclusao de OS com producao (etapa 253 / RN-04)', () => {
  it('o gatilho BEFORE DELETE segue ativo em public.jobs e aponta para a funcao', () => {
    const effective = effectiveTriggerStatement();
    expect(effective, 'nenhuma migration cria trg_validate_job_delete_allowed').not.toBeNull();
    const statement = effective!.statement.replace(/\s+/g, ' ');
    // DROP, DISABLE TRIGGER ou DROP FUNCTION ... CASCADE como ultima palavra
    // sobre o gatilho = regra desligada em producao.
    expect(statement, `ultima instrucao sobre o gatilho esta em ${effective!.file}`).toMatch(
      /^CREATE\s+(?:OR\s+REPLACE\s+)?TRIGGER\s+trg_validate_job_delete_allowed/i
    );
    expect(statement).toMatch(/BEFORE\s+DELETE\s+ON\s+(?:public\.)?jobs/i);
    expect(statement).toMatch(/FOR\s+EACH\s+ROW/i);
    expect(statement).toMatch(
      /EXECUTE\s+(?:FUNCTION|PROCEDURE)\s+(?:public\.)?validate_job_delete_allowed/i
    );
  });

  it('recusa a exclusao de OS com peca produzida ou perdida', () => {
    const { file, body } = effectiveFunctionBody();
    const guard = ifBlocks(body).find(
      block =>
        /produced_quantity/i.test(block.condition) &&
        /lost_pieces/i.test(block.condition) &&
        /RAISE\s+EXCEPTION/i.test(block.body)
    );
    expect(
      guard,
      `${file}: a funcao nao tem mais o IF que levanta excecao quando produced_quantity/lost_pieces > 0`
    ).toBeDefined();
    // `> 0` e nao `>= 0`: com `>=` nada seria excluido; a OS em fila com
    // contadores zerados precisa continuar passando.
    expect(guard!.condition).toMatch(/produced_quantity[^;]*?>\s*0/i);
    expect(guard!.condition).toMatch(/lost_pieces[^;]*?>\s*0/i);
    expect(guard!.condition).toMatch(/\bOR\b/i);
    // ERRCODE estavel: o aplicativo reconhece a recusa sem depender do texto.
    expect(guard!.body).toMatch(/ERRCODE\s*=\s*'FG001'/i);
  });

  it('recusa a exclusao fora dos status permitidos, na mesma lista que o front usa', () => {
    const { file, body } = effectiveFunctionBody();
    const guard = ifBlocks(body).find(
      block =>
        /OLD\.status\s+NOT\s+IN/i.test(block.condition) && /RAISE\s+EXCEPTION/i.test(block.body)
    );
    expect(
      guard,
      `${file}: a funcao nao tem mais o IF que levanta excecao para status fora da lista`
    ).toBeDefined();
    const statuses = [...guard!.condition.matchAll(/'([a-z_]+)'/gi)].map(match => match[1]);
    expect([...statuses].sort()).toEqual([...DELETE_ALLOWED_STATUSES].sort());
    // Exclusao de OS em fila continua permitida: o caso de sucesso da regra.
    expect(statuses).toContain('queue');
    expect(guard!.body).toMatch(/ERRCODE\s*=\s*'FG001'/i);
  });

  it('o unico atalho antes dos bloqueios e o arquivamento marcado na sessao', () => {
    const { file, body } = effectiveFunctionBody();
    const guardIndex = body.search(/\bIF\b[^;]*produced_quantity/i);
    expect(guardIndex, `${file}: bloqueio de producao ausente`).toBeGreaterThan(-1);
    const before = body.slice(0, guardIndex);
    // Um `RETURN OLD;` solto antes do bloqueio desliga a regra sem apagar
    // nenhuma linha do SQL; so o atalho do arquivamento (etapa 038) e aceito.
    const shortcuts = ifBlocks(before).filter(block => /RETURN/i.test(block.body));
    for (const shortcut of shortcuts) {
      expect(shortcut.condition, `${file}: atalho nao condicionado ao arquivamento`).toMatch(
        /app\.archiving_job/i
      );
    }
    const outsideIf = before.replace(/\bIF\s+[\s\S]*?\s+THEN[\s\S]*?END\s+IF\s*;/gi, '');
    expect(outsideIf, `${file}: RETURN incondicional antes do bloqueio de producao`).not.toMatch(
      /\bRETURN\b/i
    );
  });

  it('nenhum handler de excecao engole os RAISE da propria funcao', () => {
    const { file, body } = effectiveFunctionBody();
    // `EXCEPTION WHEN OTHERS THEN RETURN OLD;` no fim deixa o IF, o ERRCODE e o
    // gatilho intactos no texto e ainda libera o DELETE: o handler captura os
    // RAISE EXCEPTION da propria funcao. A regra nao precisa de handler nenhum.
    expect(
      body,
      `${file}: a funcao tem bloco EXCEPTION, que captura os proprios RAISE e libera o DELETE`
    ).not.toMatch(/\bEXCEPTION\s+WHEN\b/i);
  });
});
