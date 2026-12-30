/* eslint-disable react-hooks/exhaustive-deps --
   Dependências intencionalmente omitidas: incluí-las causaria loops
   infinitos, invalidação excessiva de cache ou recomputação em cada
   render. Callbacks/valores externos são estáveis por contrato. */
import { useState, useMemo } from 'react';
import { useTabDefault } from '@/hooks/use-tab-default';
import { useFilterParams } from '@/hooks/use-filter-params';
import { useDeepLinkFlag } from '@/hooks/useDeepLinkFlag';
import { useFuseSearch } from '@/hooks/useFuseSearch';
import { useDebounce } from '@/hooks/useDebounce';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { OperatorConfirmDialogs } from '@/components/operators/OperatorConfirmDialogs';
import { OperatorsStats } from '@/components/operators/OperatorsStats';
import { EmptyState } from '@/components/ui/empty-state';
import { Users, Search, X, UserPlus, Command, RotateCcw } from 'lucide-react';
import { useOperators, OperatorWithProfile } from '@/features/production';
import { useOperatorPresence } from '@/features/production';
import { useOperatorMachines } from '@/features/production';
import { useSchedulingData } from '@/features/jobs';
import { MachineAssignmentModal } from '@/components/operators/MachineAssignmentModal';
import { CreateOperatorModal } from '@/components/operators/CreateOperatorModal';
import { EditOperatorModal } from '@/components/operators/EditOperatorModal';
import { OperatorAuditHistory } from '@/components/operators/OperatorAuditHistory';
import { Skeleton } from '@/components/ui/skeleton';
import { FavoriteButton, FavoritesDropdown } from '@/components/navigation/FavoritesManager';
import { useTabParam } from '@/hooks/use-tab-param';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SkillsMatrix } from '@/components/operators/SkillsMatrix';
import { OperatorSkillsModal } from '@/components/operators/OperatorSkillsModal';
import { OperatorCard } from '@/components/operators/OperatorCard';
import { OperatorQRBadgeDialog } from '@/components/operators/OperatorQRBadgeDialog';
import { OperatorDetailsDialog } from '@/components/operators/OperatorDetailsDialog';
import { OperatorLeaderboard } from '@/components/operators/OperatorLeaderboard';
import { PageHeader } from '@/components/layout/PageHeader';
import { useMfaStatus } from '@/features/admin/hooks/useMfaStatus';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useReauth } from '@/contexts/ReauthContext';

const FILTROS_OPERADORES = { q: '', maquina: 'all', status: 'all' } as const;

