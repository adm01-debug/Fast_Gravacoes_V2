import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const configs = [
  {
    id: 'c1',
    machine_id: null,
    severity: 'upcoming',
    days_threshold: 3,
    message_override: null,
    is_enabled: true,
  },
  {
    id: 'c2',
    machine_id: null,
    severity: 'overdue',
    days_threshold: 1,
    message_override: null,
    is_enabled: true,
  },
  // Severidade fora do mapa (ex.: valor novo no banco) nao pode virar texto cru.
  // Nao use 'warning'/'info'/'low': essas tem rotulo proprio por chegarem ao
  // historico de envios pelos gatilhos do banco.
  {
    id: 'c3',
    machine_id: null,
    severity: 'xpto',
    days_threshold: 0,
    message_override: null,
    is_enabled: true,
  },
];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => {
        const resultado = Promise.resolve({ data: configs, error: null });
        return { is: () => resultado, eq: () => resultado };
      },
    }),
  },
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
// Select do Radix nao abre no jsdom: vira <select> nativo com o aria-label do gatilho.
vi.mock('@/components/ui/select', async () => {
  const R = await import('react');
  type Kids = { children?: React.ReactNode };
  const Select = ({ value, onValueChange, children }: Kids & { value?: string; onValueChange?: (v: string) => void }) => {
    let label: string | undefined;
    R.Children.forEach(children, (c) => {
      if (R.isValidElement(c)) {
        const l = (c.props as { 'aria-label'?: string })['aria-label'];
        if (l) label = l;
      }
    });
    return (
      <select aria-label={label} value={value} onChange={(e) => onValueChange?.(e.target.value)}>
        {children}
      </select>
    );
  };
  return {
    Select,
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: Kids) => <>{children}</>,
    SelectItem: ({ value, children }: Kids & { value: string }) => <option value={value}>{children}</option>,
  };
});

import { TPMSeverityConfigs } from './TPMSeverityConfigs';

function renderComponent() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TPMSeverityConfigs />
    </QueryClientProvider>,
  );
}

describe('TPMSeverityConfigs', () => {
  it('mostra a severidade salva em portugues, nao o valor cru do banco', async () => {
    renderComponent();

    // Cartao salvo + opcao do seletor usam o mesmo rotulo.
    expect(await screen.findAllByText('Próximas')).toHaveLength(2);
    expect(screen.getAllByText('Atrasadas')).toHaveLength(2);
    expect(screen.queryByText('upcoming')).not.toBeInTheDocument();
    expect(screen.queryByText('overdue')).not.toBeInTheDocument();
  });

  it('nao imprime texto cru para severidade fora do mapa', async () => {
    renderComponent();

    expect(await screen.findByText('Desconhecida')).toBeInTheDocument();
    expect(screen.queryByText('xpto')).not.toBeInTheDocument();
  });

  it('oferece as quatro severidades do CHECK no seletor de nova regra', async () => {
    renderComponent();

    expect(await screen.findByRole('option', { name: 'Próximas' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Vence Hoje' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Atrasadas' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Críticas' })).toBeInTheDocument();
  });
});
