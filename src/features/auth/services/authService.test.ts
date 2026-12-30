import { describe, it, expect, vi, beforeEach } from 'vitest';

const resetPasswordForEmail = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      resetPasswordForEmail: (...a: unknown[]) => resetPasswordForEmail(...a),
    },
  },
}));

import { AuthService } from './authService';

describe('AuthService.resetPassword — nao existe de proposito', () => {
  beforeEach(() => {
    resetPasswordForEmail.mockReset();
  });

  // Troca de senha passa pela solicitacao `request_password_reset` (RPC) e so
  // a edge function `approve-password-reset` envia o e-mail, depois da
  // aprovacao do gestor. Um metodo no cliente furaria essa aprovacao.
  it('o servico nao expoe envio direto de e-mail de redefinicao', () => {
    expect((AuthService as unknown as Record<string, unknown>).resetPassword).toBeUndefined();
  });
});
describe('AuthService.recordLoginAttempt — etapa 058', () => {
  it('manda a senha junto da falha: e a prova de que a tentativa foi real', async () => {
    vi.resetModules();
    const invoke = vi.fn().mockResolvedValue({ data: { locked: false, attempts_remaining: 4 }, error: null });
    vi.doMock('@/integrations/supabase/client', () => ({
      supabase: {
        auth: { resetPasswordForEmail: vi.fn() },
        functions: { invoke: (...a: unknown[]) => invoke(...a) },
      },
    }));

    const { AuthService: Servico } = await import('./authService');
    await Servico.recordLoginAttempt('vitima@exemplo.test', false, 'senha-errada');

    // A regressao da 058 era a mesma chamada SEM senha: qualquer visitante sem
    // sessao mandava a funcao contar falha contra o e-mail de outra pessoa e,
    // em cinco chamadas, travava a conta.
    expect(invoke).toHaveBeenCalledWith('check-login-lockout', {
      body: { email: 'vitima@exemplo.test', action: 'record_server_failure', password: 'senha-errada' },
    });
    vi.doUnmock('@/integrations/supabase/client');
  });

  it('sinaliza recusa quando o servidor exige a senha e ela nao veio', async () => {
    // R2: antes a funcao nao conhecia 'record_server_failure' e devolvia 400
    // 'Invalid payload' -- a falha nunca era contada e o bloqueio por
    // tentativas simplesmente nao existia. Agora o 400 e explicito e o
    // navegador precisa saber que a contagem nao aconteceu.
    vi.resetModules();
    const invoke = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'non-2xx', context: { status: 400 } },
    });
    vi.doMock('@/integrations/supabase/client', () => ({
      supabase: {
        auth: { resetPasswordForEmail: vi.fn() },
        functions: { invoke: (...a: unknown[]) => invoke(...a) },
      },
    }));

    const { AuthService: Servico } = await import('./authService');
    const resultado = await Servico.recordLoginAttempt('alguem@exemplo.test', false);

    expect(resultado.locked).toBe(false);
    expect(resultado.sem_senha).toBe(true);
    vi.doUnmock('@/integrations/supabase/client');
  });
});
describe('AuthService.recordLoginAttempt — etapa 058', () => {
  it('manda a senha junto da falha: e a prova de que a tentativa foi real', async () => {
    vi.resetModules();
    const invoke = vi.fn().mockResolvedValue({ data: { locked: false, attempts_remaining: 4 }, error: null });
    vi.doMock('@/integrations/supabase/client', () => ({
      supabase: {
        auth: { resetPasswordForEmail: vi.fn() },
        functions: { invoke: (...a: unknown[]) => invoke(...a) },
      },
    }));

    const { AuthService: Servico } = await import('./authService');
    await Servico.recordLoginAttempt('vitima@exemplo.test', false, 'senha-errada');

    // A regressao da 058 era a mesma chamada SEM senha: qualquer visitante sem
    // sessao mandava a funcao contar falha contra o e-mail de outra pessoa e,
    // em cinco chamadas, travava a conta.
    expect(invoke).toHaveBeenCalledWith('check-login-lockout', {
      body: { email: 'vitima@exemplo.test', action: 'record_server_failure', password: 'senha-errada' },
    });
    vi.doUnmock('@/integrations/supabase/client');
  });

  it('sinaliza recusa quando o servidor exige a senha e ela nao veio', async () => {
    // R2: antes a funcao nao conhecia 'record_server_failure' e devolvia 400
    // 'Invalid payload' -- a falha nunca era contada e o bloqueio por
    // tentativas simplesmente nao existia. Agora o 400 e explicito e o
    // navegador precisa saber que a contagem nao aconteceu.
    vi.resetModules();
    const invoke = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'non-2xx', context: { status: 400 } },
    });
    vi.doMock('@/integrations/supabase/client', () => ({
      supabase: {
        auth: { resetPasswordForEmail: vi.fn() },
        functions: { invoke: (...a: unknown[]) => invoke(...a) },
      },
    }));

    const { AuthService: Servico } = await import('./authService');
    const resultado = await Servico.recordLoginAttempt('alguem@exemplo.test', false);

    expect(resultado.locked).toBe(false);
    expect(resultado.sem_senha).toBe(true);
    vi.doUnmock('@/integrations/supabase/client');
  });

  it('registra sucesso para o servidor zerar o contador de quem entrou', async () => {
    vi.resetModules();
    const invoke = vi.fn().mockResolvedValue({ data: { locked: false }, error: null });
    vi.doMock('@/integrations/supabase/client', () => ({
      supabase: {
        auth: { resetPasswordForEmail: vi.fn() },
        functions: { invoke: (...a: unknown[]) => invoke(...a) },
      },
    }));

    const { AuthService: Servico } = await import('./authService');
    await Servico.recordLoginAttempt('pessoa@exemplo.test', true, 'nao-deve-vazar');

    expect(invoke).toHaveBeenCalledWith('check-login-lockout', {
      body: { email: 'pessoa@exemplo.test', action: 'record_success' },
    });
    vi.doUnmock('@/integrations/supabase/client');
  });
});

