import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

const { passthrough, authMock, acceptMutate } = vi.hoisted(() => ({
  passthrough: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  authMock: vi.fn(() => ({ user: { id: 'operador-entrando' }, role: 'operator' })),
  acceptMutate: vi.fn(),
}));

vi.mock('@/features/auth', () => ({ useAuth: () => authMock() }));

vi.mock('@/hooks/useShiftHandover', () => ({
  useShiftChecklist: () => ({ data: [] }),
  useShiftPendingTasks: () => ({ data: [] }),
  useShiftOccurrences: () => ({ data: [] }),
  useShiftHandoverMutations: () => ({
    updateHandover: { mutate: vi.fn(), isPending: false },
    completeHandover: { mutate: vi.fn(), isPending: false },
    acceptHandover: { mutate: acceptMutate, isPending: false },
    updateChecklistItem: { mutate: vi.fn(), isPending: false },
    addPendingTask: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: passthrough,
  DialogContent: passthrough,
  DialogHeader: passthrough,
  DialogTitle: passthrough,
  DialogDescription: passthrough,
}));
vi.mock('@/components/ui/button', () => ({
  Button: (p: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" {...p} />,
}));
vi.mock('@/components/ui/tabs', () => ({
  Tabs: passthrough,
  TabsContent: passthrough,
  TabsList: passthrough,
  TabsTrigger: passthrough,
}));
vi.mock('@/components/ui/scroll-area', () => ({ ScrollArea: passthrough }));
vi.mock('@/components/ui/badge', () => ({ Badge: passthrough }));
vi.mock('@/components/ui/textarea', () => ({
  Textarea: (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} />,
}));
vi.mock('@/components/ui/input', () => ({
  Input: (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} />,
}));
vi.mock('@/components/ui/checkbox', () => ({ Checkbox: () => null }));
vi.mock('@/components/ui/select', () => ({
  Select: passthrough,
  SelectContent: passthrough,
  SelectItem: passthrough,
  SelectTrigger: passthrough,
  SelectValue: passthrough,
}));

import HandoverDetailsModal from './HandoverDetailsModal';

const handover = {
  id: 'handover-1',
  shift_date: '2026-12-06',
  shift_type: 'morning',
  outgoing_operator_id: 'operador-saindo',
  incoming_operator_id: null,
  machine_id: null,
  status: 'pending_acceptance',
  general_notes: null,
  started_at: '2026-12-06T06:00:00Z',
  completed_at: '2026-12-06T14:00:00Z',
  accepted_at: null,
  created_at: '2026-12-06T06:00:00Z',
  updated_at: '2026-12-06T14:00:00Z',
} as unknown as Parameters<typeof HandoverDetailsModal>[0]['handover'];

describe('HandoverDetailsModal - botão Aceitar Turno', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('esconde o aceite de quem a policy não deixa gravar (operador comum)', () => {
    authMock.mockReturnValue({ user: { id: 'operador-entrando' }, role: 'operator' });
    render(<HandoverDetailsModal handover={handover} onClose={vi.fn()} />);
    expect(screen.queryByText('Aceitar Turno')).toBeNull();
  });

  it('mostra o aceite para coordenador ativo', () => {
    authMock.mockReturnValue({ user: { id: 'coordenador' }, role: 'coordinator' });
    render(<HandoverDetailsModal handover={handover} onClose={vi.fn()} />);
    expect(screen.getByText('Aceitar Turno')).toBeTruthy();
  });

  it('esconde o aceite do admin, que não herda coordinator no banco', () => {
    authMock.mockReturnValue({ user: { id: 'admin-1' }, role: 'admin' });
    render(<HandoverDetailsModal handover={handover} onClose={vi.fn()} />);
    expect(screen.queryByText('Aceitar Turno')).toBeNull();
  });
});
