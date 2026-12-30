import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

const invoke = vi.fn();
const invalidateQueries = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
  },
}));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries }),
}));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));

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
  Label: ({ children, htmlFor }: React.PropsWithChildren<{ htmlFor?: string }>) => (
    <label htmlFor={htmlFor}>{children}</label>
  ),
}));

import { CreateOperatorModal } from './CreateOperatorModal';

const preencher = (rotulo: string, valor: string) => {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
};
const enviar = () => fireEvent.click(screen.getByRole('button', { name: /criar/i }));

describe('CreateOperatorModal - contrato de cadastro', () => {
  beforeEach(() => {
    invoke.mockReset();
    invalidateQueries.mockReset();
  });

  it('nao chama a edge quando a senha nao atende a politica', async () => {
    render(<CreateOperatorModal open onOpenChange={vi.fn()} />);
    preencher('Nome Completo *', 'Maria Souza');
    preencher('Email *', 'maria@exemplo.com');
    preencher('Senha *', 'curta');
    enviar();

    expect(await screen.findByText(/pelo menos 8 caracteres/i)).toBeTruthy();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('nao chama a edge quando falta o nome', async () => {
    render(<CreateOperatorModal open onOpenChange={vi.fn()} />);
    preencher('Email *', 'maria@exemplo.com');
    preencher('Senha *', 'SenhaForte1');
    enviar();

    expect(await screen.findByText(/Nome . obrigat.rio/i)).toBeTruthy();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('chama a edge create-operator com os dados quando o formulario esta valido', async () => {
    invoke.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    const onOpenChange = vi.fn();
    render(<CreateOperatorModal open onOpenChange={onOpenChange} />);
    preencher('Nome Completo *', 'Maria Souza');
    preencher('Email *', 'maria@exemplo.com');
    preencher('Senha *', 'SenhaForte1');
    enviar();

    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    expect(invoke.mock.calls[0][0]).toBe('create-operator');
    expect(invoke.mock.calls[0][1]).toMatchObject({
      body: { full_name: 'Maria Souza', email: 'maria@exemplo.com', password: 'SenhaForte1' },
    });
    await waitFor(() => expect(invalidateQueries).toHaveBeenCalled());
  });

  it('nao fecha o modal quando a edge devolve erro', async () => {
    invoke.mockResolvedValue({ data: { error: 'E-mail ja cadastrado' }, error: null });
    const onOpenChange = vi.fn();
    render(<CreateOperatorModal open onOpenChange={onOpenChange} />);
    preencher('Nome Completo *', 'Maria Souza');
    preencher('Email *', 'maria@exemplo.com');
    preencher('Senha *', 'SenhaForte1');
    enviar();

    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});