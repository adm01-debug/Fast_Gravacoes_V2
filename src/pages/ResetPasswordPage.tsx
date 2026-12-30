import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Loader2, KeyRound, Check, Eye, EyeOff } from 'lucide-react';
import { z } from 'zod';
import { newPasswordSchema } from '@/lib/passwordPolicy';
import { PasswordStrengthIndicator } from '@/components/auth/PasswordStrengthIndicator';
import { SkipLinks } from '@/components/accessibility';

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isValidSession, setIsValidSession] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  const passwordSchema = z.object({
    password: newPasswordSchema(t),
    confirmPassword: z.string(),
  }).refine(data => data.password === data.confirmPassword, {
    message: t('auth.passwordMismatch'),
    path: ['confirmPassword'],
  });

  useEffect(() => {
    // Check if we have a valid recovery session
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();

      // Check URL for recovery token (hash fragment)
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      const accessToken = hashParams.get('access_token');
      const type = hashParams.get('type');

      // `invite` e o tipo do link do convite de usuario (painel de Auth do
      // Supabase): o convidado define a primeira senha nesta mesma tela.
      if ((type === 'recovery' || type === 'invite') && accessToken) {
        // Set the session from the recovery token
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: hashParams.get('refresh_token') || '',
        });

        if (!error) {
          setIsValidSession(true);
        } else {
          toast.error(t('auth.invalidResetLink', 'Link de redefinição inválido ou expirado'));
          setTimeout(() => navigate('/auth'), 2000);
        }
      } else if (session) {
        // Already have a session (maybe from email link click)
        setIsValidSession(true);
      } else {
        toast.error(t('auth.invalidResetLink', 'Link de redefinição inválido ou expirado'));
        setTimeout(() => navigate('/auth'), 2000);
      }

      setIsCheckingSession(false);
    };

    checkSession();
  }, [navigate, t]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    try {
      passwordSchema.parse({ password, confirmPassword });
    } catch (err) {
      if (err instanceof z.ZodError) {
        const fieldErrors: Record<string, string> = {};
        err.issues.forEach(e => {
          if (e.path[0]) fieldErrors[String(e.path[0])] = e.message;
        });
        setErrors(fieldErrors);
        return;
      }
    }

    setIsLoading(true);

    const { error } = await supabase.auth.updateUser({
      password: password,
    });

    if (error) {
      toast.error(t('errors.generic'));
      setIsLoading(false);
      return;
    }

    setIsSuccess(true);
    toast.success(t('auth.passwordUpdated', 'Senha atualizada com sucesso!'));

    // Sign out and redirect to login
    await supabase.auth.signOut();
    setTimeout(() => navigate('/auth'), 2000);
  };

  if (isCheckingSession) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-primary/5">
        <div className="text-center space-y-4">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="text-muted-foreground">{t('common.loading')}</p>
        </div>
      </main>
    );
  }

  if (!isValidSession) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-primary/5">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6 text-center">
            <p className="text-muted-foreground">{t('auth.invalidResetLink', 'Link inválido ou expirado')}</p>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (isSuccess) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6">
            <div className="text-center space-y-4">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30">
                <Check className="h-8 w-8 text-green-600 dark:text-green-400" />
              </div>
              <h2 className="text-xl font-semibold">{t('auth.passwordUpdated', 'Senha atualizada!')}</h2>
              <p className="text-muted-foreground">
                {t('auth.redirectingToLogin', 'Redirecionando para o login...')}
              </p>
            </div>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4 relative overflow-hidden">
      {/* A.18.90: rota publica fora do MainLayout — sem skip link quem usa
          teclado tabulava os enfeites de fundo antes de achar o formulario. */}
      <SkipLinks links={[{ id: 'skip-main', label: 'Ir para o formulário de nova senha', target: '#main-content' }]} />
      {/* Background decorations */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-accent/10 rounded-full blur-3xl" />
      </div>

      <Card id="main-content" tabIndex={-1} className="w-full max-w-md relative z-10">
        <CardHeader className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-gradient-to-br from-primary to-accent mx-auto mb-2">
            <KeyRound className="h-7 w-7 text-white" />
          </div>
          {/* A.18.38: CardTitle era h3; a pagina nao tinha h1. */}
          <CardTitle><h1>{t('auth.resetPassword')}</h1></CardTitle>
          <CardDescription>
            {t('auth.enterNewPassword', 'Digite sua nova senha')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="password">{t('auth.newPassword', 'Nova senha')}</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <Eye className="h-4 w-4 text-muted-foreground" />
                  )}
                </Button>
              </div>
              {errors.password && (
                <p className="text-xs text-destructive animate-fade-in">{errors.password}</p>
              )}
              <p className="text-xs text-muted-foreground">
                {t('auth.passwordRequirements', 'Mínimo 8 caracteres, 1 minúscula, 1 maiúscula e 1 número')}
              </p>
              {/* A.15.43: mesma tela de criar operador mostra a forca da senha;
                  aqui, onde a senha e definida sem ninguem ao lado, ficava so
                  uma regra em texto. */}
              <PasswordStrengthIndicator password={password} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirm-password">{t('auth.confirmPassword')}</Label>
              <div className="relative">
                <Input
                  id="confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isLoading}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                  aria-label={showConfirmPassword ? 'Ocultar confirmação de senha' : 'Mostrar confirmação de senha'}
                  aria-label={showConfirmPassword ? 'Ocultar confirmação de senha' : 'Mostrar confirmação de senha'}
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <Eye className="h-4 w-4 text-muted-foreground" />
                  )}
                </Button>
              </div>
              {errors.confirmPassword && (
                <p className="text-xs text-destructive animate-fade-in">{errors.confirmPassword}</p>
              )}
            </div>

            <Button type="submit" variant="gradient" className="w-full h-11" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t('common.loading')}
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4 mr-2" />
                  {t('auth.updatePassword', 'Atualizar senha')}
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="link"
              className="w-full"
              onClick={() => navigate('/auth')}
            >
              {t('auth.backToLogin', 'Voltar ao login')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
