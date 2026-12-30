import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TopProgressBar } from './TopProgressBar';

function renderCom(queryClient: QueryClient) {
  return render(
    <QueryClientProvider client={queryClient}>
      <TopProgressBar />
    </QueryClientProvider>
  );
}

describe('TopProgressBar (A.18.40)', () => {
  beforeEach(() => vi.useRealTimers());

  it('acende quando existe consulta na primeira carga (sem dado)', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['nao-usado'], null);
    queryClient.fetchQuery({ queryKey: ['jobs'], queryFn: () => new Promise(() => {}) });

    const { findByTestId } = renderCom(queryClient);

    expect(await findByTestId('top-progress')).toBeInTheDocument();
  });

  it('nao acende quando o dado ja esta em cache (refetch de fundo)', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['jobs'], [{ id: 1 }]);
    queryClient.refetchQueries({ queryKey: ['jobs'] });

    const { queryByTestId } = renderCom(queryClient);

    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(queryByTestId('top-progress')).toBeNull();
  });

  it('apaga quando a consulta inicial termina', async () => {
    const queryClient = new QueryClient();
    let liberar: (valor: unknown) => void = () => {};
    queryClient.fetchQuery({
      queryKey: ['jobs'],
      queryFn: () => new Promise((resolve) => { liberar = resolve; }),
    });

    const { findByTestId, queryByTestId } = renderCom(queryClient);
    expect(await findByTestId('top-progress')).toBeInTheDocument();

    liberar([{ id: 1 }]);
    await waitFor(() => expect(queryByTestId('top-progress')).toBeNull(), { timeout: 2000 });
  });
});