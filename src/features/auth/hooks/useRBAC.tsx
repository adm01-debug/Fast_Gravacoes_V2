import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { AppRole } from '../types/auth.types';
import { ROLE_PERMISSIONS } from '../permissions';

export interface RBACResult {
  // Permission checks
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  hasAllPermissions: (permissions: string[]) => boolean;

  // Role checks
  role: AppRole | null;
  isCoordinator: boolean;
  isManager: boolean;
  isOperator: boolean;
  isAdmin: boolean;

  // All permissions for current role
  permissions: string[];

  // Loading state
  isLoading: boolean;

  // Estado do fetch de permissoes no banco (false quando desabilitado ou
  // quando o runtime nao consulta, ex.: admin). Separado de isLoading (auth)
  // para o gate de rota aguardar o banco em vez de decidir com o mapa estatico.
  isPermissionLoading: boolean;
}

export function useRBAC(options?: { enabled?: boolean }): RBACResult {
  const enabled = options?.enabled !== false;
  const { role, isCoordinator, isManager, isOperator, isAdmin, isLoading } = useAuth();
  // Sem role nao ha o que consultar (nao autenticado ou role indisponivel apos o
  // boot), admin tem bypass total no runtime e com enabled=false nenhuma rota
  // pede permissao.
  const consultaBanco = enabled && !!role && role !== 'admin';
  const queryClient = useQueryClient();
  const queryKey = ['rbac-role-permissions', role];
  const consulta = useQuery({
    queryKey,
    enabled: consultaBanco && !isLoading,
    queryFn: async (): Promise<string[] | null> => {
      try {
        const { data, error } = await supabase
          .from('role_permissions')
          .select('permission')
          .eq('role', role as AppRole)
          // A.17.3: is_granted e a forma de revogar sem apagar a linha; sem o
          // filtro, permissao marcada como nao concedida continuava valendo.
          .eq('is_granted', true);
        if (error) throw error;
        return (data || []).map(p => p.permission);
      } catch {
        // Fallback para o mapa estatico em caso de falha/erro de rede. Se outra
        // instancia montada ja leu o banco, a leitura dela continua valendo: a
        // reconsulta que falha nao pode mudar a decisao do gate de rota.
        return queryClient.getQueryData<string[] | null>(queryKey) ?? null;
      }
    },
    // Autorizacao nao fica em cache entre telas, e offline a consulta precisa
    // rodar (e cair no fallback) em vez de ficar pausada travando o gate.
    staleTime: 0,
    gcTime: 0,
    retry: false,
    networkMode: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  // Banco e a fonte primaria da autorizacao (tela de permissoes tem efeito real).
  const dbPermissions = consultaBanco ? consulta.data ?? null : null;
  // O gate de rota aguarda a sessao e depois o banco, em vez de decidir cedo com
  // o mapa estatico (fallback de rede, nao decisao).
  const isPermissionLoading = isLoading ? enabled : consultaBanco && consulta.isPending;

  const permissions = useMemo(() => {
      if (!role) return [];
    // Banco é a fonte autoritativa: permissões revogadas na tela de
    // PermissionManager têm efeito real. O mapa estático só entra como fallback
    // quando a consulta ao banco falha (dbPermissions === null) -- deixou de
    // ser somado ao banco (etapa 234/AUT-07): o seed de role_permissions
    // (20261122010000) já contém o conteúdo do mapa, então a união anulava a
    // revogação. O mapa continua no código como reserva.
    const base = enabled && dbPermissions !== null ? dbPermissions : (ROLE_PERMISSIONS[role] || []);
    // Standardize all permissions to use ":" instead of "." and remove duplicates
    return Array.from(new Set(base.map((p) => p.replace(/\./g, ':'))));
  }, [dbPermissions, role, enabled]);

  const resourceMatch = useMemo(() => {
    return (permission: string): boolean => {
          const [resource] = permission.replace(/\./g, ':').split(':');
      return permissions.includes(`${resource}:all`);
    };
  }, [permissions]);

  const hasPermission = useMemo(() => {
    return (permission: string): boolean => {
      if (!role) return false;
      if (role === 'admin') return true;
      const target = permission.replace(/\./g, ':');
      return permissions.includes(target) || resourceMatch(permission);
    };
  }, [role, permissions, resourceMatch]);

  const hasAnyPermission = useMemo(() => {
    return (permissionList: string[]): boolean => {
      if (!role) return false;
      if (role === 'admin') return true;
      return permissionList.some(p => permissions.includes(p) || resourceMatch(p));
    };
  }, [role, permissions, resourceMatch]);

  const hasAllPermissions = useMemo(() => {
    return (permissionList: string[]): boolean => {
      if (!role) return false;
      if (role === 'admin') return true;
      return permissionList.every(p => permissions.includes(p) || resourceMatch(p));
    };
  }, [role, permissions, resourceMatch]);

  return {
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    role,
    isCoordinator,
    isManager,
    isOperator,
    isAdmin,
    permissions,
    isLoading,
    isPermissionLoading,
  };
}

// Component for conditional rendering based on permissions
interface PermissionGateProps {
  permission?: string;
  permissions?: string[];
  requireAll?: boolean;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function PermissionGate({
  permission,
  permissions,
  requireAll = false,
  fallback = null,
  children,
}: PermissionGateProps) {
  const { hasPermission, hasAnyPermission, hasAllPermissions, isPermissionLoading } = useRBAC();

  if (isPermissionLoading) return null;

  let hasAccess: boolean;

  if (permission) {
    hasAccess = hasPermission(permission);
  } else if (permissions) {
    hasAccess = requireAll ? hasAllPermissions(permissions) : hasAnyPermission(permissions);
  } else {
    hasAccess = true;
  }

  return hasAccess ? <>{children}</> : <>{fallback}</>;
}

// Component for role-based rendering
interface RoleGateProps {
  roles: AppRole[];
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function RoleGate({ roles, fallback = null, children }: RoleGateProps) {
  const { role, isLoading } = useRBAC();

  if (isLoading) return null;

  const hasRole = role && roles.includes(role);

  return hasRole ? <>{children}</> : <>{fallback}</>;
}

export default useRBAC;
