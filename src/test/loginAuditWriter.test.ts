import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * A.16.7: a trilha `login_audit` tinha leitor (painel) e nenhum escritor. O gate
 * `check-login-lockout` é quem sabe o desfecho de cada login; se a gravação
 * sumir, o painel volta a exibir tabela vazia em silêncio.
 */
const raiz = resolve(__dirname, '../..');
const funcao = readFileSync(resolve(raiz, 'supabase/functions/check-login-lockout/index.ts'), 'utf8');
const authService = readFileSync(resolve(raiz, 'src/features/auth/services/authService.ts'), 'utf8');
const mlPredictions = readFileSync(resolve(raiz, 'supabase/functions/ml-predictions/index.ts'), 'utf8');

describe('login_audit tem escritor (A.16.7)', () => {
  it('o gate de login grava a trilha', () => {
    expect(funcao).toContain(".from('login_audit')");
    expect(funcao).toContain('registrarAuditoriaLogin');
  });

  it('registra sucesso, falha de senha e bloqueio de IP', () => {
    expect(funcao).toContain("status: 'success'");
    expect(funcao).toContain("status: 'failed'");
    expect(funcao).toContain("status: 'blocked_ip'");
  });

  it('o app dispara as ações que produzem a trilha', () => {
    expect(authService).toContain("invoke('check-login-lockout'");
    expect(authService).toContain("action: 'check'");
    expect(authService).toContain("'record_success'");
    expect(authService).toContain("'record_server_failure'");
  });
});

/**
 * A.11.41: `prediction_history` era lida pela tendencia de risco e nunca
 * escrita — o histórico de acuracia do modelo ficava vazio para sempre.
 */
describe('prediction_history tem escritor (A.11.41)', () => {
  it('a geração de previsões registra o histórico', () => {
    expect(mlPredictions).toContain('.from("prediction_history")');
    expect(mlPredictions).toContain('predicted_risk_score');
    expect(mlPredictions).toContain('predicted_failure_date');
  });
});
