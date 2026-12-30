import { supabase } from '@/integrations/supabase/client';

/**
 * G-11: convidar usuario e operacao administrativa e precisa da `service_role`,
 * que nao pode existir no bundle do navegador.
 *
 * Antes desta camada a tela chamava `supabase.auth.admin.*` (que sempre falha
 * com a chave publica). O convite passa a ir pela edge function `invite-user`,
 * que confere papel e AAL2 no servidor e envia o link por email.
 *
 * A remocao de usuario NAO usa este servico: o hard delete proposto no G-11 foi
 * substituido na `main` por "Desativar acesso" (apaga os vinculos e preserva o
 * historico), que nao depende de `service_role`.
 */
export type PapelGerenciado = 'operator' | 'coordinator' | 'manager';

/** Extrai a mensagem que a edge function devolveu no corpo do erro HTTP. */
async function mensagemDaFunction(error: unknown, padrao: string): Promise<string> {
  const contexto = (error as { context?: Response } | null)?.context;
  if (contexto && typeof contexto.json === 'function') {
    try {
      const corpo: unknown = await contexto.json();
      const mensagem = (corpo as { error?: unknown } | null)?.error;
      if (typeof mensagem === 'string' && mensagem.trim()) return mensagem;
    } catch {
      // Corpo nao-JSON (ex.: 502 do gateway): fica a mensagem padrao.
    }
  }
  const texto = (error as { message?: string } | null)?.message;
  return texto && texto.trim() ? texto : padrao;
}

export interface ConviteUsuario {
  email: string;
  role: PapelGerenciado;
  full_name?: string;
}

export async function convidarUsuario({
  email,
  role,
  full_name,
}: ConviteUsuario): Promise<{ id: string; email: string | undefined }> {
  const { data, error } = await supabase.functions.invoke('invite-user', {
    body: { email: email.trim(), role, full_name: full_name?.trim() || undefined },
  });
  if (error) throw new Error(await mensagemDaFunction(error, 'Não foi possível enviar o convite.'));
  const usuario = (data as { user?: { id?: string; email?: string } } | null)?.user;
  if (!usuario?.id) throw new Error('O servidor não confirmou o envio do convite. Tente novamente.');
  return { id: usuario.id, email: usuario.email };
}