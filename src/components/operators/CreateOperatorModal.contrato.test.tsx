import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { showErrorToast } from '@/lib/errorHandling';
import { CreateOperatorModal } from './CreateOperatorModal';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: vi.fn().mockResolvedValue({ data: {}, error: null }) },
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
  },
}));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/DirtyFormContext', () => ({ useDirtyForm: () => undefined }));

function preencher(senha: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CreateOperatorModal open onOpenChange={() => undefined} />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText('Nome Completo *'), { target: { value: 'Ana Souza' } });
  fireEvent.change(screen.getByLabelText('Email *'), { target: { value: 'ana@exemplo.com' } });
  fireEvent.change(screen.getByPlaceholderText('Mínimo 8 caracteres'), { target: { value: senha } });
  fireEvent.click(screen.getByRole('button', { name: 'Criar Operador' }));
}

describe('CreateOperatorModal — contrato de create-operator', () => {
  beforeEach(() => vi.clearAllMocks());

  // A validação da própria tela não tem teto de senha; o da edge é 72.
  it('não chama a edge com senha acima de 72 caracteres e mostra o motivo', async () => {
    preencher(`Aa1${'a'.repeat(70)}`);

    await waitFor(() => expect(showErrorToast).toHaveBeenCalled());
    expect(vi.mocked(showErrorToast).mock.calls[0][1]).toBe('A senha deve ter no máximo 72 caracteres');
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });

  it('envia o corpo original quando o contrato passa', async () => {
    preencher('Abcdef12');

    await waitFor(() =>
      expect(supabase.functions.invoke).toHaveBeenCalledWith('create-operator', {
        body: { full_name: 'Ana Souza', email: 'ana@exemplo.com', password: 'Abcdef12', phone: '' },
      }),
    );
  });
});
