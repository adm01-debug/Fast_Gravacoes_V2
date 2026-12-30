import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';

const { dirtySpy } = vi.hoisted(() => ({ dirtySpy: vi.fn() }));

vi.mock('@/contexts/DirtyFormContext', () => ({
  useDirtyForm: (dirty: boolean, onDiscard?: () => void) => {
    dirtySpy(dirty, onDiscard);
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, d?: string) => d ?? k, i18n: { language: 'pt-BR' } }),
}));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'u-1' } }) }));
vi.mock('@/hooks/useShiftHandover', () => ({
  useShiftHandoverMutations: () => ({ createHandover: { mutate: vi.fn(), isPending: false } }),
  useChecklistTemplates: () => ({ data: [] }),
  SHIFT_TYPE_LABELS: { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' },
  getCurrentShiftType: () => 'manha',
}));
// A.8.72: o modal le turnos e rotulos da configuracao (useShiftSchedule).
vi.mock('@/hooks/shift-handover/useShiftSchedule', () => ({
  useShiftSchedule: () => ({
    schedule: {
      morning: { start: 6, end: 14, label: 'Manhã' },
      afternoon: { start: 14, end: 22, label: 'Tarde' },
      night: { start: 22, end: 6, label: 'Noite' },
    },
    labels: { morning: 'Manhã (06:00 - 14:00)', afternoon: 'Tarde (14:00 - 22:00)', night: 'Noite (22:00 - 06:00)' },
    isLoading: false,
  }),
}));

vi.mock('@/hooks/useFormDraft', () => ({
  useFormDraft: () => ({ draft: null, saveDraft: vi.fn(), clearDraft: vi.fn(), storageKey: 'shift-handover' }),
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogHeader: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogTitle: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogDescription: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));
vi.mock('@/components/ui/button', () => ({ Button: (p: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...p} /> }));
vi.mock('@/components/ui/input', () => ({ Input: React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>((p, ref) => <input ref={ref} {...p} />) }));
vi.mock('@/components/ui/textarea', () => ({
  Textarea: React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>((p, ref) => <textarea ref={ref} {...p} />),
}));
vi.mock('@/components/ui/select', () => ({
  Select: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectTrigger: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectValue: () => <span />,
  SelectContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectItem: (p: { children: React.ReactNode }) => <div>{p.children}</div>,
}));

import CreateHandoverModal from './CreateHandoverModal';

describe('CreateHandoverModal - guarda de saida (A.18.43)', () => {
  beforeEach(() => {
    dirtySpy.mockClear();
    localStorage.clear();
  });

  it('avisa o guarda de saida ao escrever o resumo e o descarte limpa o campo', () => {
    render(<CreateHandoverModal open onOpenChange={vi.fn()} machines={[]} />);

    const resumo = screen.getByPlaceholderText(/passagem/i) as HTMLTextAreaElement;
    expect(dirtySpy.mock.calls.at(-1)?.[0]).toBe(false);

    fireEvent.change(resumo, { target: { value: 'Maquina 3 parada no fim do turno' } });
    expect(dirtySpy.mock.calls.at(-1)?.[0]).toBe(true);

    const descartar = dirtySpy.mock.calls.at(-1)?.[1] as () => void;
    act(() => descartar());

    expect(resumo.value).toBe('');
    expect(dirtySpy.mock.calls.at(-1)?.[0]).toBe(false);
  });
});
