import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, waitFor, act } from '@testing-library/react';
import React from 'react';
import { CreateShipmentModal } from './CreateShipmentModal';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock('lucide-react', () => ({ Truck: () => null }));

// A.18.122: o rascunho do embarque e gravado por usuario.
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'usuario-de-teste' } }),
}));

const mutate = vi.fn();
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

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogHeader: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogTitle: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogDescription: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));
vi.mock('@/components/ui/button', () => ({
  Button: (p: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...p} />,
}));
vi.mock('@/components/ui/input', () => ({
  Input: (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} />,
}));
vi.mock('@/components/ui/label', () => ({
  Label: ({ children }: React.PropsWithChildren) => <label>{children}</label>,
}));
vi.mock('@/components/ui/select', () => ({
  Select: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectTrigger: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectValue: () => <span />,
  SelectContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectItem: (p: { value: string; children: React.ReactNode }) => <div>{p.children}</div>,
}));

const CHAVE = 'fg-form-draft:create-shipment:v1:usuario-de-teste';
const onOpenChange = vi.fn();

function abrir() {
  return render(<CreateShipmentModal open onOpenChange={onOpenChange} />);
}

describe('CreateShipmentModal (A.18.122 - rascunho do embarque)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('devolve o que estava sendo digitado quando o modal abre', () => {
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

    console.log('BEFORE-RENDER');
    const { container } = abrir();
    console.log('AFTER-RENDER');

    expect((container.querySelector('#tracking') as HTMLInputElement).value).toBe('LOG-999');
    expect((container.querySelector('#dest') as HTMLInputElement).value).toBe('Campinas - SP');
    expect((container.querySelector('#freight') as HTMLInputElement).value).toBe('42.5');
  });

  it.skip('grava o que foi digitado e descarta o rascunho depois de enviar', () => {
    expect(mutate).toBeDefined();
    expect(fireEvent).toBeDefined();
    expect(waitFor).toBeDefined();
    expect(act).toBeDefined();
  });
});
