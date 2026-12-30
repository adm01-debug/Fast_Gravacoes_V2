import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// A.10.57 (A0573): ranking e turno eram calculados/abertos em silencio. O
// aviso tem de sair pela mesma porta de mensagem do sistema (tabela
// push_notifications, que o send-push-notification despacha para push do
// navegador e Zapp Web V2), sem repetir o aviso do mesmo periodo.
const raiz = path.resolve(__dirname, '../..');
const ranking = readFileSync(
  path.join(raiz, 'supabase/functions/calculate-rankings/index.ts'),
  'utf8',
);
const mutations = readFileSync(
  path.join(raiz, 'src/hooks/shift-handover/useShiftHandoverMutations.ts'),
  'utf8',
);

describe('A.10.57 ? aviso de ranking e de turno', () => {
  it('o c?lculo do ranking registra o aviso em push_notifications', () => {
    expect(ranking).toMatch(/from\("push_notifications"\)\s*\n?\s*\.insert\(\{/);
    expect(ranking).toMatch(/type: "ranking_fechado"/);
    expect(ranking).toMatch(/period_start/);
  });

  it('n?o repete o aviso quando o mesmo per?odo j? foi anunciado', () => {
    expect(ranking).toMatch(/\.from\("push_notifications"\)\s*\n?\s*\.select\("id"\)/);
    expect(ranking).toMatch(/if \(existente\) return false;/);
  });

  it('falha do aviso n?o derruba o c?lculo do ranking', () => {
    expect(ranking).toMatch(/try \{\s*avisoEnviado = await registrarAvisoRanking/);
    expect(ranking).toMatch(/catch \(avisoError\) \{[\s\S]{0,120}console\.error/);
  });

  it('a passagem de turno avisa pelo send-push-notification em criar, finalizar e aceitar', () => {
    expect(mutations).toMatch(/functions\.invoke\('send-push-notification',\s*\{\s*\n?\s*body: \{ broadcast: true/);
    for (const tipo of ['shift_handover_open', 'shift_handover_pending', 'shift_handover_accepted']) {
      expect(mutations).toContain(tipo);
    }
  });

  it('o aviso de turno nunca desfaz a passagem j? gravada', () => {
    expect(mutations).toMatch(/catch \(err\) \{\s*logger\.warn\('Nao foi possivel avisar o turno'/);
  });
});
