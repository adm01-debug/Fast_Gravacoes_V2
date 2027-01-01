import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// #165 e #184-187 (dossie d06): a tela dizia "successo" sem fazer nada.
//   - excluir chamava DELETE em profiles, que nao tem policy: zero linhas,
//     nenhum erro, e o acesso continuava valendo;
//   - convidar chamava auth.admin.inviteUserByEmail, que nao existe no
//     navegador, e o onError mostrava "requer configuracao adicional".
// Estes testes falham se qualquer um dos dois voltar.

const rpc = vi.fn();
const invoke = vi.fn();
const upsert = vi.fn();
const deleteSpy = vi.fn();
const insertSpy = vi.fn();

const profiles = [
  { id: 'u-1', full_name: 'Ana Operadora', phone: '11 9', avatar_url: null, created_at: '2026-01-01' },
  // O enum app_role tem 4 valores; 'admin' existe em producao.
  { id: 'u-2', full_name: 'Bia Administradora', phone: '11 8', avatar_url: null, created_at: '2026-01-02' },
];
const roles = [
  { id: 'r-1', user_id: 'u-1', role: 'operator' as const },
  { id: 'r-2', user_id: 'u-2', role: 'admin' as const },
];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      // E152: a lista vem da visao (o telefone nao tem GRANT na tabela);
      // update/delete continuam indo na tabela `profiles`.
      if (table === 'profiles_com_telefone') {
        return {
          select: () => ({ order: () => Promise.resolve({ data: profiles, error: null }) }),
        };
      }
      if (table === 'profiles') {
        return {
          select: () => ({ order: () => Promise.resolve({ data: profiles, error: null }) }),
          delete: (...args: unknown[]) => { deleteSpy(...args); return { eq: () => Promise.resolve({ error: null }) }; },
          update: () => ({ eq: () => ({ select: () => Promise.resolve({ data: [], error: null }) }) }),
        };
      }
      return {
        select: () => Promise.resolve({ data: roles, error: null }),
        insert: (...args: unknown[]) => { insertSpy(...args); return { select: () => Promise.resolve({ data: [], error: null }) }; },
        upsert: (...args: unknown[]) => {
          upsert(...args);
          return { select: () => Promise.resolve({ data: [{ id: 'r-2' }], error: null }) };
        },
      };
    },
    rpc: (...args: unknown[]) => rpc(...args),
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
    auth: { admin: { inviteUserByEmail: vi.fn() } },
  },
}));

const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    success: (...a: unknown[]) => toastSuccess(...a),
    error: (...a: unknown[]) => toastError(...a),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'gestor-1' }, isAdmin: true }),
}));
// O reauth e um portao de MFA; aqui o foco e o que a tela faz DEPOIS dele.
vi.mock('@/contexts/ReauthContext', () => ({
  useReauth: () => ({ requireReauth: (_ctx: string, run: () => void) => run() }),
}));

import { UserManagement } from './UserManagement';

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <UserManagement />
    </QueryClientProvider>,
  );
}