describe('AuthService.checkPreAuthGate — A.15.41', () => {
  it('consulta o gate com e-mail vazio: IP/allowlist/geo antes do OAuth', async () => {
    vi.resetModules();
    const invoke = vi.fn().mockResolvedValue({ data: { locked: false }, error: null });
    vi.doMock('@/integrations/supabase/client', () => ({
      supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } },
    }));

    const { AuthService: Servico } = await import('./authService');
    const resultado = await Servico.checkPreAuthGate();

    expect(invoke).toHaveBeenCalledWith('check-login-lockout', { body: { email: '', action: 'check' } });
    expect(resultado).toEqual({ locked: false });
    vi.doUnmock('@/integrations/supabase/client');
  });

  it('trata 429 como bloqueio em vez de fail-open', async () => {
    vi.resetModules();
    const invoke = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'rate limited', context: { status: 429 } },
    });
    vi.doMock('@/integrations/supabase/client', () => ({
      supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } },
    }));

    const { AuthService: Servico } = await import('./authService');
    const resultado = await Servico.checkPreAuthGate();

    expect(resultado.locked).toBe(true);
    expect(resultado.rate_limited).toBe(true);
    vi.doUnmock('@/integrations/supabase/client');
  });

  it('erro de infraestrutura mantem o fail-open historico', async () => {
    vi.resetModules();
    const invoke = vi.fn().mockRejectedValue(new Error('rede indisponivel'));
    vi.doMock('@/integrations/supabase/client', () => ({
      supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } },
    }));

    const { AuthService: Servico } = await import('./authService');
    const resultado = await Servico.checkPreAuthGate();

    expect(resultado).toEqual({ locked: false });
    vi.doUnmock('@/integrations/supabase/client');
  });
});
