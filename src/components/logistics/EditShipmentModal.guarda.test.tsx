import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';

const { dirtySpy } = vi.hoisted(() => ({ dirtySpy: vi.fn() }));

vi.mock('@/contexts/DirtyFormContext', () => ({
  useDirtyForm: (dirty: boolean, onDiscard?: () => void) => {
    dirtySpy(dirty, onDiscard);
  },
}));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

vi.mock('@/features/inventory', () => ({
  useLogistics: () => ({
    providers: { data: [{ id: 'prov-1', name: 'Loggi' }], isSuccess: true },
    updateShipment: { mutate: vi.fn(), isPending: false },
  }),
}));

// Dialogs reais do shadcn nao abrem no jsdom sem portal: stubs leves.
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogHeader: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogTitle: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogDescription: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));
vi.mock('@/components/ui/button', () => ({ Button: (p: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...p} /> }));
vi.mock('@/components/ui/input', () => ({ Input: (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} /> }));
vi.mock('@/components/ui/label', () => ({ Label: ({ children }: React.PropsWithChildren) => <label>{children}</label> }));
vi.mock('@/components/ui/select', () => ({
  Select: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectTrigger: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectValue: () => <span />,
  SelectContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectItem: (p: { children: React.ReactNode }) => <div>{p.children}</div>,
}));

import { EditShipmentModal } from './EditShipmentModal';
import { DbShipment } from '@/features/inventory';

const envio = {
  id: 'ship-1',
  job_id: 'job-1',
  provider_id: 'prov-1',
  tracking_code: 'OLD-TRACK',
  destination: 'Sao Paulo',
  status: 'in_transit',
  freight_cost: 10,
  estimated_delivery: '2026-11-10T00:00:00.000Z',
  actual_delivery: null,
} as unknown as DbShipment;

describe('EditShipmentModal - guarda de saida (A.18.43)', () => {
  beforeEach(() => {
    dirtySpy.mockClear();
  });

  it('avisa o guarda de saida ao mudar o rastreio e o descarte devolve o valor do envio', () => {
    render(<EditShipmentModal shipment={envio} open onOpenChange={vi.fn()} />);

    const rastreio = screen.getByPlaceholderText('Ex: LOG-123456') as HTMLInputElement;
    expect(dirtySpy.mock.calls.at(-1)?.[0]).toBe(false);

    fireEvent.change(rastreio, { target: { value: 'NEW-TRACK' } });
    expect(dirtySpy.mock.calls.at(-1)?.[0]).toBe(true);

    const descartar = dirtySpy.mock.calls.at(-1)?.[1] as () => void;
    act(() => descartar());

    expect(rastreio.value).toBe('OLD-TRACK');
    expect(dirtySpy.mock.calls.at(-1)?.[0]).toBe(false);
  });
});
