import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QuickJobDrawer } from './QuickJobDrawer';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock('lucide-react', () => ({ Loader2: () => null, Plus: () => null, Zap: () => null }));

// A.18.122: o rascunho do agendamento rapido e gravado por usuario.
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'usuario-de-teste' } }),
}));

const insert = vi.fn().mockResolvedValue({ error: null });
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ insert }) },
}));

vi.mock('@/components/ui/sheet', () => ({
  Sheet: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SheetContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SheetHeader: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SheetTitle: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SheetDescription: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SheetFooter: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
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

const CHAVE = 'fg-form-draft:quick-job:v1:usuario-de-teste';
const onOpenChange = vi.fn();
const onSuccess = vi.fn();

function abrir() {
  return render(
    <QuickJobDrawer
      open
      onOpenChange={onOpenChange}
      selectedDate={new Date('2026-12-22T00:00:00')}
      machines={[]}
      techniques={[]}
      onSuccess={onSuccess}
    />,
  );
}

function campoOS(container: HTMLElement) {
  return container.querySelector('input[name="order_number"]') as HTMLInputElement;
}

describe('QuickJobDrawer (A.18.122 - rascunho do agendamento rapido)', () => {
  beforeEach(() => {
    localStorage.clear();
    insert.mockClear();
    onOpenChange.mockClear();
    onSuccess.mockClear();
  });

  it('grava a OS digitada no rascunho do usuario', async () => {
    const { container } = abrir();
    fireEvent.change(campoOS(container), { target: { value: 'OS-777' } });

    await waitFor(() => {
      const salvo = JSON.parse(localStorage.getItem(CHAVE) ?? '{}');
      expect(salvo.values?.order_number).toBe('OS-777');
    });
  });

  it('restaura o rascunho ao reabrir o painel', async () => {
    localStorage.setItem(CHAVE, JSON.stringify({
      values: {
        order_number: 'OS-888', client: 'Cliente B', product: 'Caneca', quantity: '50',
        technique_id: '', machine_id: '', start_time: '', end_time: '',
      },
      saved_at: '2026-12-21T10:00:00.000Z',
    }));

    const { container } = abrir();

    await waitFor(() => expect(campoOS(container).value).toBe('OS-888'));
  });

  it('apaga o rascunho quando o painel fecha sem nada digitado', async () => {
    localStorage.setItem(CHAVE, JSON.stringify({
      values: {
        order_number: '', client: '', product: '', quantity: '',
        technique_id: '', machine_id: '', start_time: '', end_time: '',
      },
      saved_at: '2026-12-21T10:00:00.000Z',
    }));

    abrir();

    await waitFor(() => expect(localStorage.getItem(CHAVE)).toBeNull());
  });
});
