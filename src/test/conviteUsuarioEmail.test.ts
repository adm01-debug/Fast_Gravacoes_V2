import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * G-11 -- "Convidar usuario" nao existia de verdade.
 *
 * A tela chamava `supabase.auth.admin.inviteUserByEmail` do navegador, que exige
 * `service_role`: falhava sempre e o `onError` mostrava "requer configuracao
 * adicional", fechando o modal como se tivesse dado certo. O caminho que sobrou
 * (create-operator) obriga o gestor a inventar uma senha e entregar por fora.
 *
 * O convite por email passa pela edge function `invite-user`, que envia o link
 * (cai em /reset-password, type=invite) e aplica o papel escolhido no servidor.
 */

const mockInvoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } },
}));

import { convidarUsuario } from '@/features/admin/services/userAdminService';

const erroHttp = (status: number, body: unknown) => ({
  message: 'Edge Function returned a non-2xx status code',
  context: new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
});

beforeEach(() => vi.clearAllMocks());

describe('convidar usuario por email', () => {
  it('chama a edge function invite-user com email, papel e nome normalizados', async () => {
    mockInvoke.mockResolvedValue({ data: { success: true, user: { id: 'u9', email: 'ana@ex.com' } }, error: null });

    const r = await convidarUsuario({ email: ' ana@ex.com ', role: 'coordinator', full_name: ' Ana ' });

    expect(mockInvoke).toHaveBeenCalledWith('invite-user', {
      body: { email: 'ana@ex.com', role: 'coordinator', full_name: 'Ana' },
    });
    expect(r).toEqual({ id: 'u9', email: 'ana@ex.com' });
  });

  it('nao manda nome vazio como string em branco', async () => {
    mockInvoke.mockResolvedValue({ data: { success: true, user: { id: 'u1', email: 'a@b.co' } }, error: null });
    await convidarUsuario({ email: 'a@b.co', role: 'operator', full_name: '   ' });
    expect(mockInvoke).toHaveBeenCalledWith('invite-user', {
      body: { email: 'a@b.co', role: 'operator', full_name: undefined },
    });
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

describe('guarda de fonte: o convite nao volta para o navegador', () => {
  const fonte = readFileSync(join(process.cwd(), 'src/components/settings/UserManagement.tsx'), 'utf8');

  it('nenhum auth.admin.* na tela', () => {
    expect(fonte).not.toMatch(/auth\.admin\./);
  });

  it('a tela oferece o modo de convite por email e usa o servico', () => {
    expect(fonte).toMatch(/Convidar por email/);
    expect(fonte).toMatch(/convidarUsuario/);
  });
});