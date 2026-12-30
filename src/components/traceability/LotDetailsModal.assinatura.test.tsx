import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// O seletor de status do modal fazia UPDATE direto em production_lots, sem
// senha nem motivo. Agora ele so abre a assinatura eletronica, e quem aplica e
// a edge apply-signed-lot-status. Modal, hook e dialogo sao os reais.
const { invoke, update, toastError, toastSuccess } = vi.hoisted(() => ({
  invoke: vi.fn(),
  update: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => {
  const resposta = { data: [], error: null };
  const consulta: Record<string, unknown> = {
    then: (ok: (v: unknown) => unknown) => Promise.resolve(resposta).then(ok),
    update,
    maybeSingle: () => Promise.resolve({ data: { id: 'l-1' }, error: null }),
  };
  for (const metodo of ['select', 'eq', 'is', 'order']) consulta[metodo] = () => consulta;
  update.mockImplementation(() => consulta);
  return { supabase: { from: () => consulta, functions: { invoke } } };
});
vi.mock('sonner', () => ({ toast: { error: toastError, success: toastSuccess, warning: vi.fn() } }));
vi.mock('@/lib/realtimeChannel', () => ({ useRealtimeChannel: vi.fn(), usePresenceChannel: vi.fn(() => null) }));
vi.mock('@/features/jobs', () => ({ useJobs: () => ({ data: [] }) }));
vi.mock('./LotComponentsTab', () => ({ LotComponentsTab: () => null }));
vi.mock('@/components/production/ProductionPhotos', () => ({ ProductionPhotos: () => null }));

import LotDetailsModal from './LotDetailsModal';
import type { ProductionLot } from '@/features/inventory';

const LOTE: ProductionLot = {
  id: 'l-1',
  lot_number: 'LOT-001',
  job_id: null,
  product_name: 'Caneta',
  quantity: 100,
  produced_quantity: 0,
  status: 'quarantine',
  production_date: '2026-12-01',
  expiration_date: null,
  notes: null,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
};

beforeAll(() => {
  // Radix Select usa APIs de ponteiro/rolagem que o jsdom nao implementa.
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.scrollIntoView = () => {};
});

function montar() {
  const onClose = vi.fn();
  const client = new QueryClient({
    // retry 1 como no app: a assinatura nao pode herdar essa repeticao.
    defaultOptions: { queries: { retry: false }, mutations: { retry: 1, retryDelay: 0 } },
  });
  const invalidar = vi.spyOn(client, 'invalidateQueries');
  render(
    <QueryClientProvider client={client}>
      <LotDetailsModal lot={LOTE} open onClose={onClose} />
    </QueryClientProvider>,
  );
  return { onClose, invalidar };
}

function escolherStatus(nome: string) {
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
  fireEvent.click(screen.getByRole('option', { name: nome }));
}

function assinar(senha: string, motivo: string) {
  fireEvent.change(screen.getByLabelText('Senha de Confirmação'), { target: { value: senha } });
  fireEvent.change(screen.getByLabelText(/Motivo da Alteração/), { target: { value: motivo } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar e Assinar' }));
}

describe('LotDetailsModal - troca de status exige assinatura', () => {
  beforeEach(() => vi.clearAllMocks());

  it('escolher o status abre a assinatura e nao grava nada', async () => {
    montar();
    escolherStatus('Ativo');

    expect(await screen.findByText('Assinar Alteração: Ativo')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('cancelar permite escolher o mesmo status de novo', async () => {
    montar();
    escolherStatus('Ativo');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByText('Assinar Alteração: Ativo')).not.toBeInTheDocument());

    escolherStatus('Ativo');
    expect(await screen.findByText('Assinar Alteração: Ativo')).toBeInTheDocument();
  });

  it('a confirmacao chama a edge, recarrega os lotes e fecha o modal', async () => {
    invoke.mockResolvedValue({ data: { ok: true, data: { applied_ids: ['l-1'], aborted_ids: [] } }, error: null });
    const { onClose, invalidar } = montar();
    escolherStatus('Ativo');
    assinar('senha-certa', 'laudo aprovado');

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(invoke).toHaveBeenCalledWith('apply-signed-lot-status', {
      body: { password: 'senha-certa', reason: 'laudo aprovado', new_status: 'active', lot_ids: ['l-1'] },
    });
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ['production-lots'] });
    expect(toastSuccess).toHaveBeenCalledWith('Status alterado para Ativo');
    expect(update).not.toHaveBeenCalled();
  });

  it('erro da edge aparece com a mensagem do servidor, sem repetir a assinatura', async () => {
    const context = { json: () => Promise.resolve({ ok: false, error: { message: 'Senha incorreta.' } }) };
    invoke.mockResolvedValue({ data: null, error: Object.assign(new Error('non-2xx'), { context }) });
    const { onClose } = montar();
    escolherStatus('Ativo');
    assinar('senha-errada', 'laudo aprovado');

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Senha incorreta.'));
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('lote abortado pelo servidor nao fecha nem confirma sucesso', async () => {
    invoke.mockResolvedValue({ data: { ok: true, data: { applied_ids: [], aborted_ids: ['l-1'] } }, error: null });
    const { onClose } = montar();
    escolherStatus('Ativo');
    assinar('senha-certa', 'laudo aprovado');

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringContaining('deixou de ser elegível')));
    expect(onClose).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});
