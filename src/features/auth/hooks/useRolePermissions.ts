/* eslint-disable react-hooks/set-state-in-effect --
   Effects nesse arquivo sincronizam com sistemas externos legítimos
   (URL params, localStorage, timers, subscriptions Supabase realtime,
   matchMedia, event listeners DOM, deep-linking) e não são estado
   derivado. A cascata é intencional para refletir mudanças externas. */
import { useState, useCallback, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import { showErrorToast } from '@/lib/errorHandling';
import type { AppRole } from '../types/auth.types';
import { ROLE_PERMISSIONS } from '../permissions';

export function useRolePermissions(role: AppRole | null) {
  const [permissions, setPermissions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  // true quando a lista exibida NAO veio do banco (fallback estatico depois de
  // falha na consulta). A tela nao pode tratar esse estado como estado real
  // nem deixar editar permissao em cima dele.
  const [isStale, setIsStale] = useState(false);

  const fetchPermissions = useCallback(async (selectedRole: AppRole) => {
    if (!selectedRole) return;
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('role_permissions')
        .select('permission')
        .eq('role', selectedRole)
        .eq('is_granted', true);

      if (error) throw error;
      setPermissions((data || []).map(p => p.permission));
      setIsStale(false);
    } catch (error: unknown) {
      logger.error('Error fetching permissions', error, 'useRolePermissions');
      // Fallback to static permissions from useRBAC
      if (selectedRole && ROLE_PERMISSIONS[selectedRole]) {
              setPermissions([...ROLE_PERMISSIONS[selectedRole]]);
      } else {
        setPermissions([]);
      }
      setIsStale(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (role) {
      fetchPermissions(role);
    }
  }, [role, fetchPermissions]);

  const togglePermission = async (targetRole: AppRole, permissionStr: string) => {
    // Sem leitura do banco, `permissions` e o mapa estatico: um DELETE/INSERT
    // decidido por ele escreve em cima de dado falso. A recusa fica aqui para
    // valer para qualquer consumidor do hook, nao so para a tela.
    if (isStale) {
      toast.error('Permissão não alterada: os dados exibidos não vieram do banco');
      return;
    }
    setIsSaving(true);
    const isEnabled = permissions.includes(permissionStr);
    try {
      if (isEnabled) {
        // DELETE barrado pela policy (apenas 'coordinator' em
        // role_permissions) volta 204 com 0 linhas e sem erro: sem o
        // .select() a tela confirmava uma revogação que não aconteceu.
        // A.17.3: revogar nao apaga a linha - marca is_granted=false, que e o
        // que o runtime filtra. Assim a concessao pode ser refeita sem violar
        // o UNIQUE(role, permission) e o historico do papel nao se perde.
        const { data, error } = await supabase
          .from('role_permissions')
          .update({ is_granted: false })
          .match({ role: targetRole, permission: permissionStr })
          .select('permission');
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('Nenhuma permissão foi revogada. Apenas coordenadores podem alterar permissões.');
        }
        setPermissions(prev => prev.filter(p => p !== permissionStr));
      } else {
        const [resource, action = 'read'] = permissionStr.split(':');
        // Upsert: a linha revogada continua existindo com is_granted=false.
        const { data, error } = await supabase
          .from('role_permissions')
          .upsert({
            role: targetRole,
            permission: permissionStr,
            resource,
            action,
            is_granted: true,
          }, { onConflict: 'role,permission' })
          .select('permission');
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('Nenhuma permissao foi concedida. Apenas coordenadores podem alterar permissoes.');
        }
        setPermissions(prev => [...prev, permissionStr]);
      }
      toast.success('Permissão atualizada');
    } catch (error: unknown) {
      showErrorToast(
        error instanceof Error ? error : new Error(String(error)),
        error instanceof Error ? error.message : 'Erro ao atualizar permissão'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const hasPermission = useCallback((permissionStr: string): boolean => {
    if (!role) return false;
    if (permissions.includes('admin:all')) return true;
    
    const [resource] = permissionStr.split(':');
    if (permissions.includes(`${resource}:all`)) return true;
    
    return permissions.includes(permissionStr);
  }, [role, permissions]);

  return {
    permissions,
    isLoading,
    isSaving,
    isStale,
    fetchPermissions,
    togglePermission,
    hasPermission
  };
}
