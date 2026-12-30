import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HelmetProvider } from 'react-helmet-async';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
    functions: { invoke: vi.fn() },
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } }) },
  },
}));

const authState: { role: string | null } = { role: 'coordinator' };
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => authState }));
vi.mock('@/features/notifications', () => ({ useMLPredictionNotifications: () => undefined }));
vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/ml/MLPredictionCard', () => ({ MLPredictionCard: () => null }));
vi.mock('@/components/ml/MLRiskDistributionChart', () => ({ MLRiskDistributionChart: () => null }));
vi.mock('@/components/ml/MLNotificationSettings', () => ({ MLNotificationSettings: () => null }));

import MLPredictionsDashboard from './MLPredictionsDashboard';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const PREDICTION = {
  id: 'pred-1',
  machine_id: 'mach-1',
  prediction_type: 'failure_risk',
  risk_score: 82.5,
  confidence: 70,
  predicted_failure_date: '2026-12-20',
  factors: [],
  recommendations: [],
  model_version: 'v1',
  is_active: true,
  acknowledged_by: null,
  acknowledged_at: null,
  created_at: '2026-12-01T10:00:00.000Z',
  expires_at: '2027-01-01T10:00:00.000Z',
  machines: { id: 'mach-1', name: 'Bordadeira 1', code: 'BRD-1' },
};

// Fechamento ja existente de OUTRA previsao: alimenta a taxa de acerto.
const CLOSED_HISTORY = {
  id: 'hist-1',
  prediction_id: 'pred-0',
  machine_id: 'mach-1',
  predicted_risk_score: 90,
  predicted_failure_date: '2026-11-20',
  actual_failure_date: '2026-11-22',
  was_accurate: true,
  accuracy_notes: 'Rolamento travou',
  created_at: '2026-11-25T10:00:00.000Z',
  resolved_at: '2026-11-25T10:00:00.000Z',
};

const writes: { op: string; row: Record<string, unknown> | null; id: string | null }[] = [];
let writeResult: { data: { id: string } | null; error: unknown } = { data: { id: 'hist-new' }, error: null };
let history: Record<string, unknown>[] = [];

function makeChain(table: string) {
  const chain: Record<string, unknown> = {};
  let result: { data: unknown; error: unknown } =
    table === 'machine_predictions'
      ? { data: [PREDICTION], error: null }
      : table === 'prediction_history'
        ? { data: history, error: null }
        : { data: [{ id: 'mach-1', name: 'Bordadeira 1', code: 'BRD-1', is_active: true }], error: null };
  let lastId: string | null = null;

  const same = () => chain;
  chain.select = vi.fn(same);
  chain.order = vi.fn(same);
  chain.limit = vi.fn(same);
  chain.maybeSingle = vi.fn(same);
  chain.eq = vi.fn((_column: string, value: unknown) => {
    lastId = typeof value === 'string' ? value : null;
    return chain;
  });
  chain.insert = vi.fn((row: Record<string, unknown>) => {
    writes.push({ op: 'insert', row, id: null });
    result = writeResult;
    return chain;
  });
  chain.update = vi.fn((row: Record<string, unknown>) => {
    writes.push({ op: 'update', row, id: lastId });
    result = writeResult;
    return chain;
  });
  chain.delete = vi.fn(() => {
    writes.push({ op: 'delete', row: null, id: lastId });
    result = writeResult;
    return chain;
  });
  chain.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return chain;
}

const renderPage = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <MLPredictionsDashboard />
      </QueryClientProvider>
    </HelmetProvider>,
  );
};

const openAccuracyTab = async () => {
  await waitFor(() => expect(screen.getByRole('tab', { name: 'Acurácia' })).toBeInTheDocument());
  await userEvent.click(screen.getByRole('tab', { name: 'Acurácia' }));
  return screen.findByText('Acurácia das Previsões');
};

describe('MLPredictionsDashboard — acurácia da previsão de falha', () => {
  beforeEach(() => {
    writes.length = 0;
    writeResult = { data: { id: 'hist-new' }, error: null };
    history = [CLOSED_HISTORY];
    authState.role = 'coordinator';
    (toast.success as Mock).mockClear();
    (toast.error as Mock).mockClear();
    (supabase.from as unknown as Mock).mockImplementation((table: string) => makeChain(table));
  });

  it('mostra a taxa de acerto do modelo a partir dos fechamentos gravados', async () => {
    renderPage();
    await openAccuracyTab();

    const rotuloTaxa = await screen.findByText('Taxa de acerto');
    expect(rotuloTaxa.parentElement).toHaveTextContent('100%');

    const linha = screen.getByRole('row', { name: /Bordadeira 1/ });
    const celulas = within(linha).getAllByRole('cell');
    expect(celulas[1]).toHaveTextContent('1');
    expect(celulas[2]).toHaveTextContent('1');
    expect(celulas[3]).toHaveTextContent('100%');
  });

  it('coordenador fecha a previsão e a gravação carrega os campos NOT NULL da previsão', async () => {
    renderPage();
    await openAccuracyTab();

    fireEvent.click(await screen.findByRole('button', { name: /Registrar resultado/i }));

    fireEvent.click(await screen.findByLabelText('A falha aconteceu'));
    fireEvent.change(screen.getByLabelText('Data real da falha'), { target: { value: '2026-12-18' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Acertou' }));
    fireEvent.change(screen.getByLabelText('Observação'), { target: { value: 'Mancal trocado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar resultado' }));

    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0].op).toBe('insert');
    expect(writes[0].row).toMatchObject({
      prediction_id: 'pred-1',
      machine_id: 'mach-1',
      predicted_risk_score: 82.5,
      predicted_failure_date: '2026-12-20',
      actual_failure_date: '2026-12-18',
      was_accurate: true,
      accuracy_notes: 'Mancal trocado',
    });
    expect(writes[0].row?.resolved_at).toBeTruthy();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Resultado da previsão registrado.'));
  });

  it('gravação barrada pela RLS volta sem linha e não é confirmada como salva', async () => {
    writeResult = { data: null, error: null };
    renderPage();
    await openAccuracyTab();

    fireEvent.click(await screen.findByRole('button', { name: /Registrar resultado/i }));
    fireEvent.click(screen.getByRole('radio', { name: 'Não acertou' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar resultado' }));

    await waitFor(() => expect(writes).toHaveLength(1));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('quem não é coordenador não recebe a ação de fechar a previsão', async () => {
    authState.role = 'admin';
    renderPage();
    await openAccuracyTab();

    expect(
      await screen.findByText('Somente coordenadores podem registrar se a previsão se confirmou.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Registrar resultado/i })).not.toBeInTheDocument();
  });
});
