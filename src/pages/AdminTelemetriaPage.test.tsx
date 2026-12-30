import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminTelemetriaPage from './AdminTelemetriaPage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';

// Total mock of dependencies
vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div data-testid="mock-main-layout">{children}</div>,
}));

vi.mock('@/features/admin/components/telemetry/TelemetryCharts', () => ({
  TelemetryCharts: () => <div data-testid="mock-charts">Charts</div>,
}));

const mockTelemetryData = [
  {
    id: '1',
    operation: 'SELECT',
    table_name: 'jobs',
    duration_ms: 1200,
    severity: 'slow',
    created_at: new Date().toISOString(),
    error_message: null
  },
  {
    id: '2',
    operation: 'RPC',
    rpc_name: 'get_user_role',
    duration_ms: 500,
    severity: 'info',
    created_at: new Date().toISOString(),
    error_message: null
  }
];

const mockTraceData = [
  {
    id: 't1',
    name: 'render:AdminTelemetriaPage',
    duration_ms: 20,
    service_name: 'frontend',
    attributes: { type: 'render', url: '/admin/telemetria' },
    created_at: new Date().toISOString(),
  },
  {
    id: 't2',
    name: 'render:JobsPage',
    duration_ms: 40,
    service_name: 'frontend',
    attributes: { type: 'render', url: '/jobs' },
    created_at: new Date().toISOString(),
  },
  {
    id: 't3',
    name: 'fetch:JobsPage',
    duration_ms: 300,
    service_name: 'frontend',
    attributes: { type: 'fetch', url: '/jobs' },
    created_at: new Date().toISOString(),
  }
];

const mockVitalData = [
  { name: 'web-vital:LCP', duration_ms: 2000 },
  { name: 'web-vital:LCP', duration_ms: 3000 },
  { name: 'web-vital:CLS', duration_ms: 0.1 },
];

// Mock Supabase globally for this test
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn((table: string) => {
      // `.like('name', 'web-vital:%')` identifica a consulta de Web Vitals.
      let soWebVitals = false;
      const builder = {
        select: vi.fn().mockReturnThis(),
        like: vi.fn(() => {
          soWebVitals = true;
          return builder;
        }),
        gte: vi.fn().mockReturnThis(),
        lte: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn(() => Promise.resolve({
          data: table === 'telemetry_traces'
            ? (soWebVitals ? mockVitalData : mockTraceData)
            : mockTelemetryData,
          error: null,
        })),
      };
      return builder;
    }),
    channel: vi.fn().mockReturnValue({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnThis(),
    }),
    removeChannel: vi.fn(),
  },
}));

// Mock hooks that might be used by components in the tree
vi.mock('@/hooks/use-device', () => ({
  useDevice: () => ({ isMobile: false, prefersReducedMotion: false }),
}));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
});

describe('Painel de Telemetria (Lite)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deve carregar dados de telemetria e exibir na tabela', async () => {
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <AdminTelemetriaPage />
        </QueryClientProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Infraestrutura & Qualidade')).toBeDefined();
    });

    // Verificar se os dados mockados aparecem na tabela
    // Usamos getAllByText e verificamos se pelo menos um aparece
    await waitFor(() => {
      const jobElements = screen.getAllByText('jobs');
      expect(jobElements.length).toBeGreaterThan(0);
      
      const rpcElements = screen.getAllByText('get_user_role');
      expect(rpcElements.length).toBeGreaterThan(0);
    });
  });

  it('aba de performance resume os traços reais e mostra Web Vitals medidos, nao fixos', async () => {
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <AdminTelemetriaPage />
        </QueryClientProvider>
      </MemoryRouter>
    );

    await userEvent.click(await screen.findByRole('tab', { name: /frontend perf/i }));

    await waitFor(() => {
      expect(screen.getByText('Traços no período')).toBeDefined();
    });

    // Agregados calculados sobre mockTraceData (renders 20ms e 40ms, fetch 300ms)
    expect(screen.getByText('Render médio (2)')).toBeDefined();
    expect(screen.getByText('30.0ms')).toBeDefined();
    expect(screen.getByText('Fetch médio (1)')).toBeDefined();
    expect(screen.getAllByText('300.0ms').length).toBeGreaterThan(0);

    // Os valores fixos de Web Vitals e a frase de procedência sairam da tela
    // Web Vitals vêm da média das amostras gravadas em telemetry_traces
    // (LCP: (2000 + 3000) / 2 = 2500ms; CLS: 0.1; FID sem amostra).
    await waitFor(() => {
      expect(screen.getByText('2.5s')).toBeDefined();
    });
    expect(screen.getByText('0.10')).toBeDefined();
    expect(screen.getByText('Média de 3 amostra(s) real(is) coletada(s) neste período.')).toBeDefined();

    expect(screen.queryByText('1.2s')).toBeNull();
    expect(screen.queryByText('12ms')).toBeNull();
    expect(screen.queryByText('0.01')).toBeNull();
    expect(screen.queryByText(/amostras reais capturadas/i)).toBeNull();
  });
});