describe('UserManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom nao implementa estas APIs do pointer; o Radix Select as chama ao
    // abrir. Mesmo ajuste de AlertScheduleModal.test.tsx:84.
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.releasePointerCapture = () => undefined;
    Element.prototype.scrollIntoView = () => undefined;
  });

  it('desativar acesso chama deactivate_user em vez de deletar o perfil', async () => {
    rpc.mockResolvedValue({ data: 1, error: null });
    const user = userEvent.setup();
    renderScreen();

    await user.click(await screen.findByLabelText('Desativar acesso de Ana Operadora'));
    await user.click(screen.getByRole('button', { name: 'Desativar acesso' }));

    await waitFor(() => expect(rpc).toHaveBeenCalledWith('deactivate_user', { p_user_id: 'u-1' }));
    // O DELETE silencioso era o bug: zero linhas, sucesso na tela.
    expect(deleteSpy).not.toHaveBeenCalled();
    // Confirma no aviso que o acesso caiu de fato (nao "removido").
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(expect.stringContaining('Acesso desativado')),
    );
  });

  it('N60: exportar dados do titular chama export_user_data e baixa o JSON', async () => {
    rpc.mockResolvedValue({ data: { titular_id: 'u-1', perfil: { id: 'u-1' } }, error: null });
    const criar = vi.fn(() => 'blob:dados');
    const revogar = vi.fn();
    Object.assign(URL, { createObjectURL: criar, revokeObjectURL: revogar });
    const user = userEvent.setup();
    renderScreen();

    await user.click(await screen.findByLabelText('Exportar dados pessoais de Ana Operadora'));

    await waitFor(() => expect(rpc).toHaveBeenCalledWith('export_user_data', { p_user_id: 'u-1' }));
    await waitFor(() => expect(criar).toHaveBeenCalledTimes(1));
    expect(revogar).toHaveBeenCalledWith('blob:dados');
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('Arquivo com os dados do titular gerado.'),
    );
  });

  it('N60: falha do servidor na exportacao mostra erro e nao baixa nada', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'MFA_REQUIRED' } });
    const criar = vi.fn(() => 'blob:dados');
    Object.assign(URL, { createObjectURL: criar, revokeObjectURL: vi.fn() });
    const user = userEvent.setup();
    renderScreen();

    await user.click(await screen.findByLabelText('Exportar dados pessoais de Ana Operadora'));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(expect.stringContaining('verificação em duas etapas')),
    );
    expect(criar).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('erro do servidor nao vira mensagem de sucesso', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'usuario nao possui vinculo ativo para desativar' } });
    const user = userEvent.setup();
    renderScreen();

    await user.click(await screen.findByLabelText('Desativar acesso de Ana Operadora'));
    await user.click(screen.getByRole('button', { name: 'Desativar acesso' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Este usuário já está sem acesso.'));
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('A.17.42: anonimizar exige digitar ANONIMIZAR e chama a edge delete-user-account', async () => {
    invoke.mockResolvedValue({
      data: {
        success: true,
        mensagem: 'Dados pessoais anonimizados: perfil, vínculos e e-mail de acesso.',
      },
      error: null,
    });
    const user = userEvent.setup();
    renderScreen();

    await user.click(await screen.findByLabelText('Anonimizar dados pessoais de Ana Operadora'));

    // Sem a confirmacao escrita nada acontece: a acao e irreversivel.
    await user.click(screen.getByRole('button', { name: 'Anonimizar dados' }));
    expect(invoke).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith('Digite ANONIMIZAR para confirmar.');

    await user.type(screen.getByLabelText(/Digite ANONIMIZAR/), 'ANONIMIZAR');
    await user.click(screen.getByRole('button', { name: 'Anonimizar dados' }));

    // A edge faz as duas metades (RPC + Auth); a tela nao apaga profiles nem
    // chama a RPC direto, senao o e-mail de login continuaria valendo.
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith('delete-user-account', { body: { userId: 'u-1' } }),
    );
    expect(rpc).not.toHaveBeenCalled();
    expect(deleteSpy).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(expect.stringContaining('anonimizados')),
    );
  });

  it('A.17.42: erro de MFA na anonimizacao aparece como orientacao, nao como sucesso', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: {
          json: async () => ({
            ok: false,
            error: {
              code: 'MFA_REQUIRED',
              message: 'Esta operação exige verificação em duas etapas (MFA).',
            },
          }),
        },
      },
    });
    const user = userEvent.setup();
    renderScreen();

    await user.click(await screen.findByLabelText('Anonimizar dados pessoais de Ana Operadora'));
    await user.type(screen.getByLabelText(/Digite ANONIMIZAR/), 'ANONIMIZAR');
    await user.click(screen.getByRole('button', { name: 'Anonimizar dados' }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(expect.stringContaining('verificação em duas etapas')),
    );
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('A.17.42: falha sem corpo na resposta da edge vira erro visivel, nunca sucesso', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: { message: 'Edge Function returned a non-2xx status code' },
    });
    const user = userEvent.setup();
    renderScreen();

    await user.click(await screen.findByLabelText('Anonimizar dados pessoais de Ana Operadora'));
    await user.type(screen.getByLabelText(/Digite ANONIMIZAR/), 'ANONIMIZAR');
    await user.click(screen.getByRole('button', { name: 'Anonimizar dados' }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        expect.stringContaining('Erro ao anonimizar: Edge Function returned a non-2xx status code'),
      ),
    );
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('criar acesso usa a edge function create-operator, nunca a admin API no navegador', async () => {
    invoke.mockResolvedValue({ data: { success: true, user: { id: 'novo-1', email: 'novo@x.com' } }, error: null });
    const user = userEvent.setup();
    renderScreen();

    await user.click(await screen.findByRole('button', { name: /Criar Acesso/ }));
    await user.type(screen.getByPlaceholderText('email@exemplo.com'), 'novo@x.com');
    await user.type(screen.getByPlaceholderText('Nome que aparece no sistema'), 'Novo Usuario');
    await user.type(screen.getByPlaceholderText(/Mín. 8 caracteres/), 'SenhaForte1');
    await user.click(screen.getByRole('button', { name: 'Criar acesso' }));

    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith('create-operator', {
        body: {
          email: 'novo@x.com',
          password: 'SenhaForte1',
          full_name: 'Novo Usuario',
          phone: undefined,
        },
      }),
    );
    // operator ja vem do trigger handle_new_user: nao escreve papel de novo.
    expect(upsert).not.toHaveBeenCalled();
    expect(toastSuccess).toHaveBeenCalledWith(expect.stringContaining('novo@x.com'));
  });

  it('falha ao criar o acesso mostra o motivo do servidor', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: { json: () => Promise.resolve({ error: 'A senha deve ter no mínimo 8 caracteres' }) },
      },
    });
    const user = userEvent.setup();
    renderScreen();

    await user.click(await screen.findByRole('button', { name: /Criar Acesso/ }));
    await user.type(screen.getByPlaceholderText('email@exemplo.com'), 'novo@x.com');
    await user.type(screen.getByPlaceholderText('Nome que aparece no sistema'), 'Novo Usuario');
    await user.type(screen.getByPlaceholderText(/Mín. 8 caracteres/), 'SenhaForte1');
    await user.click(screen.getByRole('button', { name: 'Criar acesso' }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        'Não foi possível criar o acesso: A senha deve ter no mínimo 8 caracteres',
      ),
    );
  });

  it('o papel admin aparece no cracha com rotulo em portugues', async () => {
    renderScreen();

    // Antes: roleLabels/roleColors nao tinham 'admin' e o cracha vinha sem texto.
    expect(await screen.findByText('Administrador')).toBeInTheDocument();
  });

  it('o seletor de papel da edicao oferece Administrador e mantem o papel atual', async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(await screen.findByLabelText('Editar Bia Administradora'));
    const seletor = screen.getAllByRole('combobox').pop()!;
    // O seletor precisa mostrar o papel atual: em branco, o dono escolheria
    // um dos outros tres e rebaixaria o administrador sem querer.
    expect(seletor).toHaveTextContent('Administrador');

    await user.click(seletor);
    expect(await screen.findByRole('option', { name: 'Administrador' })).toBeInTheDocument();
  });

  it('papel diferente de operador e aplicado ao usuario recem-criado', async () => {
    invoke.mockResolvedValue({ data: { success: true, user: { id: 'novo-2', email: 'ger@x.com' } }, error: null });
    const user = userEvent.setup();
    renderScreen();

    await user.click(await screen.findByRole('button', { name: /Criar Acesso/ }));
    await user.type(screen.getByPlaceholderText('email@exemplo.com'), 'ger@x.com');
    await user.type(screen.getByPlaceholderText('Nome que aparece no sistema'), 'Gerente Novo');
    await user.type(screen.getByPlaceholderText(/Mín. 8 caracteres/), 'SenhaForte1');
    // Radix Select: abre e escolhe Gerente.
    await user.click(screen.getAllByRole('combobox').pop()!);
    await user.click(await screen.findByRole('option', { name: 'Gerente' }));
    await user.click(screen.getByRole('button', { name: 'Criar acesso' }));

    await waitFor(() =>
      expect(upsert).toHaveBeenCalledWith(
        { user_id: 'novo-2', role: 'manager', is_active: true },
        { onConflict: 'user_id,role' },
      ),
    );
  });
});
