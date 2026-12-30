import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { CreateOperatorModal } from './CreateOperatorModal';
import { EditOperatorModal } from './EditOperatorModal';

const invoke = vi.hoisted(() => vi.fn());

vi.mock('@/contexts/DirtyFormContext', () => ({ useDirtyForm: () => {} }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getSession: vi.fn().mockResolvedValue({ data: {}, error: null }) },
    functions: { invoke },
  },
}));

const montar = (tela: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{tela}</QueryClientProvider>);

const digitar = (rotulo: string, value: string) =>
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value } });

// O contrato de `update-operator` (cliente e edge) só aceita UUID.
const OPERADOR_ID = '11111111-1111-4111-8111-111111111111';

describe('formulários de operador - validação', () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockResolvedValue({ data: {}, error: null });
  });

  it('não chama a função de criação com o cadastro vazio e mostra cada motivo', async () => {
    montar(<CreateOperatorModal open onOpenChange={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Criar Operador' }));

    expect(await screen.findByText('Nome é obrigatório')).toBeInTheDocument();
    expect(screen.getByText('Email é obrigatório')).toBeInTheDocument();
    expect(screen.getByText('Senha é obrigatória')).toBeInTheDocument();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('cria o operador com o mesmo corpo de antes', async () => {
    montar(<CreateOperatorModal open onOpenChange={vi.fn()} />);

    digitar('Nome Completo *', 'Maria Silva');
    digitar('Email *', 'maria@exemplo.com');
    digitar('Senha *', 'Senha123');
    digitar('Telefone', '(11) 99999-9999');
    fireEvent.click(screen.getByRole('button', { name: 'Criar Operador' }));

    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    expect(invoke).toHaveBeenCalledWith('create-operator', {
      body: { full_name: 'Maria Silva', email: 'maria@exemplo.com', password: 'Senha123', phone: '(11) 99999-9999' },
    });
  });

  it('não grava a edição com telefone inválido e, corrigido, envia o texto digitado', async () => {
    const operador = { user_id: OPERADOR_ID, full_name: 'Maria Silva', phone: '' } as unknown as Parameters<
      typeof EditOperatorModal
    >[0]['operator'];
    montar(<EditOperatorModal operator={operador} open onOpenChange={vi.fn()} />);

    digitar('Telefone', '123');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Alterações' }));
    expect(await screen.findByText('Formato inválido. Use: (11) 99999-9999')).toBeInTheDocument();
    expect(invoke).not.toHaveBeenCalled();

    digitar('Telefone', '(11) 99999-9999');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Alterações' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    expect(invoke).toHaveBeenCalledWith('update-operator', {
      body: { operator_id: OPERADOR_ID, full_name: 'Maria Silva', phone: '(11) 99999-9999' },
    });
  });
});
