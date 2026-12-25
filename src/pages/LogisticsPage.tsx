import { useState, useMemo } from 'react';
import { useTabDefault } from '@/hooks/use-tab-default';
import { useUrlState } from '@/hooks/useUrlState';
import { useTranslation } from 'react-i18next';
import { MainLayout } from '@/components/layout/MainLayout';
import { EmptyState } from '@/components/ui/empty-state';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { useTabParam } from '@/hooks/use-tab-param';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLogisticsAuditTrail, LOGISTICS_AUDIT_LIMIT } from '@/features/logistics/hooks/useLogisticsAuditTrail';
import {
  Truck,
  Search,
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  MoreVertical,
  RotateCcw,
  DollarSign,
  History,
  AlertCircle,
  TrendingUp,
  Globe,
  BarChart3,
  Activity,
  Archive,
  Pencil,
  PlusCircle
} from 'lucide-react';
import { useLogistics, DbShipment, DbShippingProvider } from '@/features/inventory';
import { useAuth } from '@/features/auth';
import { format } from 'date-fns';
import { ptBR, enUS, es } from 'date-fns/locale';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';

import { CreateShipmentModal } from '@/components/logistics/CreateShipmentModal';
import { EditShipmentModal } from '@/components/logistics/EditShipmentModal';
import { ShippingProviderModal } from '@/components/logistics/ShippingProviderModal';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';