type AbasOperadores = 'list' | 'matrix' | 'ranking';
export default function OperatorsPage() {
  // A.18.46 (onda 2): a aba aberta fica em ?tab= para o link abrir direto nela.
  const { propriedadesAbas } = useTabDefault('list', ['list', 'matrix', 'ranking']);
  usePageTitle("FAST GRAVAÇÕES | Gestão de Operadores", { "description": "FAST GRAVAÇÕES - GESTÃO DE GRAVAÇÃO - Gestão de operadores e presença em tempo real" });
  const navigate = useNavigate();
  const { requireReauth } = useReauth();
  const { data: operators = [], isLoading, error: operatorsError, refetch: refetchOperators, removeOperator, isRemoving, toggleActive, isToggling } = useOperators();
  const { assignments } = useOperatorMachines();
  const { machines, error: schedulingError, refetchAll: refetchScheduling } = useSchedulingData();
  const { isOnline, getLastSeen } = useOperatorPresence();
  const operatorUserIds = useMemo(() => operators.map(op => op.user_id), [operators]);
  // Espelho de 2FA por operador: so coordenador/gestor leem (policy), e quem
  // nao tem linha vale como "nao ativado/desconhecido", nunca como erro.
  const {
    canRead: canReadMfa,
    statusByUser: mfaStatusByUser,
    isLoading: isLoadingMfa,
    error: mfaError,
  } = useMfaStatus(operatorUserIds);
  const [selectedOperator, setSelectedOperator] = useState<OperatorWithProfile | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  // A.18b.16: "Adicionar Operador" na paleta existia sem acao. O endereco
  // /operators?novo=1 abre a tela com o cadastro ja aberto — o estado nasce
  // ligado, sem efeito de sincronizacao.
  const novoPorLink = useDeepLinkFlag('novo');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(novoPorLink);
  const [editOperator, setEditOperator] = useState<OperatorWithProfile | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  // A.18.49 / A.18.47: filtros na URL — recarregar/Voltar/colar link preserva a
  // lista filtrada. Os tres filtros vivem juntos no mesmo hook para o "Limpar
  // filtros" apagar os tres numa escrita so.
  const { valores: filtros, setFiltro, limpar: limparFiltros } = useFilterParams(FILTROS_OPERADORES);
  const [operatorToRemove, setOperatorToRemove] = useState<OperatorWithProfile | null>(null);
  const [operatorToToggle, setOperatorToToggle] = useState<OperatorWithProfile | null>(null);
  const [operatorToShowDetails, setOperatorToShowDetails] = useState<OperatorWithProfile | null>(null);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  // A.18.45: a aba vai para ?tab= (useTabParam), para o link abrir direto na
  // aba certa e o Voltar devolver a aba anterior.
  const [abaDaUrl, setAbaDaUrl] = useTabParam<AbasOperadores>('list', ['list', 'matrix', 'ranking'] as const);
  const [operatorForQR, setOperatorForQR] = useState<OperatorWithProfile | null>(null);
  const [operatorForSkills, setOperatorForSkills] = useState<OperatorWithProfile | null>(null);
  const [isSkillsModalOpen, setIsSkillsModalOpen] = useState(false);
  const debouncedSearch = useDebounce(filtros.q, 300);

  const activeOperators = operators.filter(op => op.is_active);
  const inactiveOperators = operators.filter(op => !op.is_active);



  const getAssignedMachineIds = (operatorId: string) => {
    return (assignments || []).filter(a => a.operator_id === operatorId).map(a => a.machine_id);
  };

  const getAssignedMachines = (operatorId: string) => {
    const machineIds = getAssignedMachineIds(operatorId);
    return machines.filter(m => machineIds.includes(m.id));
  };

  // Apply Fuse.js fuzzy search for operators
  const fuseSearchedOperators = useFuseSearch(operators, debouncedSearch, {
    keys: ['full_name'],
    threshold: 0.3,
  });

  const filteredOperators = useMemo(() => {
    return fuseSearchedOperators.filter((operator) => {
      // Filter by assigned machine
      const machineMatch = filtros.maquina === 'all' ||
        getAssignedMachineIds(operator.user_id).includes(filtros.maquina);

      // Filter by active status
      const statusMatch = filtros.status === 'all' ||
        (filtros.status === 'active' && operator.is_active) ||
        (filtros.status === 'inactive' && !operator.is_active);

      return machineMatch && statusMatch;
    });
  }, [fuseSearchedOperators, filtros.maquina, filtros.status, assignments, isOnline]);

  const handleOpenAssignment = (operator: OperatorWithProfile) => {
    setSelectedOperator(operator);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (operator: OperatorWithProfile) => {
    setEditOperator(operator);
    setIsEditModalOpen(true);
  };

  const clearFilters = () => {
    limparFiltros();
  };

  const hasActiveFilters =
    filtros.q !== '' || filtros.maquina !== 'all' || filtros.status !== 'all';

  // Etapa 168: falha de leitura deixava a lista vazia, igual a "nenhum operador cadastrado".
  if (operatorsError || schedulingError) {
    return (
      <MainLayout>
        <div className="space-y-6">
          <EmptyState
            variant="error"
            title="Não foi possível carregar os operadores"
            description="A leitura dos operadores ou das máquinas falhou, então a lista e a matriz de polivalência ficariam vazias sem representar o quadro real. Nada foi alterado: tente novamente para recarregar."
            action={{
              label: "Tentar novamente",
              onClick: () => { void refetchOperators(); void refetchScheduling(); },
              icon: <RotateCcw className="h-4 w-4" />,
            }}
          />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* A.18.71: titulo e acao primaria sempre no mesmo lugar (PageHeader). */}
        <PageHeader
          showBreadcrumbs={false}
          title="FAST GRAVAÇÕES - GESTÃO DE GRAVAÇÃO"
          description="QUALIDADE + VELOCIDADE"
          actions={
            <>
              <FavoriteButton path="/operators" name="Operadores" />

              {/* Favorites Dropdown */}
              <FavoritesDropdown onNavigate={(path) => navigate(path)} />

              {/* Command Palette Hint */}
              <Badge variant="outline" className="hidden md:flex gap-1.5 cursor-pointer hover:bg-muted transition-colors">
                <Command className="h-3 w-3" />
                <span className="text-xs">⌘K</span>
              </Badge>

              <Button onClick={() => setIsCreateModalOpen(true)}>
                <UserPlus className="h-4 w-4 mr-2" />
                Novo Operador
              </Button>
            </>
          }
        />

        <OperatorsStats
          total={operators.length}
          active={activeOperators.length}
          inactive={inactiveOperators.length}
          isLoading={isLoading}
        />

<<<<<<< HEAD
        <Tabs {...propriedadesAbas} className="space-y-6">
=======
        <Tabs value={abaDaUrl} onValueChange={(v) => setAbaDaUrl(v as AbasOperadores)} className="space-y-6">
>>>>>>> 9311c2eeb8 (feat(nav): aba de operadores e logistica passa a viver na URL (A.18.45))
          <TabsList className="glass-card p-1">
            <TabsTrigger value="list">Lista de Operadores</TabsTrigger>
            <TabsTrigger value="matrix">Matrix de Polivalência</TabsTrigger>
            <TabsTrigger value="ranking">Ranking Global</TabsTrigger>
          </TabsList>

          <TabsContent value="list" className="space-y-6 outline-none">
            <Card className="glass-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Orquestração de Equipe
                </CardTitle>
              </CardHeader>
          <CardContent className="space-y-4">
            {/* Search and Filters */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por nome..."
                  value={filtros.q}
                  onChange={(e) => setFiltro('q', e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select value={filtros.maquina} onValueChange={(valor) => setFiltro('maquina', valor)}>
                <SelectTrigger aria-label="Filtrar operadores por status" className="w-full sm:w-[200px]">
                  <SelectValue placeholder="Filtrar por máquina" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as máquinas</SelectItem>
                  {machines.map((machine) => (
                    <SelectItem key={machine.id} value={machine.id}>
                      {machine.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={filtros.status} onValueChange={(valor) => setFiltro('status', valor)}>
                <SelectTrigger aria-label="Filtrar operadores por turno" className="w-full sm:w-[160px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os status</SelectItem>
                  <SelectItem value="active">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-success" />
                      Ativos
                    </span>
                  </SelectItem>
                  <SelectItem value="inactive">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-warning" />
                      Inativos
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
              {hasActiveFilters && (
                <Button variant="outline" size="icon" onClick={clearFilters} aria-label="Limpar filtros">
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>

            {/* Results count */}
            {hasActiveFilters && !isLoading && (
              <p className="text-sm text-muted-foreground">
                {filteredOperators.length} de {operators.length} operadores
              </p>
            )}

            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-4 p-4 rounded-lg border border-border/50">
                    <Skeleton className="h-12 w-12 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredOperators.length === 0 ? (
              <div className="py-12 text-center">
                <Users className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
                <p className="text-muted-foreground">
                  {hasActiveFilters ? 'Nenhum operador encontrado com os filtros aplicados' : 'Nenhum operador cadastrado'}
                </p>
                {hasActiveFilters && (
                  <Button variant="link" onClick={clearFilters} className="mt-2">
                    Limpar filtros
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOperators.map((operator, index) => (
                  <OperatorCard
                    key={operator.id}
                    operator={operator}
                    index={index}
                    assignedMachines={getAssignedMachines(operator.user_id)}
                    isOnline={isOnline(operator.user_id)}
                    lastSeen={getLastSeen(operator.user_id)}
                    mfa={canReadMfa ? {
                      isLoading: isLoadingMfa,
                      unavailable: Boolean(mfaError),
                      status: mfaStatusByUser.get(operator.user_id),
                    } : undefined}
                    onOpenDetails={() => { setOperatorToShowDetails(operator); setDetailsModalOpen(true); }}
                    onOpenSkills={() => { setOperatorForSkills(operator); setIsSkillsModalOpen(true); }}
                    onOpenEdit={() => handleOpenEdit(operator)}
                    onOpenAssignment={() => handleOpenAssignment(operator)}
                    onShowQR={() => setOperatorForQR(operator)}
                    onToggle={() => setOperatorToToggle(operator)}
                    onRemove={() => setOperatorToRemove(operator)}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="matrix" className="outline-none animate-fade-in">
        <SkillsMatrix />
      </TabsContent>

      <TabsContent value="ranking" className="outline-none animate-fade-in">
        <OperatorLeaderboard />
      </TabsContent>
    </Tabs>

        <OperatorQRBadgeDialog
          operator={operatorForQR}
          onClose={() => setOperatorForQR(null)}
        />


        {/* Operator Details Modal */}
        <OperatorDetailsDialog
          open={detailsModalOpen}
          onOpenChange={setDetailsModalOpen}
          operator={operatorToShowDetails}
          isOnline={operatorToShowDetails ? isOnline(operatorToShowDetails.user_id) : false}
          lastSeen={operatorToShowDetails ? getLastSeen(operatorToShowDetails.user_id) : undefined}
          assignedMachines={operatorToShowDetails ? getAssignedMachines(operatorToShowDetails.user_id) : []}
          onOpenAssignment={() => { if (operatorToShowDetails) handleOpenAssignment(operatorToShowDetails); }}
        />

        <OperatorAuditHistory />

        <MachineAssignmentModal
          operator={selectedOperator}
          open={isModalOpen}
          onOpenChange={setIsModalOpen}
        />

        <CreateOperatorModal
          open={isCreateModalOpen}
          onOpenChange={setIsCreateModalOpen}
        />

        <EditOperatorModal
          operator={editOperator}
          open={isEditModalOpen}
          onOpenChange={setIsEditModalOpen}
        />

        <OperatorSkillsModal
          operator={operatorForSkills}
          open={isSkillsModalOpen}
          onOpenChange={setIsSkillsModalOpen}
        />

        <OperatorConfirmDialogs
          operatorToRemove={operatorToRemove}
          operatorToToggle={operatorToToggle}
          isRemoving={isRemoving}
          isToggling={isToggling}
          onRemoveClose={() => setOperatorToRemove(null)}
          onToggleClose={() => setOperatorToToggle(null)}
          onRemoveConfirm={(reason) => {
            if (operatorToRemove) {
              const alvo = operatorToRemove;
              // A.15.5: remover operador e' acao sensivel - exige senha de novo.
              requireReauth('manage_users', () => {
                removeOperator({
                  operatorId: alvo.user_id,
                  operatorName: alvo.full_name,
                  reason
                });
                setOperatorToRemove(null);
              });
            }
          }}
          onToggleConfirm={(reason) => {
            if (operatorToToggle) {
              const alvo = operatorToToggle;
              // A.15.5: desativar/reativar operador e' acao sensivel - exige senha de novo.
              requireReauth('manage_users', () => {
                toggleActive({
                  operatorId: alvo.user_id,
                  operatorName: alvo.full_name,
                  isActive: !alvo.is_active,
                  reason
                });
                setOperatorToToggle(null);
              });
            }
          }}
        />
      </div>
    </MainLayout>
  );
}
