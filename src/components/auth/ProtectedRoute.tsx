import { ReactNode, useEffect, useRef } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth, AppRole, useAuthenticatorAssuranceLevel, useRBAC } from '@/features/auth';
import { logger } from '@/lib/logger';
import { AlertTriangle, ArrowLeft, Loader2, RefreshCw, ShieldOff } from 'lucide-react';
import { Spinner } from '@/components/loading';
import { Button } from '@/components/ui/button';
import { useFeatureFlags } from '@/features/admin/hooks/useFeatureFlags';

const ROLE_LABEL: Record<AppRole, string> = {
  admin: 'Administrador',
  manager: 'Gestor',
  coordinator: 'Coordenador',
  operator: 'Operador',
};

function AccessDeniedRedirect({
  role,
  allowedRoles,
  requiredPermission,
  path,
  to,
}: {
  role: AppRole;
  allowedRoles?: AppRole[];
  requiredPermission?: string;
  path: string;
  to: string;
}) {
  const notified = useRef(false);
  useEffect(() => {
    if (notified.current) return;
    notified.current = true;
    const needed = requiredPermission
      ? `permissão: ${requiredPermission}`
      : `perfil: ${(allowedRoles || []).map((r) => ROLE_LABEL[r] ?? r).join(', ')}`;
    toast.error('Acesso restrito', {
      description: `Esta área requer ${needed}. Seu perfil atual (${ROLE_LABEL[role] ?? role}) não tem permissão. Fale com um administrador para solicitar acesso.`,
      duration: 8000,
    });
    logger.warn('Access denied: role not allowed', { role, allowedRoles, requiredPermission, path }, 'ProtectedRoute');
  }, [role, allowedRoles, requiredPermission, path]);
  // #161: antes havia só toast + redirect. O aviso sumia em segundos e a
  // pessoa ficava sem saber onde está nem como pedir acesso — o link recebido
  // (e-mail, chat) parecia simplesmente "não funcionar".
  return <AccessDeniedScreen role={role} allowedRoles={allowedRoles} requiredPermission={requiredPermission} to={to} />;
}

function AccessDeniedScreen({
  role,
  allowedRoles,
  requiredPermission,
  to,
}: {
  role: AppRole;
  allowedRoles?: AppRole[];
  requiredPermission?: string;
  to: string;
}) {
  const navigate = useNavigate();
  const perfilAtual = ROLE_LABEL[role] ?? role;
  const necessario = requiredPermission
    ? `a permissão "${requiredPermission}"`
    : `o perfil ${(allowedRoles || []).map((r) => ROLE_LABEL[r] ?? r).join(' ou ')}`;

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div
        className="max-w-md w-full rounded-lg border border-destructive/30 bg-card p-6 text-center space-y-4"
        role="alert"
        aria-labelledby="sem-acesso-titulo"
      >
        <ShieldOff className="h-10 w-10 mx-auto text-destructive" aria-hidden="true" />
        <div className="space-y-1">
          <h1 id="sem-acesso-titulo" className="text-lg font-semibold">Sem acesso a esta área</h1>
          <p className="text-sm text-muted-foreground">
            Esta página exige {necessario}. Seu perfil atual é <strong>{perfilAtual}</strong>.
          </p>
          <p className="text-sm text-muted-foreground">
            Se você precisa entrar aqui, peça a um administrador para ajustar suas permissões em
            Configurações › Usuários.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            onClick={() => { if (window.history.length > 1) navigate(-1); else navigate(to, { replace: true }); }}
            variant="outline"
            className="w-full sm:flex-1"
            type="button"
          >
            <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
            Voltar
          </Button>
          <Button onClick={() => navigate(to, { replace: true })} className="w-full sm:flex-1" type="button">
            Ir para a página inicial
          </Button>
        </div>
      </div>
    </div>
  );
}

function MfaEnrollmentRedirect({ role, path }: { role: AppRole; path: string }) {
  const notified = useRef(false);
  useEffect(() => {
    if (notified.current) return;
    notified.current = true;
    toast.warning('Configuração de MFA obrigatória', {
      description:
        `Por segurança, o perfil ${ROLE_LABEL[role] ?? role} exige verificação em duas etapas. ` +
        'Configure o MFA agora em Configurações → Segurança para continuar usando o sistema.',
      duration: 10000,
    });
    logger.warn('Elevated role without verified MFA factor — redirecting to enrollment', {
      role,
      path,
    }, 'ProtectedRoute');
  }, [role, path]);
  return <Navigate to="/mfa-enrollment" state={{ from: path, mfaEnrollmentRequired: true }} replace />;
}

