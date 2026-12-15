import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { CreateShipmentModal } from './CreateShipmentModal';

const mutate = vi.fn();
const onOpenChange = vi.fn();

// A.18.122: o modal grava rascunho por usuario.
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'usuario-de-teste' } }),
}));

vi.mock('@/features/inventory', () => ({
  useLogistics: () => ({
    providers: { data: [{ id: 'prov-1', name: 'Rodonaves', is_active: true }] },
    createShipment: { mutate, isPending: false },
  }),
}));

vi.mock('@/features/jobs', () => ({
  useJobs: () => ({
    data: [{ id: 'job-1', order_number: 'OS-001', client: 'Cliente A', status: 'finished', shipment_id: null }],
  }),
}));

const CHAVE = 'fg-form-draft:create-shipment:v1:usuario-de-teste';

const abrir = () =>
  render(<CreateShipmentModal open onOpenChange={onOpenChange} />);

describe('CreateShipmentModal (A.18.122 — rascunho do embarque)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mutate.mockReset();
  });

  it('devolve o que estava sendo digitado quando o modal reabre', () => {
    localStorage.setItem(
      CHAVE,
      JSON.stringify({
        values: {
          jobId: '',
          providerId: '',
          trackingCode: 'LOG-999',
          destination: 'Campinas - SP',
          freightCost: '42.5',
          insuranceCost: '0',
          taxCost: '0',
        },
        saved_at: '2026-12-15T10:00:00.000Z',
      }),
    );

    abrir();

    expect(screen.getByDisplayValue('LOG-999')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Campinas - SP')).toBeInTheDocument();
    expect(screen.getByDisplayValue('42.5')).toBeInTheDocument();
  });

  it('grava o que foi digitado e descarta o rascunho depois de enviar', () => {
    abrir();

    fireEvent.change(screen.getByLabelText(/destino/i), { target: { value: 'Sorocaba - SP' } });

    // O hook grava com atraso de 300 ms.
    return new Promise<void>((resolve) => {
      setTimeout(() => {
        expect(localStorage.getItem(CHAVE)).toContain('Sorocaba - SP');

        fireEvent.click(screen.getByRole('button', { name: /Novo Embarque|newShipment/i }));
        expect(mutate).toHaveBeenCalledTimes(1);
        expect(localStorage.getItem(CHAVE)).toBeNull();
        resolve();
      }, 400);
    });
  });
});
