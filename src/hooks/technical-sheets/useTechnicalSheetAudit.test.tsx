import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TechnicalSheetHistoryTab } from '@/components/knowledge/TechnicalSheetHistoryTab';
import { useTechnicalSheetAudit } from './useTechnicalSheetsQueries';

/**
 * O "Log de Alterações" da ficha técnica não abria: a consulta pedia o embed
 * `profiles:user_id (display_name, avatar_url)` em `technical_sheet_audit`,
 * que não tem FK para `profiles` (a FK é para `auth.users`) e cuja coluna de
 * nome é `full_name`. Sem FK declarada o PostgREST devolve PGRST200 e derruba
 * a consulta inteira, então a aba caía no estado vazio.
 *
 * Além disso `change_summary` nunca é preenchido por nenhum dos triggers, e o
 * antes/depois guardado em `previous_data`/`new_data` não era exibido.
 */

const selects: Record<string, string[]> = {};
const results: Record<string, { data: unknown; error: unknown }> = {};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      for (const method of ['select', 'eq', 'order', 'in']) {
        builder[method] = (arg?: unknown) => {
          if (method === 'select') (selects[table] ??= []).push(String(arg));
          return builder;
        };
      }
      builder.then = (resolve: (value: unknown) => unknown) =>
        Promise.resolve(results[table] ?? { data: [], error: null }).then(resolve);
      return builder;
    },
  },
}));

const linhaUpdate = {
  id: 'log-1',
  technical_sheet_id: 's1',
  user_id: 'u1',
  action: 'UPDATE',
  change_summary: null,
  previous_data: { title: 'Serigrafia A', estimated_time_minutes: 30, updated_at: '2026-01-01T09:00:00Z' },
  new_data: { title: 'Serigrafia B', estimated_time_minutes: 30, updated_at: '2026-01-02T09:00:00Z' },
  created_at: '2026-01-02T09:00:00Z',
};

type PropsAba = Parameters<typeof TechnicalSheetHistoryTab>[0];

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

describe('log de alterações da ficha técnica', () => {
  beforeEach(() => {
    for (const key of Object.keys(selects)) delete selects[key];
    for (const key of Object.keys(results)) delete results[key];
  });

  it('não pede embed de profiles e junta o autor em memória', async () => {
    results['technical_sheet_audit'] = { data: [linhaUpdate], error: null };
    results['profiles'] = { data: [{ id: 'u1', full_name: 'Ana Souza', avatar_url: null }], error: null };

    const { result } = renderHook(() => useTechnicalSheetAudit('s1'), { wrapper });

    await waitFor(() => expect(result.current.data).toBeDefined());

    // embed inexistente derrubaria a consulta inteira com PGRST200
    expect(selects['technical_sheet_audit'].join(' ')).not.toContain('profiles');
    expect(selects['profiles']).toEqual(['id, full_name, avatar_url']);
    expect(result.current.data?.[0]).toMatchObject({
      id: 'log-1',
      profiles: { id: 'u1', full_name: 'Ana Souza', avatar_url: null },
    });
  });

  it('mostra o antes/depois de cada campo que mudou', () => {
    render(
      <TechnicalSheetHistoryTab
        auditLogs={[{ ...linhaUpdate, profiles: { id: 'u1', full_name: 'Ana Souza', avatar_url: null } }] as unknown as PropsAba['auditLogs']}
        isLoading={false}
      />
    );

    expect(screen.getByText('title')).toBeInTheDocument();
    expect(screen.getByText('Antes:')).toBeInTheDocument();
    expect(screen.getByText('Serigrafia A')).toBeInTheDocument();
    expect(screen.getByText('Depois:')).toBeInTheDocument();
    expect(screen.getByText('Serigrafia B')).toBeInTheDocument();
    // campos de controle e campos iguais ficam fora do diff
    expect(screen.queryByText('updated_at')).not.toBeInTheDocument();
    expect(screen.queryByText('estimated_time_minutes')).not.toBeInTheDocument();
    expect(screen.getByText('Ana Souza')).toBeInTheDocument();
  });

  it('nao afirma alteracao quando so o contador de acessos mudou', () => {
    // Abrir a ficha chama increment_sheet_view_count -> UPDATE -> registro de auditoria
    // sem nenhuma edicao real. Esses registros dominam o log.
    render(
      <TechnicalSheetHistoryTab
        auditLogs={[{
          ...linhaUpdate,
          previous_data: { title: 'Serigrafia A', view_count: 4, updated_at: '2026-01-01T09:00:00Z' },
          new_data: { title: 'Serigrafia A', view_count: 5, updated_at: '2026-01-02T09:00:00Z' },
        }] as unknown as PropsAba['auditLogs']}
        isLoading={false}
      />
    );

    expect(screen.queryByText('Alterações realizadas nos parâmetros.')).not.toBeInTheDocument();
    expect(screen.getByText('Nenhum parâmetro da ficha mudou neste registro.')).toBeInTheDocument();
    expect(screen.queryByText('Antes:')).not.toBeInTheDocument();
  });
});