// Etapa 095: papel que não chegou (rede lenta, timeout de 6s no
// AuthProvider) não é o mesmo que "sem permissão". Antes, a rota mandava a
// pessoa para a home sem explicação e ela perdia o acesso até recarregar.
function RoleLoadFailure({ path, onRetry }: { path: string; onRetry: () => void }) {
  const attempted = useRef(false);
  useEffect(() => {
    if (attempted.current) return;
    attempted.current = true;
    logger.error('Role load failed for protected route', { path }, 'ProtectedRoute');
  }, [path]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="max-w-md w-full rounded-lg border border-destructive/30 bg-card p-6 text-center space-y-4">
        <AlertTriangle className="h-10 w-10 mx-auto text-destructive" aria-hidden="true" />
        <div className="space-y-1">
          <h1 className="text-lg font-semibold">Não foi possível confirmar seu perfil de acesso</h1>
          <p className="text-sm text-muted-foreground">
            A verificação demorou mais que o esperado. Isso costuma ser instabilidade de conexão —
            tente novamente; se persistir, avise um administrador.
          </p>
        </div>
        <Button onClick={onRetry} className="w-full" type="button">
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
          Tentar novamente
        </Button>
      </div>
    </div>
  );
}

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: AppRole[];
  requiredPermission?: string;
}

export function ProtectedRoute({ children, allowedRoles, requiredPermission }: ProtectedRouteProps) {
  const { user, role, isLoading, roleLoadFailed, refetchUserData } = useAuth();
  // Rotas que so exigem perfil nao disparam query de permissoes (F-007):
  // enabled=false usa o mapa estatico e pula a consulta ao banco.
  const { hasPermission, isPermissionLoading: rbacLoading } = useRBAC({
    enabled: Boolean(requiredPermission),
  });
  const { checked: aalChecked, needsMfaChallenge, hasNoVerifiedFactor } = useAuthenticatorAssuranceLevel();
  // Flag de runtime `mfa_totp_enabled` (tabela feature_flags): desligar a flag
  // e o jeito de suspender a exigencia de MFA sem deploy. Valor padrao true
  // preserva o comportamento anterior quando a tabela nao responde.
  const { isEnabled: isFlagEnabled } = useFeatureFlags();
  const exigirMfa = isFlagEnabled('mfa_totp_enabled', true);
  const location = useLocation();

  // Log rendering path in development
  if (import.meta.env.DEV) {
    logger.debug('Rendering path:', {
      path: location.pathname,
      hasUser: !!user,
      role,
      isLoading,
      allowedRoles
    }, 'ProtectedRoute');
  }

  if (isLoading || (user && !aalChecked) || (requiredPermission && rbacLoading)) {

    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <Spinner size="lg" variant="primary" className="mx-auto" />
          <p className="text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    logger.info('No user session, redirecting to /auth', { path: location.pathname }, 'ProtectedRoute');
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  // A session (AAL1) does not by itself prove MFA was completed. If the
  // account has a verified MFA factor and this session hasn't stepped up to
  // aal2, send the user back to /auth — which shows the MFA challenge for an
  // existing session — instead of rendering protected content. Without this,
  // MFA was enforced only by AuthPage's own UI flow and could be bypassed by
  // navigating straight to any protected route right after password sign-in.
  if (needsMfaChallenge) {
    logger.info('Session has not completed MFA (aal1), redirecting to /auth', { path: location.pathname }, 'ProtectedRoute');
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  // Etapa 7 do plano-mestre: papéis elevados (admin/manager/coordinator)
  // precisam de um fator MFA VERIFICADO — não apenas do desafio de login.
  // Sem fator não há desafio possível: encaminhar ao enrollment guiado.
  // Aplica-se ANTES do bypass de admin: o bypass cobre autorização de rotas,
  // não requisitos de autenticação forte.
  const isElevatedRole = role === 'admin' || role === 'manager' || role === 'coordinator';
  // Excluir a rota dedicada evita loop sem liberar toda a superfície de
  // configurações administrativas antes do enrollment.
  if (
    isElevatedRole &&
    exigirMfa &&
    aalChecked &&
    hasNoVerifiedFactor &&
    location.pathname !== '/mfa-enrollment'
  ) {
    return <MfaEnrollmentRedirect role={role} path={location.pathname} />;
  }

  // Role-based access control
  // If role is strictly admin, bypass all other checks
  if (role === 'admin') {
    return <>{children}</>;
  }

  // If role verification finished without a valid role, do not keep users stuck
  // on the permission loader. Redirect to the safest available authenticated route.
  if ((allowedRoles || requiredPermission) && role === null) {
    if (roleLoadFailed) {
      return <RoleLoadFailure path={location.pathname} onRetry={() => { void refetchUserData(); }} />;
    }
    logger.warn('Role unavailable after auth loading completed', {
      path: location.pathname,
      allowedRoles,
      requiredPermission,
    }, 'ProtectedRoute');
    return <Navigate to="/" replace />;
  }

  if (allowedRoles && role && !allowedRoles.includes(role)) {
    const to = role === 'operator' ? '/operator' : '/';
    return (
      <AccessDeniedRedirect
        role={role}
        allowedRoles={allowedRoles}
        path={location.pathname}
        to={to}
      />
    );
  }

  // Permission gate: when a required permission is defined, the RBAC runtime
  // (banco-autoritativo) decides access, not the static role list.
  if (requiredPermission && !rbacLoading && !hasPermission(requiredPermission)) {
    const to = role === 'operator' ? '/operator' : '/';
    return (
      <AccessDeniedRedirect
        role={role as AppRole}
        requiredPermission={requiredPermission}
        path={location.pathname}
        to={to}
      />
    );
  }

  return <>{children}</>;
}
