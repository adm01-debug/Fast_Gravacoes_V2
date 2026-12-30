import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useReauth } from '@/contexts/ReauthContext';
import { newPasswordSchema } from '@/lib/passwordPolicy';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { toast } from 'sonner';
import { z } from 'zod';
import { KeyRound, Loader2 } from 'lucide-react';

const formSchema = z
  .object({
    password: newPasswordSchema(),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'As senhas não coincidem',
  });

/**
 * Troca de senha estando logado.
 *
 * O fluxo de "esqueci minha senha" (ResetPasswordPage) só existe para quem está
 * fora da conta. Sem esta tela, um usuário autenticado que suspeitasse de
 * vazamento não tinha como trocar a própria senha sem sair e pedir o e-mail.
 * A senha atual é exigida antes (ReauthContext), porque uma sessão esquecida
 * aberta em outro computador também poderia trocar a senha.
 */
export function ChangePasswordCard() {
  const { requireReauth } = useReauth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  const limpar = () => {
    setPassword('');
    setConfirmPassword('');
    setErrors({});
  };

  const salvar = async () => {
    const { error } = await supabase.auth.updateUser({ password });
    setIsSaving(false);
    if (error) {
      toast.error('Não foi possível alterar a senha', { description: error.message });
      return;
    }
    limpar();
    toast.success('Senha alterada com sucesso');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const parsed = formSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0]) fieldErrors[String(issue.path[0])] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    requireReauth('change_password', () => {
      setIsSaving(true);
      void salvar();
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <KeyRound className="h-4 w-4" />
          Alterar senha
        </CardTitle>
        <CardDescription>
          Troque a senha desta conta. Você precisará confirmar a senha atual.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="nova-senha">Nova senha</Label>
            <PasswordInput
              id="nova-senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              aria-invalid={!!errors.password}
              disabled={isSaving}
            />
            {errors.password && (
              <p className="text-xs text-destructive" role="alert">{errors.password}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirmar-nova-senha">Confirmar nova senha</Label>
            <PasswordInput
              id="confirmar-nova-senha"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              aria-invalid={!!errors.confirmPassword}
              disabled={isSaving}
            />
            {errors.confirmPassword && (
              <p className="text-xs text-destructive" role="alert">{errors.confirmPassword}</p>
            )}
          </div>
          <Button type="submit" disabled={isSaving || !password || !confirmPassword}>
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Salvando…
              </>
            ) : (
              'Alterar senha'
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}