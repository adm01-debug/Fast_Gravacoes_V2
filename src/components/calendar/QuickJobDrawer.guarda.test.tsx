import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

// A.18.122: o rascunho do agendamento rapido e gravado por usuario, como o
// teste irmao (QuickJobDrawer.rascunho.test.tsx) ja fixava. Este arquivo ainda
// esperava a chave `:anon`, de quando o componente chamava `useFormDraft` sem
// `userId` — expectativa vencida, e a insegura: sem o id, o que um usuario
// digita reaparece para o proximo que abrir o painel na mesma maquina.
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'usuario-de-teste' } }),
}));

const { dirtySpy } = vi.hoisted(() => ({ dirtySpy: vi.fn() }));

vi.mock('@/contexts/DirtyFormContext', () => ({
  useDirtyForm: (dirty: boolean, onDiscard?: () => void) => {
    dirtySpy(dirty, onDiscard);
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, d?: string) => d ?? k, i18n: { language: 'pt-BR' } }),
}));
// A.18.122: o rascunho e por usuario, entao o componente le o auth.
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'usuario-de-teste' } }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({ insert: vi.fn() }) } }));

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
  LoadingButton: ({ isLoading, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { isLoading?: boolean }) => <button disabled={Boolean(isLoading)} aria-busy={isLoading || undefined} {...p} />,
}));
vi.mock('@/components/ui/input', () => ({ Input: React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>((p, ref) => <input ref={ref} {...p} />) }));
vi.mock('@/components/ui/label', () => ({ Label: ({ children }: React.PropsWithChildren) => <label>{children}</label> }));
vi.mock('@/components/ui/select', () => ({
  Select: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectTrigger: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectValue: () => <span />,
  SelectContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectItem: (p: { children: React.ReactNode }) => <div>{p.children}</div>,
}));

import { QuickJobDrawer } from './QuickJobDrawer';

describe('QuickJobDrawer - guarda de saida (A.18.43)', () => {
  beforeEach(() => {
    dirtySpy.mockClear();
    localStorage.clear();
  });

  it('avisa o guarda de saida ao digitar a OS e o descarte limpa o formulario', async () => {
    const user = userEvent.setup();
    render(
      <QuickJobDrawer
        open
        onOpenChange={vi.fn()}
        selectedDate={new Date('2026-12-18T10:00:00')}
        machines={[]}
        techniques={[]}
        onSuccess={vi.fn()}
      />,
    );

    const campoOs = screen.getByPlaceholderText('OS-001') as HTMLInputElement;
    expect(dirtySpy.mock.calls.at(-1)?.[0]).toBe(false);

    await user.type(campoOs, 'OS-999');
    expect(dirtySpy.mock.calls.at(-1)?.[0]).toBe(true);

    const descartar = dirtySpy.mock.calls.at(-1)?.[1] as () => void;
    act(() => descartar());

    expect(campoOs.value).toBe('');
    expect(dirtySpy.mock.calls.at(-1)?.[0]).toBe(false);
  });

  it('Cancelar descarta o texto e nao devolve o valor antigo na proxima abertura', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <QuickJobDrawer
        open
        onOpenChange={vi.fn()}
        selectedDate={new Date('2026-12-18T10:00:00')}
        machines={[]}
        techniques={[]}
        onSuccess={vi.fn()}
      />,
    );

    const campoOs = screen.getByPlaceholderText('OS-001') as HTMLInputElement;
    await user.type(campoOs, 'OS-123');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    rerender(
      <QuickJobDrawer
        open
        onOpenChange={vi.fn()}
        selectedDate={new Date('2026-12-18T10:00:00')}
        machines={[]}
        techniques={[]}
        onSuccess={vi.fn()}
      />,
    );

    expect((screen.getByPlaceholderText('OS-001') as HTMLInputElement).value).toBe('');
    expect(dirtySpy.mock.calls.at(-1)?.[0]).toBe(false);
  });

  // A.18.122: fechar a aba no meio do agendamento nao pode perder o que foi
  // digitado — o rascunho volta na proxima abertura do mesmo usuario.
  it('recupera o rascunho do agendamento apos fechar a aba', async () => {
    const gravar = (os: string) =>
      localStorage.setItem(
        'fg-form-draft:quick-job:v1:usuario-de-teste',
        JSON.stringify({ values: { order_number: os, client: 'Cliente A' }, saved_at: new Date().toISOString() }),
      );

    const user = userEvent.setup();
    const primeiro = render(
      <QuickJobDrawer
        open
        onOpenChange={vi.fn()}
        selectedDate={new Date('2026-12-18T10:00:00')}
        machines={[]}
        techniques={[]}
        onSuccess={vi.fn()}
      />,
    );

    await user.type(screen.getByPlaceholderText('OS-001'), 'OS-555');
    act(() => { primeiro.unmount(); });
    gravar('OS-555');

    render(
      <QuickJobDrawer
        open
        onOpenChange={vi.fn()}
        selectedDate={new Date('2026-12-18T10:00:00')}
        machines={[]}
        techniques={[]}
        onSuccess={vi.fn()}
      />,
    );

    expect((screen.getByPlaceholderText('OS-001') as HTMLInputElement).value).toBe('OS-555');
  });

  it('descartar apaga o rascunho gravado', async () => {
    const user = userEvent.setup();
    render(
      <QuickJobDrawer
        open
        onOpenChange={vi.fn()}
        selectedDate={new Date('2026-12-18T10:00:00')}
        machines={[]}
        techniques={[]}
        onSuccess={vi.fn()}
      />,
    );

    await user.type(screen.getByPlaceholderText('OS-001'), 'OS-777');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(localStorage.getItem('fg-form-draft:quick-job:v1:usuario-de-teste')).toBeNull();
  });
});
