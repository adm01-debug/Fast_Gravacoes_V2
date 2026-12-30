import { describe, it, expect, beforeEach } from 'vitest';
import { vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * A aba "Histórico" da configuração do Bitrix24 engolia o erro da edge function:
 * `edgeFunctionFetch` é um fetch cru e não lança em resposta não-ok
 * (src/lib/edgeFunctionFetch.ts:24), e a tela usava `data.history` direto. Com a
 * integração fora do ar o valor virava `undefined` e o gestor lia
 * "Nenhuma sincronização registrada ainda." — concluindo que a fila está parada
 * quando o problema é a integração com erro.
 */

const { edgeFunctionFetchMock } = vi.hoisted(() => ({ edgeFunctionFetchMock: vi.fn() }));

vi.mock('@/lib/edgeFunctionFetch', () => ({
  edgeFunctionFetch: edgeFunctionFetchMock,
}));

const { Bitrix24SyncHistory } = await import('@/components/integrations/Bitrix24SyncHistory');

const respostaFalsa = (ok: boolean, status: number, body: unknown) =>
  ({ ok, status, json: async () => body }) as unknown as Response;

const montar = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Bitrix24SyncHistory />
    </QueryClientProvider>,
  );
};

describe('histórico de sincronização do Bitrix24 com a integração fora do ar', () => {
  beforeEach(() => {
    edgeFunctionFetchMock.mockReset();
  });

  it('avisa a falha em vez de dizer que nunca houve sincronização', async () => {
    edgeFunctionFetchMock.mockResolvedValue(
      respostaFalsa(false, 401, { error: 'Bitrix24 authorization expired.' }),
    );

    montar();

    expect(
      await screen.findByText(/Falha ao carregar o histórico de sincronização do Bitrix24/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Bitrix24 authorization expired\./)).toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma sincronização registrada ainda/i)).toBeNull();
  });

  it('avisa a falha quando a resposta vem sem a lista de sincronizações', async () => {
    edgeFunctionFetchMock.mockResolvedValue(respostaFalsa(true, 200, { ok: true }));

    montar();

    expect(
      await screen.findByText(/não devolveu a lista de sincronizações/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma sincronização registrada ainda/i)).toBeNull();
  });

  it('mantém o estado vazio quando a integração responde com histórico vazio', async () => {
    edgeFunctionFetchMock.mockResolvedValue(respostaFalsa(true, 200, { history: [] }));

    montar();

    expect(
      await screen.findByText(/Nenhuma sincronização registrada ainda/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Falha ao carregar o histórico de sincronização do Bitrix24/i),
    ).toBeNull();
  });
});
