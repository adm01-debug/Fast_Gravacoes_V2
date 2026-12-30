import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

import { mensagemDoResultado, useTpmNotificationTest } from './useTpmNotificationTest';

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: mocks.invoke } },
}));

beforeEach(() => {
  mocks.invoke.mockReset();
});

describe('useTpmNotificationTest', () => {
  it('manda o canal e a máquina para a ponte e devolve o envio bem-sucedido', async () => {
    mocks.invoke.mockResolvedValue({
      data: { ok: true, data: { success: true, channel: 'email', sent: 1, recipients: ['dono@exemplo.com'] } },
      error: null,
    });

    const { result } = renderHook(() => useTpmNotificationTest());
    let devolvido;
    await act(async () => {
      devolvido = await result.current.enviarTeste('email', 'maquina-1');
    });

    expect(mocks.invoke).toHaveBeenCalledWith('tpm-notification-test', {
      body: { channel: 'email', machine_id: 'maquina-1' },
    });
    expect(devolvido).toEqual({
      success: true,
      channel: 'email',
      sent: 1,
      recipients: ['dono@exemplo.com'],
      reason: undefined,
      error: undefined,
    });
    expect(result.current.enviando).toBe(false);
  });

  it('não vira sucesso quando o canal não tem provedor configurado', async () => {
    // O servidor responde 200 com success=false: configuração ausente não é
    // falha de entrega, e a tela tem de mostrar os dois casos de formas
    // diferentes em vez de dizer "enviado".
    mocks.invoke.mockResolvedValue({
      data: { ok: true, data: { success: false, channel: 'email', reason: 'provider_not_configured' } },
      error: null,
    });

    const { result } = renderHook(() => useTpmNotificationTest());
    let devolvido;
    await act(async () => {
      devolvido = await result.current.enviarTeste('email');
    });

    expect(devolvido).toMatchObject({ success: false, reason: 'provider_not_configured', sent: 0, recipients: [] });
    expect(mensagemDoResultado(devolvido!)).toContain('sem provedor de envio configurado');
  });

  it('lê o código do envelope de erro quando a ponte responde 4xx/5xx', async () => {
    mocks.invoke.mockResolvedValue({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: {
          json: async () => ({
            ok: false,
            error: { code: 'cron_secret_missing', message: 'CRON_SECRET nao esta configurado neste projeto' },
          }),
        },
      },
    });

    const { result } = renderHook(() => useTpmNotificationTest());
    let devolvido;
    await act(async () => {
      devolvido = await result.current.enviarTeste('email');
    });

    expect(devolvido).toMatchObject({ success: false, reason: 'cron_secret_missing' });
    expect(mensagemDoResultado(devolvido!)).toContain('CRON_SECRET');
  });

  it('cai na mensagem técnica quando o erro não traz envelope', async () => {
    mocks.invoke.mockResolvedValue({ data: null, error: new Error('Failed to fetch') });

    const { result } = renderHook(() => useTpmNotificationTest());
    let devolvido;
    await act(async () => {
      devolvido = await result.current.enviarTeste('email');
    });

    expect(devolvido).toMatchObject({ success: false, error: 'Failed to fetch' });
    expect(mensagemDoResultado(devolvido!)).toContain('Failed to fetch');
  });

  it('solta o estado de envio mesmo quando o invoke estoura', async () => {
    mocks.invoke.mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useTpmNotificationTest());
    await act(async () => {
      await expect(result.current.enviarTeste('email')).rejects.toThrow('boom');
    });

    expect(result.current.enviando).toBe(false);
  });
});
