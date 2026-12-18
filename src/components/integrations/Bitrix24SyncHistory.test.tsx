import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Bitrix24SyncHistory } from './Bitrix24SyncHistory';

// jsdom nao implementa ResizeObserver e o ResponsiveContainer do recharts
// constroi um ao montar o grafico de evolucao diaria.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
});

const edgeFetch = vi.fn();

vi.mock('@/lib/edgeFunctionFetch', () => ({
  edgeFunctionFetch: (...args: unknown[]) => edgeFetch(...args),
}));

type RespostaFalsa = { ok: boolean; status: number; corpo: unknown };

const responder = ({ ok, status, corpo }: RespostaFalsa) => {
  edgeFetch.mockResolvedValue({
    ok,
    status,
    json: async () => corpo,
  });
};

const registro = () => ({
  id: 'sync-1',
  sync_type: 'pull',
  status: 'success',
  jobs_synced: 7,
  jobs_failed: 0,
  error_message: null,
  details: null,
  started_at: new Date().toISOString(),
  completed_at: new Date().toISOString(),
  triggered_by: 'manual',
});

const renderizar = (cache?: ReturnType<typeof registro>[]) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchInterval: false } },
  });
  if (cache) {
    queryClient.setQueryData(['bitrix24-sync-history'], cache);
  }
  return render(
    <QueryClientProvider client={queryClient}>
      <Bitrix24SyncHistory />
    </QueryClientProvider>
  );
};

describe('Bitrix24SyncHistory — falha da integração não vira estado vazio', () => {
  beforeEach(() => {
    edgeFetch.mockReset();
  });

  it('mostra o erro da edge function quando a resposta é 403', async () => {
    responder({ ok: false, status: 403, corpo: { error: 'Token Bitrix24 inválido' } });

    renderizar();

    expect(
      await screen.findByText('Não foi possível carregar o histórico de sincronização.')
    ).toBeInTheDocument();
    expect(screen.getByText('Token Bitrix24 inválido')).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma sincronização registrada ainda.')).toBeNull();
  });

  it('mostra o status HTTP quando o corpo do erro não é JSON', async () => {
    edgeFetch.mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => {
        throw new Error('Unexpected token < in JSON');
      },
    });

    renderizar();

    expect(await screen.findByText('Falha ao carregar o histórico (HTTP 503)')).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma sincronização registrada ainda.')).toBeNull();
  });

  it('mantém o estado vazio quando a resposta é 200 sem registros', async () => {
    responder({ ok: true, status: 200, corpo: { history: [] } });

    renderizar();

    expect(await screen.findByText('Nenhuma sincronização registrada ainda.')).toBeInTheDocument();
    expect(
      screen.queryByText('Não foi possível carregar o histórico de sincronização.')
    ).toBeNull();
  });

  it('lista os registros quando a resposta é 200 com histórico', async () => {
    responder({
      ok: true,
      status: 200,
      corpo: { history: [registro()] },
    });

    renderizar();

    expect(await screen.findByText('Importação')).toBeInTheDocument();
    expect(screen.getByText('7 sincronizados')).toBeInTheDocument();
  });

  it('mantém os registros já carregados quando o refetch falha', async () => {
    responder({ ok: false, status: 503, corpo: { error: 'Edge function indisponível' } });

    renderizar([registro()]);

    expect(await screen.findByText('Edge function indisponível')).toBeInTheDocument();
    expect(screen.getByText('Importação')).toBeInTheDocument();
    expect(screen.getByText('7 sincronizados')).toBeInTheDocument();
  });
});
