import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FeatureFlagsProvider, useFeatureFlags } from './FeatureFlagsContext';

const select = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ select }) },
}));

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <FeatureFlagsProvider>
        <Sonda />
      </FeatureFlagsProvider>
    </QueryClientProvider>,
  );
}

function Sonda() {
  const { isEnabled } = useFeatureFlags();
  return (
    <div>
      <span data-testid="gamification">{String(isEnabled('gamification'))}</span>
      <span data-testid="desconhecida">{String(isEnabled('nao_existe_no_banco'))}</span>
      <span data-testid="padrao-ligado">{String(isEnabled('nao_existe_no_banco', true))}</span>
    </div>
  );
}

describe('FeatureFlagsContext', () => {
  beforeEach(() => select.mockReset());

  it('mantém os padrões de produto quando a tabela não tem essas flags', async () => {
    select.mockResolvedValue({ data: [], error: null });
    montar();
    await waitFor(() => expect(select).toHaveBeenCalled());
    expect(screen.getByTestId('gamification')).toHaveTextContent('true');
    expect(screen.getByTestId('desconhecida')).toHaveTextContent('false');
    expect(screen.getByTestId('padrao-ligado')).toHaveTextContent('true');
  });

  it('a tabela feature_flags manda sobre o padrão', async () => {
    select.mockResolvedValue({ data: [{ name: 'gamification', is_enabled: false }], error: null });
    montar();
    await waitFor(() => expect(screen.getByTestId('gamification')).toHaveTextContent('false'));
  });

  it('erro de leitura não derruba a tela nem zera as flags', async () => {
    select.mockResolvedValue({ data: null, error: { message: 'sem conexao' } });
    montar();
    await waitFor(() => expect(select).toHaveBeenCalled());
    expect(screen.getByTestId('gamification')).toHaveTextContent('true');
  });
});
