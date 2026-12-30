const CHAVE = 'fg-form-draft:create-shipment:v1:usuario-de-teste';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import React from 'react';
import { CreateShipmentModal } from '../CreateShipmentModal';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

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

vi.mock('lucide-react', () => ({ Truck: () => null }));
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

const onOpenChange = vi.fn();




import { render, fireEvent, waitFor, act } from '@testing-library/react';
describe('step4', () => {
  beforeEach(() => { localStorage.clear(); });
  it('devolve o rascunho', () => {
    localStorage.setItem(CHAVE, JSON.stringify({ values: { jobId: '', providerId: '', trackingCode: 'LOG-999', destination: 'Campinas - SP', freightCost: '42.5', insuranceCost: '0', taxCost: '0' }, saved_at: '2026-12-15T10:00:00.000Z' }));
    const { container } = render(<CreateShipmentModal open onOpenChange={() => {}} />);
    console.log('TRACKING', (container.querySelector('#tracking') as HTMLInputElement).value);
    expect((container.querySelector('#tracking') as HTMLInputElement).value).toBe('LOG-999');
  });
});
