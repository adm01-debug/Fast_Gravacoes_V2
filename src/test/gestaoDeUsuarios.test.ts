import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * G-11 -- as duas acoes de gestao de usuarios mentiam para o gestor.
 *
 * "Convidar" chamava `supabase.auth.admin.inviteUserByEmail` do navegador, que
 * exige `service_role`: falhava sempre e o `onError` mostrava "requer
 * configuracao adicional", fechando o modal como se tivesse dado certo.
 *
 * "Remover" apagava em `public.profiles`, tabela sem policy de DELETE: o RLS
 * filtra as linhas, o comando afeta zero registros, nao devolve erro e o toast
 * de sucesso aparecia com o acesso do usuario ainda valido.
 *
 * Agora as duas passam pelas edge functions `invite-user` e `remove-user`.
 */

const mockInvoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } },
}));

import { convidarUsuario, removerUsuario } from '@/features/admin/services/userAdminService';

const erroHttp = (status: number, body: unknown) => ({
  message: `Edge Function returned a non-2xx status code`,
  context: new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
});

beforeEach(() => vi.clearAllMocks());

describe('convidar usuario', () => {
  it('chama a edge function invite-user com email, papel e nome', async () => {
    mockInvoke.mockResolvedValue({ data: { success: true, user: { id: 'u9', email: 'ana@ex.com' } }, error: null });

    const r = await convidarUsuario({ email: ' ana@ex.com ', role: 'coordinator', full_name: ' Ana ' });

    expect(mockInvoke).toHaveBeenCalledWith('invite-user', {
      body: { email: 'ana@ex.com', role: 'coordinator', full_name: 'Ana' },
    });
    expect(r).toEqual({ id: 'u9', email: 'ana@ex.com' });
  });

  it('nao deixa o navegador chamar a API administrativa do Auth', () => {
    // A chave publica nao tem permissao para `auth.admin.*`; se alguem voltar a
    // chamar direto do componente, este guarda acusa.
    const fonte = readFileSync(join(process.cwd(), 'src/components/settings/UserManagement.tsx'), 'utf8');
    expect(fonte).not.toMatch(/auth\.admin\./);
  });

  it('mostra a mensagem que a function devolveu (email ja cadastrado)', async () => {
    mockInvoke.mockResolvedValue({
      data: null,
      error: erroHttp(409, { error: 'Este email já possui acesso. Edite o papel no cadastro existente.' }),
    });
    await expect(convidarUsuario({ email: 'a@b.co', role: 'operator' })).rejects.toThrow(/já possui acesso/i);
  });

  it('recusa quando o servidor nao confirma o convite', async () => {
    mockInvoke.mockResolvedValue({ data: { success: true }, error: null });
    await expect(convidarUsuario({ email: 'a@b.co', role: 'operator' })).rejects.toThrow(/não confirmou/i);
  });
});

describe('remover usuario', () => {
  it('chama a edge function remove-user com o id', async () => {
    mockInvoke.mockResolvedValue({ data: { success: true }, error: null });
    await removerUsuario('11111111-2222-3333-4444-555555555555', 'outro-id');
    expect(mockInvoke).toHaveBeenCalledWith('remove-user', {
      body: { user_id: '11111111-2222-3333-4444-555555555555' },
    });
  });

  it('nao remove o proprio acesso nem chama o servidor', async () => {
    await expect(removerUsuario('mesmo-id', 'mesmo-id')).rejects.toThrow(/próprio acesso/i);
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('propaga a recusa do servidor em vez de dizer que removeu', async () => {
    mockInvoke.mockResolvedValue({
      data: null,
      error: erroHttp(409, { error: 'Este usuário possui registros vinculados e não pode ser excluído.' }),
    });
    await expect(removerUsuario('u1', 'u2')).rejects.toThrow(/registros vinculados/i);
  });

  it('nao apaga direto em profiles (tabela sem policy de DELETE)', () => {
    const fonte = readFileSync(join(process.cwd(), 'src/components/settings/UserManagement.tsx'), 'utf8');
    expect(fonte).not.toMatch(/from\('profiles'\)\s*\.delete\(/);
  });
});