const getStatusConfig = (t: (key: string) => string) => ({
  pending: { label: t('logistics.status.pending'), color: 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20', icon: Clock },
  in_transit: { label: t('logistics.status.in_transit'), color: 'bg-blue-500/10 text-blue-500 border-blue-500/20', icon: Truck },
  delivered: { label: t('logistics.status.delivered'), color: 'bg-green-500/10 text-green-500 border-green-500/20', icon: CheckCircle2 },
  returned: { label: t('logistics.status.returned'), color: 'bg-purple-500/10 text-purple-500 border-purple-500/20', icon: RotateCcw },
  cancelled: { label: t('logistics.status.cancelled'), color: 'bg-red-500/10 text-red-500 border-red-500/20', icon: AlertTriangle },
}) as const;

type AbasLogistica = 'list' | 'costs' | 'audit' | 'providers';
export default function LogisticsPage() {
  // A.18.46 (onda 2): a aba aberta fica em ?tab= para o link abrir direto nela.
  const { propriedadesAbas } = useTabDefault('list', ['list', 'costs', 'audit', 'providers']);
  const { t, i18n } = useTranslation();
  const statusMap = getStatusConfig(t);
  const dateLocale = i18n.language === 'en-US' ? enUS : i18n.language === 'es-ES' ? es : ptBR;

  const { providers, shipments, updateShipment, archiveShipment } = useLogistics();
  const { role } = useAuth();
  const canManageProviders = role === 'admin' || role === 'manager';
  // A.18.49: busca e arquivados na URL, como no InventoryPage.
  const [searchTerm, setSearchTerm] = useUrlState('q');
  const [showArchivedUrl, setShowArchivedUrl] = useUrlState('arquivados');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingShipment, setEditingShipment] = useState<DbShipment | null>(null);
  // F-123: cancelar/devolver exige motivo. Guarda o envio em confirmacao.
  const [cancellingShipment, setCancellingShipment] = useState<DbShipment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  // F-159: envios arquivados ficam fora da lista e das somas; o usuario pode
  // reve-los para restaurar um arquivamento feito por engano.
  const showArchived = showArchivedUrl === 'true';
  const setShowArchived = (v: boolean) => setShowArchivedUrl(v ? 'true' : '');
  // F-169: gestao de transportadoras (antes a tabela so era lida).
  const [providerModalOpen, setProviderModalOpen] = useState(false);
  // A.18.45: a aba vai para ?tab= (useTabParam), para o link abrir direto na
  // aba certa e o Voltar devolver a aba anterior.
  const [abaDaUrl, setAbaDaUrl] = useTabParam<AbasLogistica>('list', ['list', 'costs', 'audit', 'providers'] as const);
  const [editingProvider, setEditingProvider] = useState<DbShippingProvider | null>(null);

  const isLoading = shipments.isLoading;

  const visibleShipments = useMemo(
    () => shipments.data?.filter(s => (showArchived ? true : !s.archived_at)) ?? [],
    [shipments.data, showArchived],
  );
  const archivedCount = useMemo(
    () => shipments.data?.filter(s => s.archived_at).length ?? 0,
    [shipments.data],
  );

  // A.5.38: era o literal "94.2%". Agora sai dos proprios envios: entregues
  // sobre o total que nao foi cancelado.
  const logisticEfficiency = useMemo(() => {
    const validos = visibleShipments.filter((s) => s.status !== 'cancelled');
    if (validos.length === 0) return null;
    const entregues = validos.filter((s) => s.status === 'delivered').length;
    return (entregues / validos.length) * 100;
  }, [visibleShipments]);

  const auditTrail = useLogisticsAuditTrail();
  const auditEntries = auditTrail.data ?? [];

  const filteredShipments = visibleShipments.filter(s =>
    s.tracking_code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.job?.order_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.job?.client?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalFreightCost = useMemo(() => {
    return visibleShipments.reduce((acc, s) => acc + (s.freight_cost || 0), 0);
  }, [visibleShipments]);

  // Single source for the tracking URL — URLSearchParams encodes order
  // numbers with reserved characters (e.g. "A&B") for both copy and open.
  const buildTrackingLink = (orderNumber?: string | null, jobId?: string | null) => {
    const params: Record<string, string> = { q: orderNumber ?? '' };
    if (jobId) params.j = jobId;
    return `/track?${new URLSearchParams(params)}`;
  };

  const handleCopyLink = (orderNumber: string, jobId?: string | null) => {
    const link = `${window.location.origin}${buildTrackingLink(orderNumber, jobId)}`;
    navigator.clipboard.writeText(link);
    toast.success(t('logistics.copyLink') + '!');
  };

  const handleStatusUpdate = (id: string, status: DbShipment['status'], currentStatus?: DbShipment['status']) => {
      // Alinhado ao EditShipmentModal: grava a data real na transição para
      // delivered — o atalho não pode deixar o envio entregue sem data.
      // Repetir o atalho num envio já entregue preserva a data original.
      const isDelivering = status === 'delivered' && currentStatus !== 'delivered';
      updateShipment.mutate({
        id,
        data: isDelivering ? { status, actual_delivery: new Date().toISOString() } : { status },
        // F-123: so o cancelamento/devolucao carrega motivo; os outros
        // atalhos nao podem herdar um texto deixado no campo.
        reason: status === 'cancelled' || status === 'returned'
          ? cancelReason.trim() || undefined
          : undefined,
      });
  };

  const handleConfirmCancel = () => {
    if (!cancellingShipment) return;
    if (!cancelReason.trim()) {
      toast.error('Informe o motivo do cancelamento');
      return;
    }
    handleStatusUpdate(cancellingShipment.id, 'cancelled', cancellingShipment.status);
    setCancellingShipment(null);
    setCancelReason('');
  };

  // Etapa 168: falha na leitura dos envios deixava a tela com zero em todos os
  // cartoes e a lista vazia, indistinguivel de "nenhum envio" — e os custos
  // somavam 0, o que leva a decisao errada.
  if (shipments.error) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6 lg:p-8">
          <EmptyState
            variant="error"
            title="Não foi possível carregar os envios"
            description="A leitura dos envios falhou, então os números de frete, prazo e custo nesta tela não representam a operação real. Nada foi alterado: tente novamente para recarregar."
            action={{ label: 'Tentar novamente', onClick: () => shipments.refetch(), icon: <RotateCcw className="h-4 w-4" /> }}
          />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 animate-fade-in">
        <Breadcrumbs />

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl text-title font-bold flex items-center gap-2">
              <Truck className="h-8 w-8 text-primary" />
              <span className="gradient-text">Logística Inteligente</span>
            </h1>
            <p className="text-muted-foreground mt-1">Orquestração de fretes, rastreamento e auditoria de custos</p>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" onClick={() => window.open('/track', '_blank', 'noopener,noreferrer')}>
              <Globe className="h-4 w-4 mr-2" />
              Portal Público
            </Button>
            <Button className="gradient-primary" onClick={() => setIsCreateModalOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              {t('logistics.newShipment')}
            </Button>
          </div>
        </div>

        <CreateShipmentModal open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen} />
        <EditShipmentModal
          shipment={editingShipment}
          open={!!editingShipment}
          onOpenChange={(open) => !open && setEditingShipment(null)}
        />

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="glass-card hover-lift">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Em Trânsito</p>
                  <p className="text-2xl font-black mt-1">
                    {shipments.data?.filter(s => s.status === 'in_transit').length || 0}
                  </p>
                </div>
                <div className="p-2 bg-blue-500/20 rounded-lg">
                  <Truck className="h-5 w-5 text-blue-500" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card hover-lift">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Custos Totais</p>
                  <p className="text-2xl font-black mt-1 text-success">
                    {totalFreightCost.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </p>
                </div>
                <div className="p-2 bg-success/20 rounded-lg">
                  <DollarSign className="h-5 w-5 text-success" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card hover-lift border-primary/20 bg-primary/5">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-primary/70">Eficiência Logística</p>
                  <p className="text-2xl font-black mt-1">
                    {logisticEfficiency === null ? '—' : `${logisticEfficiency.toFixed(1)}%`}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    {logisticEfficiency === null ? 'Sem envios registrados' : 'Entregues sobre o total do período'}
                  </p>
                </div>
                <div className="p-2 bg-primary/20 rounded-lg">
                  <TrendingUp className="h-5 w-5 text-primary" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card hover-lift">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Alertas Ativos</p>
                  <p className="text-2xl font-black mt-1 text-destructive">
                    {shipments.data?.filter(s => s.status === 'returned' || s.status === 'cancelled').length || 0}
                  </p>
                </div>
                <div className="p-2 bg-red-500/20 rounded-lg">
                  <AlertTriangle className="h-5 w-5 text-red-500" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

<<<<<<< HEAD
        <Tabs {...propriedadesAbas} className="space-y-6">
=======
        <Tabs value={abaDaUrl} onValueChange={(v) => setAbaDaUrl(v as AbasLogistica)} className="space-y-6">
>>>>>>> 9311c2eeb8 (feat(nav): aba de operadores e logistica passa a viver na URL (A.18.45))
          <TabsList className="bg-muted/50 p-1 border border-border/50">
            <TabsTrigger value="list" className="gap-2">
              <Activity className="h-4 w-4" />
              Gestão de Envios
            </TabsTrigger>
            <TabsTrigger value="costs" className="gap-2">
              <BarChart3 className="h-4 w-4" />
              Análise de Custos
            </TabsTrigger>
            <TabsTrigger value="audit" className="gap-2">
              <History className="h-4 w-4" />
              Auditoria
            </TabsTrigger>
            <TabsTrigger value="providers" className="gap-2">
              <Truck className="h-4 w-4" />
              Transportadoras
            </TabsTrigger>
          </TabsList>

          <TabsContent value="list" className="space-y-6 outline-none">
            {/* Filters */}
            <Card className="glass-card border-none bg-muted/30">
              <CardContent className="p-4 flex flex-col md:flex-row gap-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por OS, cliente ou rastreio..."
                    className="pl-10 bg-background"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  variant={showArchived ? 'default' : 'outline'}
                  onClick={() => setShowArchived(!showArchived)}
                  className="shrink-0"
                >
                  <Archive className="h-4 w-4 mr-2" />
                  {showArchived ? 'Ocultar arquivados' : `Mostrar arquivados (${archivedCount})`}
                </Button>
              </CardContent>
            </Card>

            {/* Shipments List */}
            <div className="grid grid-cols-1 gap-4">
              {isLoading ? (
                Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)
              ) : filteredShipments?.length === 0 ? (
                <div className="text-center py-20 bg-muted/10 rounded-2xl border-2 border-dashed">
                  <Truck className="h-12 w-12 mx-auto mb-4 opacity-20" />
                  <p className="text-muted-foreground">Nenhum envio encontrado.</p>
                </div>
              ) : (
                filteredShipments?.map((shipment) => {
                  const status = shipment.status as keyof ReturnType<typeof getStatusConfig>;
                  const config = statusMap[status] || statusMap.pending;
                  const StatusIcon = config.icon;
                  return (
                    <Card key={shipment.id} className="glass-card hover:border-primary/30 transition-all group overflow-hidden border-l-4" style={{ borderLeftColor: shipment.status === 'delivered' ? '#10b981' : shipment.status === 'in_transit' ? '#3b82f6' : '#f59e0b' }}>
                      <div className="flex flex-col md:flex-row md:items-center p-4 gap-4">
                        {/* Status Column */}
                        <div className="flex items-center gap-4 md:w-48 shrink-0">
                          <div className={cn("p-2 rounded-xl", config.color)}>
                            <StatusIcon className="h-6 w-6" />
                          </div>
                          <div>
                            <Badge variant="outline" className={cn("font-bold text-[10px] uppercase", config.color)}>
                              {config.label}
                            </Badge>
                            <p className="text-[10px] text-muted-foreground mt-1 font-bold">
                              {shipment.tracking_code || 'S/ RASTREIO'}
                            </p>
                          </div>
                        </div>

                        {/* Job Info Column */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <Badge className="bg-primary/20 text-primary border-primary/30 font-black">
                              OS {shipment.job?.order_number}
                            </Badge>
                            <h2 className="font-bold truncate">{shipment.job?.client}</h2>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1 truncate">
                            {shipment.job?.product}
                          </p>
                        </div>

                        {/* Cost & Detail Column */}
                        <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-8">
                          <div className="text-right">
                            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Custo Frete</p>
                            <p className="font-bold text-sm text-success">
                              {(shipment.freight_cost || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Previsão</p>
                            <p className="font-bold text-sm">
                              {shipment.estimated_delivery ? format(new Date(shipment.estimated_delivery), 'dd/MM/yy', { locale: dateLocale }) : '---'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="group-hover:text-primary"
                              onClick={() => window.open(buildTrackingLink(shipment.job?.order_number, shipment.job_id ?? shipment.job?.id), '_blank', 'noopener,noreferrer')}
                             aria-label="Abrir em nova aba">
                              <ExternalLink className="h-4 w-4" />
                            </Button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" aria-label="Mais opções">
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => setEditingShipment(shipment)}>
                                  Editar Envio
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => shipment.job?.order_number && handleCopyLink(shipment.job.order_number, shipment.job_id ?? shipment.job?.id)}>
                                  Copiar Link
                                </DropdownMenuItem>
                                {shipment.status !== 'delivered' && (
                                                                  <DropdownMenuItem onClick={() => handleStatusUpdate(shipment.id, 'delivered', shipment.status)}>
                                                                    Marcar como Entregue
                                                                  </DropdownMenuItem>
                                                                )}
                                <DropdownMenuItem className="text-destructive" onClick={() => { setCancellingShipment(shipment); setCancelReason(''); }}>
                                  Cancelar Envio
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => archiveShipment.mutate({ id: shipment.id, archived: !shipment.archived_at })}
                                >
                                  {shipment.archived_at ? 'Restaurar envio' : 'Arquivar envio'}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>
                      </div>
                      {/* Progress bar */}
                      <div className="h-1 bg-muted">
                        <div
                          className={cn(
                            "h-full transition-all duration-1000",
                            shipment.status === 'delivered' ? 'w-full bg-green-500' :
                            shipment.status === 'in_transit' ? 'w-1/2 bg-blue-500' : 'w-5 bg-yellow-500'
                          )}
                        />
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          </TabsContent>

          <TabsContent value="costs">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="glass-card lg:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <DollarSign className="h-5 w-5 text-success" />
                    Detalhamento de Custos Logísticos
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[400px]">
                    <div className="space-y-4">
                      {shipments.data?.map((s) => (
                        <div key={s.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/20 border border-border/30">
                          <div>
                            <p className="font-bold text-sm">OS {s.job?.order_number} — {s.job?.client}</p>
                            <p className="text-xs text-muted-foreground">{s.provider?.name || 'Transportadora Própria'}</p>
                          </div>
                          <div className="text-right">
                            <p className="font-black text-success">
                              {(s.freight_cost || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </p>
                            {s.insurance_cost !== null && s.insurance_cost > 0 && <p className="text-[10px] text-muted-foreground">Seguro: {s.insurance_cost.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p>}
                            {/* F-141: imposto era gravado pelo modal mas nao aparecia aqui. */}
                            {s.tax_cost !== null && s.tax_cost > 0 && <p className="text-[10px] text-muted-foreground">Impostos: {s.tax_cost.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p>}
                            {((s.insurance_cost || 0) + (s.tax_cost || 0)) > 0 && (
                              <p className="text-[10px] text-muted-foreground">
                                Total: {((s.freight_cost || 0) + (s.insurance_cost || 0) + (s.tax_cost || 0)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>

            </div>
          </TabsContent>

          <TabsContent value="audit">
            <Card className="glass-card">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <History className="h-5 w-5 text-primary" />
                  Trilha de Auditoria Logística
                </CardTitle>
                <CardDescription>Rastreabilidade imutável de todas as movimentações e alterações de status</CardDescription>
              </CardHeader>
              <CardContent>
                {auditTrail.isLoading ? (
                  <p className="text-sm text-muted-foreground">Carregando trilha…</p>
                ) : auditTrail.isError ? (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Trilha indisponível</AlertTitle>
                    <AlertDescription>
                      Não foi possível carregar o registro de auditoria dos envios agora. Tente novamente em instantes.
                    </AlertDescription>
                  </Alert>
                ) : auditEntries.length === 0 ? (
                  <div className="text-center py-12">
                    <History className="h-12 w-12 text-primary/20 mx-auto mb-4" />
                    <p className="text-muted-foreground font-medium">Nenhuma alteração registrada nos envios</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Edições, mudanças de status e cancelamentos aparecem aqui com autor, horário e hash de integridade.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y">
                    {auditEntries.map((entry) => (
                      <div key={entry.id} className="py-3 flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Badge variant="outline" className="shrink-0">{entry.action}</Badge>
                            <span className="text-sm font-medium truncate">{entry.entity_type}</span>
                          </div>
                          <span className="text-xs text-muted-foreground shrink-0">
                            {format(new Date(entry.created_at), 'dd/MM/yyyy HH:mm')}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span>{entry.actor_email ?? 'Sistema'}</span>
                          {entry.changed_fields && entry.changed_fields.length > 0 && (
                            <span>campos: {entry.changed_fields.join(', ')}</span>
                          )}
                          {entry.hash && (
                            <span className="font-mono" title={`Hash: ${entry.hash}\nAnterior: ${entry.previous_hash ?? '—'}`}>
                              hash {entry.hash.slice(0, 12)}…
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                    {auditEntries.length >= LOGISTICS_AUDIT_LIMIT && (
                      <p className="py-3 text-xs text-muted-foreground" role="status">
                        Mostrando os {LOGISTICS_AUDIT_LIMIT} eventos mais recentes.
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="providers" className="space-y-4 outline-none">
            <Card className="glass-card border-none bg-muted/30">
              <CardHeader className="flex flex-row items-center justify-between gap-4">
                <div>
                  <CardTitle>Transportadoras cadastradas</CardTitle>
                  <CardDescription>
                    Inativar mantém o histórico; a transportadora só deixa de aparecer ao criar um envio.
                  </CardDescription>
                </div>
                {canManageProviders && (
                <Button
                  type="button"
                  className="shrink-0"
                  onClick={() => { setEditingProvider(null); setProviderModalOpen(true); }}
                >
                  <PlusCircle className="h-4 w-4 mr-2" />
                  Nova transportadora
                </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-2">
                {providers.isLoading && <Skeleton className="h-14 w-full" />}
                {!providers.isLoading && (providers.data?.length ?? 0) === 0 && (
                  <EmptyState
                    icon={<Truck className="h-12 w-12" />}
                    title="Nenhuma transportadora cadastrada"
                    description="Cadastre a primeira para vinculá-la aos envios."
                  />
                )}
                {providers.data?.map((provider) => (
                  <div
                    key={provider.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border/50 bg-background/60 p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium truncate">{provider.name}</span>
                        {provider.is_active ? (
                          <Badge variant="outline" className="border-green-500/30 text-green-500">Ativa</Badge>
                        ) : (
                          <Badge variant="outline" className="border-muted-foreground/30 text-muted-foreground">Inativa</Badge>
                        )}
                      </div>
                      {provider.contact_info && (
                        <p className="text-xs text-muted-foreground truncate">{provider.contact_info}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {canManageProviders && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => { setEditingProvider(provider); setProviderModalOpen(true); }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      )}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog
        open={!!cancellingShipment}
        onOpenChange={(open) => { if (!open) { setCancellingShipment(null); setCancelReason(''); } }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar envio</DialogTitle>
            <DialogDescription>
              O motivo fica registrado no envio e aparece na transportadora e no
              financeiro. O cancelamento não pode ser desfeito pela tela.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label htmlFor="cancel-reason">Motivo do cancelamento</Label>
            <Textarea
              id="cancel-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Ex: cliente desistiu do pedido antes do despacho"
              rows={3}
            />
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => { setCancellingShipment(null); setCancelReason(''); }}
              >
                {t('common.cancel')}
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="flex-1"
                onClick={handleConfirmCancel}
                disabled={updateShipment.isPending || !cancelReason.trim()}
              >
                Cancelar envio
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <ShippingProviderModal
        open={providerModalOpen}
        onOpenChange={setProviderModalOpen}
        provider={editingProvider}
      />
    </MainLayout>
  );
}
