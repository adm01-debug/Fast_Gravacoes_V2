import { useState, useMemo, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/lib/queryConfig';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/features/auth';
import type { AppRole } from '@/features/auth';
import { useReauth } from '@/contexts/ReauthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button, LoadingButton } from "@/components/ui/button";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { Users, UserPlus, Mail, Shield, ShieldOff, Trash2, Edit, Loader2, Search, UserX, FileDown } from 'lucide-react';

interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  created_at: string;
}

interface UserRole {
  id: string;
  user_id: string;
  role: AppRole;
}

// Os quatro valores do enum app_role. 'admin' existe em producao e precisa
// aparecer com rotulo e cor, senao o cracha fica mudo e o seletor em branco
// convida a rebaixar o administrador sem querer.
const roleLabels: Record<AppRole, string> = {
  operator: 'Operador',
  coordinator: 'Coordenador',
  manager: 'Gerente',
  admin: 'Administrador',
};

const roleColors: Record<AppRole, string> = {
  operator: 'bg-blue-500/10 text-blue-500',
  coordinator: 'bg-purple-500/10 text-purple-500',
  manager: 'bg-warning/10 text-warning',
  admin: 'bg-red-500/10 text-red-500',
};

export function UserManagement() {
  const campoUid = useId();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  // `isAdmin` decide o botao de anonimizacao: acao irreversivel e so de admin.
  const { user: currentUser, isAdmin: isAdminViewer } = useAuth();
  const { requireReauth } = useReauth();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUser, setSelectedUser] = useState<Profile | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  // A.17.42 (LGPD): anonimizar e separado e irreversivel -- dialogo proprio,
  // com confirmacao escrita, para nao ser confundido com "desativar acesso".
  const [showAnonymizeDialog, setShowAnonymizeDialog] = useState(false);
  // A.15.27/A.15.29: break-glass de MFA - admin que perdeu o celular fica em
  // aal1 e nao consegue escrever em lugar nenhum. Outro admin em aal2 limpa
  // os fatores dele daqui (edge `admin-reset-mfa` faz a checagem no servidor).
  const [showResetMfaDialog, setShowResetMfaDialog] = useState(false);
  const [resetMfaConfirmacao, setResetMfaConfirmacao] = useState('');
  const [anonymizeConfirmacao, setAnonymizeConfirmacao] = useState('');
  const [showInviteModal, setShowInviteModal] = useState(false);

  const [editForm, setEditForm] = useState({ full_name: '', phone: '', role: '' as AppRole | '' });
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteFullName, setInviteFullName] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteRole, setInviteRole] = useState<AppRole>('operator');

  // Fetch users
  const { data: users = [], isLoading } = useQuery({
    queryKey: QUERY_KEYS.USERS_MANAGEMENT,
    queryFn: async () => {
      // E152: o telefone vem da visao (filtrada por papel); a tabela
      // `profiles` nao entrega mais `phone` por GRANT. A visao nao entra em
      // types.ts de proposito: regenerar os tipos mudaria a resolucao do
      // PostgREST e quebraria as consultas tipadas existentes.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .from('profiles_com_telefone')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as Profile[];
    },
  });

  // Fetch user roles
    const { data: userRoles = [], isLoading: isRolesLoading } = useQuery({
    queryKey: QUERY_KEYS.USER_ROLES_MANAGEMENT,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_roles')
        .select('*');
      if (error) throw error;
      return data as UserRole[];
    },
  });

    // O vinculo real de cada usuario so e conhecido apos a query de roles concluir.
    // Enquanto carrega, 'userRoles' e vazio e getUserRole retorna null; tratar isso
    // como 'sem vinculo' levava o INSERT a duplicar papels (BUG do Devin).
    const rolesReady = !isRolesLoading;
    const getUserRoles = useMemo(() => (userId: string): AppRole[] =>
      userRoles.filter(r => r.user_id === userId).map(r => r.role as AppRole),
    [userRoles]);

    const getUserRole = useMemo(() => (userId: string): AppRole | null => {
    const roles = getUserRoles(userId);
    return roles.length > 0 ? roles[0] : null;
    }, [getUserRoles]);

  // Update user mutation
  const updateUserMutation = useMutation({
    mutationFn: async ({ userId, profileUpdates, newRole, originalRole }: { userId: string; profileUpdates: Partial<Profile>; newRole: AppRole; originalRole: AppRole | null }) => {
      // 1) Perfil: so quando ha mudanca real. A policy de profiles so permite
      // editar o proprio perfil (auth.uid() = id); editar outro usuario afeta
      // zero linhas sem erro, entao checamos e reportamos recusa (sem sucesso falso).
      if (Object.keys(profileUpdates).length > 0) {
        const { data: updatedProfile, error: profileError } = await supabase
          .from('profiles')
          .update(profileUpdates)
          .eq('id', userId)
          .select('id');

        if (profileError) throw profileError;
        if (!updatedProfile || updatedProfile.length === 0) {
          throw new Error('Nao foi possivel alterar o perfil: a permissao permite editar apenas seus proprios dados.');
        }
      }

      // Papel no estado 'sem vinculo' (perfil manteve-se apos remocao de operador,
      // ex.: OperatorsPage -> removeOperator apaga o vinculo mas nao o perfil).
      // A tela agora distingue 'sem papel' de 'operator' e atribui via INSERT.
      if (originalRole === null) {
        const { data: inserted, error: insertError } = await supabase
          .from('user_roles')
          .insert({ user_id: userId, role: newRole })
          .select('id');

        if (insertError) throw insertError;
        if (!inserted || inserted.length === 0) {
          throw new Error('Papel recusado: sem permissao para atribuir este papel.');
        }
        return;
      }

      // Papel inalterado: nao toca em user_roles (preserva outros vinculos e flags de inativacao)
      if (newRole === originalRole) return;

      // Destino ja atribuido em outro vinculo (UNIQUE(user_id, role)): remover apenas
      // o vinculo exibido, mantendo o destino e os demais vinculos intactos.
      if (getUserRoles(userId).includes(newRole)) {
        const { error: deleteError } = await supabase
          .from('user_roles')
          .delete()
          .eq('user_id', userId)
          .eq('role', originalRole);

        if (deleteError) throw deleteError;
        return;
      }

      // Troca normal: substitui apenas o vinculo exato sendo alterado (UNIQUE(user_id, role)).
      // O UPDATE com .eq('role', originalRole) e autorizado por linha pela RLS:
      // - se a promocao for recusada, a RLS rejeita com erro e o papel antigo permanece;
      // - se o manager nao puder tocar naquele papel, zero linhas sao afetadas e reportamos a recusa.
      // (O fluxo usa UPDATE em vez de DELETE+INSERT propositalmente: a policy de escrita
      // e delimitada pelo papel-alvo e AAL2, e o INSERT nao cobre todos os destinos.)
      const { data: updated, error: roleUpdateError } = await supabase
        .from('user_roles')
        .update({ role: newRole })
        .eq('user_id', userId)
        .eq('role', originalRole)
        .select('id');

      if (roleUpdateError) throw roleUpdateError;
      if (!updated || updated.length === 0) {
        throw new Error('Troca de papel recusada: verifique a permissao ou tente novamente.');
      }
    },
    onSuccess: () => {
      toast.success('Usuário atualizado com sucesso!');
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.USERS_MANAGEMENT });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.USER_ROLES_MANAGEMENT });
      setShowEditModal(false);
      setSelectedUser(null);
    },
    onError: () => {
      toast.error('Erro ao atualizar usuário');
    },
  });

  // Delete user mutation
  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      // #165: nao apaga o perfil (o historico de producao aponta para ele) nem
      // chama DELETE, que nao tem policy em profiles e devolvia sucesso com
      // zero linhas afetadas. Desativa os vinculos: sem papel ativo, has_role
      // nega tudo e a conta perde o acesso.
      const { data, error } = await supabase.rpc('deactivate_user', { p_user_id: userId });

      if (error) throw error;
      return data as number;
    },
    onSuccess: (desativados) => {
      // A funcao recusa zero vinculos; a contagem fica no aviso para o gestor
      // saber que o acesso caiu de fato.
      toast.success(
        `Acesso desativado (${desativados} vínculo${desativados === 1 ? '' : 's'}). O histórico foi preservado.`,
      );
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.USERS_MANAGEMENT });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.USER_ROLES_MANAGEMENT });
      setShowDeleteDialog(false);
      setSelectedUser(null);
    },
    onError: (error: Error) => {
      // "usuario nao possui vinculo ativo" nao e falha de rede: a conta ja
      // estava sem acesso.
      toast.error(
        /nao possui vinculo ativo/i.test(error.message)
          ? 'Este usuário já está sem acesso.'
          : `Erro ao desativar usuário: ${error.message}`,
      );
    },
  });

  // A.17.42 (LGPD): pedido de eliminacao de dados pessoais. A edge function
  // `delete-user-account` faz as duas metades: chama `anonymize_user` com o JWT
  // do gestor (perfil, telefone, foto, vinculos) e, com service_role — que
  // nunca chega ao navegador — troca o e-mail de login do Auth por endereco
  // neutro e bane a conta. O perfil permanece para o historico de producao
  // continuar integro, mas o titular nao entra mais nem e identificado.
  const anonymizeUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await supabase.functions.invoke('delete-user-account', {
        body: { userId },
      });
      if (error) {
        let corpo: {
          error?: string | { code?: string; message?: string };
          codigo?: string;
          message?: string;
        } | null = null;
        try {
          corpo =
            (await (error as { context?: { json?: () => Promise<typeof corpo> } }).context?.json?.()) ??
            null;
        } catch {
          corpo = null;
        }
        const mensagem =
          typeof corpo?.error === 'string'
            ? corpo.error
            : corpo?.error && typeof corpo.error === 'object'
              ? (corpo.error.message ?? corpo.error.code ?? error.message)
              : (corpo?.message ?? error.message);
        throw new Error(mensagem);
      }
      const resposta = data as { success?: boolean; mensagem?: string; error?: string } | null;
      if (!resposta?.success) {
        throw new Error(resposta?.error ?? 'Resposta invalida do servidor.');
      }
      return resposta;
    },
    onSuccess: (resposta) => {
      toast.success(
        resposta.mensagem ??
          'Dados pessoais anonimizados. O histórico de produção continua íntegro e o acesso foi cortado.',
      );
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.USERS_MANAGEMENT });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.USER_ROLES_MANAGEMENT });
      setShowAnonymizeDialog(false);
      setAnonymizeConfirmacao('');
      setSelectedUser(null);
    },
    onError: (error: Error) => {
      toast.error(
        /MFA_REQUIRED|AAL2_NECESSARIO|duas etapas/i.test(error.message)
          ? 'Anonimização exige verificação em duas etapas. Ative o MFA e tente de novo.'
          : `Erro ao anonimizar: ${error.message}`,
      );
    },
  });

  // A.15.27/A.15.29: break-glass. A autorizacao (papel + aal2 + nao-ser-voce)
  // fica na edge; aqui so tratamos a resposta. O erro vem no corpo, nao em
  // error.message, porque functions.invoke() sempre devolve o texto generico.
  const resetMfaMutation = useMutation({
    mutationFn: async (user: Profile) => {
      const { data, error } = await supabase.functions.invoke('admin-reset-mfa', {
        body: { userId: user.id },
      });
      if (error) {
        let corpo: { error?: string; codigo?: string } | null = null;
        try {
          corpo = await (error as { context?: { json: () => Promise<typeof corpo> } })
            .context?.json?.() ?? null;
        } catch {
          corpo = null;
        }
        throw new Error(corpo?.error || error.message);
      }
      return data as { fatoresRemovidos: number; mensagem: string };
    },
    onSuccess: (data) => {
      toast.success(data.mensagem);
      setShowResetMfaDialog(false);
      setResetMfaConfirmacao('');
      setSelectedUser(null);
    },
    onError: (error: Error) => {
      toast.error(`Erro ao redefinir MFA: ${error.message}`);
    },
  });

  // N60 (LGPD art. 18 II/V): acesso e portabilidade do titular. Gera um JSON so
  // com os dados da pessoa; o export de Configuracoes -> Backup leva a base inteira.
  const exportUserDataMutation = useMutation({
    mutationFn: async (user: Profile) => {
      const { data, error } = await supabase.rpc('export_user_data', { p_user_id: user.id });
      if (error) throw error;
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `dados-do-titular-${user.id.slice(0, 8)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
    onSuccess: () => {
      toast.success('Arquivo com os dados do titular gerado.');
    },
    onError: (error: Error) => {
      toast.error(
        /MFA_REQUIRED/.test(error.message)
          ? 'A exportação exige verificação em duas etapas. Ative o MFA e tente de novo.'
          : `Erro ao exportar dados: ${error.message}`,
      );
    },
  });

  // Invite user mutation
  const inviteUserMutation = useMutation({
    mutationFn: async ({
      email,
      password,
      full_name,
      phone,
      role,
    }: { email: string; password: string; full_name: string; phone: string; role: AppRole }) => {
      // #184-187: supabase.auth.admin.inviteUserByEmail nao existe no navegador
      // (admin API exige a service_role, que nunca vai para o cliente). A
      // chamada falhava sempre e o onError mostrava "sucesso". A criacao real
      // acontece na edge function create-operator, que exige AAL2 + papel
      // elevado, aplica rate limit e cria Auth + perfil + papel.
      const { data, error } = await supabase.functions.invoke('create-operator', {
        body: { email, password, full_name, phone: phone || undefined },
      });

      if (error) {
        // Erro da function vem com status e corpo; o corpo tem a mensagem util.
        const contexto = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context;
        const corpo = contexto?.json ? await contexto.json().catch(() => null) : null;
        throw new Error(corpo?.error ?? error.message);
      }
      const resposta = data as { success?: boolean; user?: { id: string; email: string }; error?: string };
      if (!resposta?.success || !resposta.user?.id) {
        throw new Error(resposta?.error ?? 'A criação do acesso não retornou o usuário');
      }

      // O trigger handle_new_user ja cria profile e o vinculo 'operator' ao
      // inserir em auth.users. So ha o que fazer quando o papel escolhido nao
      // e esse — e como o trigger pode estar com o INSERT de role bloqueado
      // (WARNING silencioso), aqui e um UPSERT, nao um insert cego.
      if (role === 'operator') return resposta.user;

      const { data: vinculo, error: papelError } = await supabase
        .from('user_roles')
        .upsert({ user_id: resposta.user.id, role, is_active: true }, { onConflict: 'user_id,role' })
        .select('id');

      if (papelError) {
        // Usuario criado sem papel = conta que nao consegue entrar em nada.
        // Diz o que aconteceu em vez de engolir.
        throw new Error(
          `Acesso criado, mas o papel "${role}" não foi aplicado (${papelError.message}). ` +
            `Abra o usuário na lista e defina o papel.`,
        );
      }
      if (!vinculo || vinculo.length === 0) {
        throw new Error(
          `Acesso criado, mas o papel "${role}" não foi aplicado (sem permissão para este papel). ` +
            `Abra o usuário na lista e defina o papel.`,
        );
      }

      return resposta.user;
    },
    onSuccess: (user) => {
      toast.success(`Acesso criado para ${user.email}. Entregue a senha com segurança.`);
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.USERS_MANAGEMENT });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.USER_ROLES_MANAGEMENT });
      setShowInviteModal(false);
      setInviteEmail('');
      setInvitePassword('');
      setInviteFullName('');
      setInvitePhone('');
      setInviteRole('operator');
    },
    onError: (error: Error) => {
      toast.error(`Não foi possível criar o acesso: ${error.message}`);
    },
  });

  const handleEditUser = (user: Profile) => {
      if (!rolesReady) return; // roles ainda pendentes: nao abre edicao com vinculo desconhecido
    setSelectedUser(user);
    setEditForm({
      full_name: user.full_name || '',
      phone: user.phone || '',
      role: getUserRole(user.id) ?? '',
    });
    setShowEditModal(true);
  };

  const handleDeleteUser = (user: Profile) => {
    setSelectedUser(user);
    setShowDeleteDialog(true);
  };

  const handleAnonymizeUser = (user: Profile) => {
    setSelectedUser(user);
    setAnonymizeConfirmacao('');
    setShowAnonymizeDialog(true);
  };

  const handleResetMfa = (user: Profile) => {
    setSelectedUser(user);
    setResetMfaConfirmacao('');
    setShowResetMfaDialog(true);
  };

  const handleConfirmResetMfa = () => {
    if (!selectedUser) return;
    if (resetMfaConfirmacao.trim().toUpperCase() !== 'REDEFINIR') {
      toast.error('Digite REDEFINIR para confirmar.');
      return;
    }
    const user = selectedUser;
    setShowResetMfaDialog(false);
    requireReauth('manage_users', () => resetMfaMutation.mutate(user));
  };

  const handleConfirmAnonymize = () => {
    if (!selectedUser) return;
    if (anonymizeConfirmacao.trim().toUpperCase() !== 'ANONIMIZAR') {
      toast.error('Digite ANONIMIZAR para confirmar.');
      return;
    }
    const userId = selectedUser.id;
    requireReauth('manage_users', () => anonymizeUserMutation.mutate(userId));
  };

  const handleSaveEdit = () => {
    if (!selectedUser) return;
      // Roles ainda nao confirmadas: nao salvar com vinculo desconhecido.
      if (!rolesReady) {
        toast.error('Aguarde o carregamento dos vínculos antes de salvar.');
        return;
      }
      if (editForm.role === '') {
        toast.error('Selecione um papel antes de salvar.');
        return;
      }

    const newRole = editForm.role;
    const profileUpdates: Partial<Profile> = {};
    if (editForm.full_name !== (selectedUser.full_name ?? '')) {
      profileUpdates.full_name = editForm.full_name;
    }
    if (editForm.phone !== (selectedUser.phone ?? '')) {
      profileUpdates.phone = editForm.phone;
    }

    // Troca de papel e edição de outro usuário são ações sensíveis (AUT-10):
        // exigem a senha do dono da conta, não só a sessão aberta neste computador.
        requireReauth('manage_users', () =>
          updateUserMutation.mutate({
            userId: selectedUser.id,
            profileUpdates,
            newRole,
        // Revalida o vinculo no momento do save (nao usa o congelado no open):
        // se outro gestor mudou o papel enquanto o modal ficou aberto, a mutacao
        // parte do vínculo ATUAL e substitui o vinculo certo.
            originalRole: getUserRole(selectedUser.id),
          }),
        );
  };

  const handleConfirmDelete = () => {
    if (!selectedUser) return;
        const userId = selectedUser.id;
        requireReauth('manage_users', () => deleteUserMutation.mutate(userId));
  };

  const handleInvite = () => {
    if (!inviteEmail.trim()) {
      toast.error('Por favor, insira um email');
      return;
    }
    if (!inviteFullName.trim()) {
      toast.error('Por favor, insira o nome do novo usuário');
      return;
    }
    // Mesma politica da create-operator e de src/lib/passwordPolicy.ts. Validar
    // aqui evita uma ida ao servidor para receber um 400 previsivel.
    if (invitePassword.length < 8 || !/[a-z]/.test(invitePassword) || !/[A-Z]/.test(invitePassword) || !/[0-9]/.test(invitePassword)) {
      toast.error('A senha precisa de 8 caracteres, com minúscula, maiúscula e número');
      return;
    }
      const payload = {
        email: inviteEmail.trim(),
        password: invitePassword,
        full_name: inviteFullName.trim(),
        phone: invitePhone.trim(),
        role: inviteRole,
      };
      // Convite cria acesso com papel (inclusive manager): mesma regra da edição.
      requireReauth('manage_users', () => inviteUserMutation.mutate(payload));
  };

  const filteredUsers = users.filter(u =>
    u.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.id.includes(searchTerm)
  );

  return (
    <Card className="glass-card">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              {t('operators.title')}
            </CardTitle>
            <CardDescription>Gerencie usuários e permissões do sistema</CardDescription>
          </div>
          <Button onClick={() => setShowInviteModal(true)} className="gap-2">
            <UserPlus className="h-4 w-4" />
            Criar Acesso
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* Users List */}
        {isLoading ? (
          <div className="text-center py-8">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            {t('common.noResults')}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredUsers.map((user) => {
              const role = getUserRole(user.id) ?? 'operator';
              return (
                <div
                  key={user.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                      <span className="text-sm font-medium text-primary">
                        {user.full_name?.charAt(0)?.toUpperCase() || '?'}
                      </span>
                    </div>
                    <div>
                      <p className="font-medium">{user.full_name || 'Sem nome'}</p>
                      <p className="text-xs text-muted-foreground">
                        {user.phone || 'Sem telefone'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={roleColors[role] ?? 'bg-muted text-muted-foreground'}>
                      <Shield className="h-3 w-3 mr-1" />
                      {roleLabels[role] ?? role}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleEditUser(user)}
                                          disabled={!rolesReady}
                                          title={rolesReady ? 'Editar usuário' : 'Aguardando vínculos carregarem'}
                                          aria-label={`Editar ${user.full_name || user.id}`}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteUser(user)}
                      className="text-destructive hover:text-destructive"
                      title="Desativar acesso"
                      aria-label={`Desativar acesso de ${user.full_name || user.id}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                    {isAdminViewer ? (
                      <LoadingButton
                        variant="ghost"
                        size="icon"
                        onClick={() => handleResetMfa(user)}
                        isLoading={resetMfaMutation.isPending}
                        title="Redefinir segundo fator (usuario perdeu o celular)"
                        aria-label={`Redefinir segundo fator de ${user.full_name || user.id}`}
                      >
                        {resetMfaMutation.isPending && resetMfaMutation.variables?.id === user.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ShieldOff className="h-4 w-4" />
                        )}
                      </LoadingButton>
                    ) : null}
                    {isAdminViewer ? (
                      <LoadingButton
                        variant="ghost"
                        size="icon"
                        onClick={() => requireReauth('manage_users', () => exportUserDataMutation.mutate(user))}
                        isLoading={exportUserDataMutation.isPending}
                        title="Exportar dados do titular (LGPD)"
                        aria-label={`Exportar dados pessoais de ${user.full_name || user.id}`}
                      >
                        {exportUserDataMutation.isPending && exportUserDataMutation.variables?.id === user.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <FileDown className="h-4 w-4" />
                        )}
                      </LoadingButton>
                    ) : null}
                    {isAdminViewer ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleAnonymizeUser(user)}
                        title="Anonimizar dados pessoais (LGPD)"
                        aria-label={`Anonimizar dados pessoais de ${user.full_name || user.id}`}
                      >
                        <UserX className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      {/* Edit Modal */}
      <Dialog open={showEditModal} onOpenChange={setShowEditModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('common.edit')} Usuário</DialogTitle>
            <DialogDescription>
              Atualize as informações e permissões do usuário
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
                      {selectedUser?.id === currentUser?.id && (
                        <>
                          <div className="space-y-2">
                            <Label htmlFor={`${campoUid}-1`}>{t('operators.fullName')}</Label>
                            <Input id={`${campoUid}-1`}
                              value={editForm.full_name}
                              onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={`${campoUid}-2`}>Telefone</Label>
                            <Input id={`${campoUid}-2`}
                              value={editForm.phone}
                              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                            />
                          </div>
                        </>
                      )}
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-3`}>Papel</Label>
              <Select
                value={editForm.role}
                onValueChange={(value: AppRole) => setEditForm({ ...editForm, role: value })}
              >
                <SelectTrigger id={`${campoUid}-3`}>
                  <SelectValue placeholder="Sem papel (sem acesso)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="operator">Operador</SelectItem>
                  <SelectItem value="coordinator">Coordenador</SelectItem>
                  <SelectItem value="manager">Gerente</SelectItem>
                  <SelectItem value="admin">Administrador</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditModal(false)}>
              {t('common.cancel')}
            </Button>
            <LoadingButton onClick={handleSaveEdit} isLoading={updateUserMutation.isPending}>
              {updateUserMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              {t('common.save')}
            </LoadingButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desativar Acesso</AlertDialogTitle>
            <AlertDialogDescription>
              Desativar o acesso de "{selectedUser?.full_name}"? A pessoa perde todas as
              permissões imediatamente e o histórico que já gerou fica preservado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteUserMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Desativar acesso
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* A.17.42 (LGPD) -- Anonimizar dados pessoais */}
      <AlertDialog open={showAnonymizeDialog} onOpenChange={setShowAnonymizeDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Anonimizar dados pessoais (LGPD)</AlertDialogTitle>
            <AlertDialogDescription>
              Nome, telefone e foto de "{selectedUser?.full_name}" serão substituídos por um
              marcador neutro e o acesso será cortado. Esta ação é irreversível. O histórico de
              produção, os apontamentos e a auditoria continuam intactos, porque estão ligados
              ao identificador da pessoa, não aos dados pessoais.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor={`${campoUid}-lgpd`}>
              Digite ANONIMIZAR para confirmar
            </Label>
            <Input
              id={`${campoUid}-lgpd`}
              value={anonymizeConfirmacao}
              onChange={(e) => setAnonymizeConfirmacao(e.target.value)}
              autoComplete="off"
              placeholder="ANONIMIZAR"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setAnonymizeConfirmacao('')}>
              {t('common.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                // O dialogo nao fecha por conta propria: erro do servidor tem
                // que aparecer com o texto ja digitado.
                e.preventDefault();
                handleConfirmAnonymize();
              }}
              disabled={anonymizeUserMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {anonymizeUserMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Anonimizar dados
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* A.15.27/A.15.29: break-glass de MFA */}
      <AlertDialog open={showResetMfaDialog} onOpenChange={setShowResetMfaDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Redefinir segundo fator</AlertDialogTitle>
            <AlertDialogDescription>
              Remove o aplicativo autenticador de{' '}
              <strong>{selectedUser?.full_name || selectedUser?.id.slice(0, 8)}</strong>. A pessoa
              volta a entrar so com a senha e cadastra um autenticador novo em Configuracoes
              &gt; Seguranca. Use apenas quando ela perdeu o celular ou trocou de aparelho.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reset-mfa-confirmar">
              Digite REDEFINIR para confirmar
            </Label>
            <Input
              id="reset-mfa-confirmar"
              value={resetMfaConfirmacao}
              onChange={(e) => setResetMfaConfirmacao(e.target.value)}
              placeholder="REDEFINIR"
              autoComplete="off"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleConfirmResetMfa();
              }}
              disabled={resetMfaMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {resetMfaMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Redefinir segundo fator
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Invite Modal */}
      <Dialog open={showInviteModal} onOpenChange={setShowInviteModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5" />
              Criar Acesso
            </DialogTitle>
            <DialogDescription>
              Cria o login com a senha definida abaixo. Entregue a senha à pessoa por um
              canal seguro — ela pode ser trocada depois.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-4`}>{t('auth.email')}</Label>
              <Input id={`${campoUid}-4`}
                type="email"
                placeholder="email@exemplo.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-5`}>Nome completo</Label>
              <Input id={`${campoUid}-5`}
                placeholder="Nome que aparece no sistema"
                value={inviteFullName}
                onChange={(e) => setInviteFullName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-6`}>Telefone (opcional)</Label>
              <Input id={`${campoUid}-6`}
                placeholder="(11) 99999-9999"
                value={invitePhone}
                onChange={(e) => setInvitePhone(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-7`}>Senha inicial</Label>
              <Input id={`${campoUid}-7`}
                type="password"
                placeholder="Mín. 8 caracteres, com maiúscula, minúscula e número"
                value={invitePassword}
                onChange={(e) => setInvitePassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-8`}>Papel Inicial</Label>
              <Select
                value={inviteRole}
                onValueChange={(value: AppRole) => setInviteRole(value)}
              >
                <SelectTrigger id={`${campoUid}-8`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="operator">Operador</SelectItem>
                  <SelectItem value="coordinator">Coordenador</SelectItem>
                  <SelectItem value="manager">Gerente</SelectItem>
                  <SelectItem value="admin">Administrador</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowInviteModal(false)}>
              {t('common.cancel')}
            </Button>
            <LoadingButton onClick={handleInvite} isLoading={inviteUserMutation.isPending}>
              {inviteUserMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Criar acesso
            </LoadingButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
