/* eslint-disable react-hooks/exhaustive-deps --
   Dependências intencionalmente omitidas: incluí-las causaria loops
   infinitos, invalidação excessiva de cache ou recomputação em cada
   render. Callbacks/valores externos são estáveis por contrato. */
import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useRBAC } from '@/features/auth';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SectionErrorBoundary } from '@/components/ui/section-error-boundary';
import { EmptyState } from '@/components/ui/empty-state';
import {
  Package,
  History,
  Search,
  Filter,
  Map,
  Boxes,
  QrCode,
  BrainCircuit,
  Plus,
} from 'lucide-react';

import { useInventory, useInventoryMovements, InventoryItem } from '@/features/inventory';
import { useDebounce } from '@/hooks/useDebounce';
import { WarehouseMap } from '@/components/inventory/WarehouseMap';
import { InventoryStats } from '@/components/inventory/InventoryStats';
import { ProductGridSkeleton } from '@/components/inventory/ProductGridSkeleton';
import {
  AIPredictionValidationModal,
  BatchQRLabelModal,
  InventoryCard,
  InventoryHistoryTable,
  InventoryItemFormModal,
} from '@/features/inventory';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useModalParam } from '@/hooks/use-modal-param';
import { useSchedulingData } from '@/features/jobs';

export default function InventoryPage() {
  const {
    items, isLoading, error, refetch, recordMovement, stats, canManageItems,
    canDeactivateItems,
    createItem, isCreatingItem, updateItem, isUpdatingItem, setItemActive,
  } = useInventory();
  const { data: movements } = useInventoryMovements();
  // OS em producao: opcoes para vincular a saida de material ao lote que a
  // consumiu (inventory_movements.job_id).
  const { jobs } = useSchedulingData();
  const activeJobs = useMemo(
    () => jobs
      .filter((job) => job.status === 'production')
      .map((job) => ({ id: job.id, order_number: job.order_number, client: job.client ?? null })),
    [jobs],
  );
  const { hasPermission } = useRBAC();
  const canAdjustStock = hasPermission('inventory:adjust');
  // Filtros persistidos na URL: sobrevivem a voltar/recarregar/compartilhar.
  const [searchParams, setSearchParams] = useSearchParams();
  const searchTerm = searchParams.get('q') ?? '';
  const selectedCategory = searchParams.get('categoria') ?? 'all';
  const setSearchTerm = (value: string) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (value) next.set('q', value); else next.delete('q');
      return next;
    }, { replace: true });
  };
  const setSelectedCategory = (value: string) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (value && value !== 'all') next.set('categoria', value); else next.delete('categoria');
      return next;
    }, { replace: true });
  };
  // `?items=id1,id2` compartilha a seleção junto com ?modal=batch-qr.
  const itemsParam = searchParams.get('items');
  const [selectedItems, setSelectedItems] = useState<Set<string>>(() => {
    return new Set(itemsParam ? itemsParam.split(',').filter(Boolean) : []);
  });
  // Voltar/Avançar do browser reabrindo a entrada com ?items=... precisa
  // ressincronizar a seleção — sem isso o modal mostraria etiquetas de
  // itens diferentes dos compartilhados na URL. Ajuste durante o render
  // (padrão React) em vez de effect.
  // Só ressincroniza quando a entrada é a do modal compartilhado
  // (?modal=...&items=...). A base normalizada do deep-link guarda o
  // items antigo SEM modal — voltar até ela não pode restaurar a
  // seleção velha por cima da seleção atual do usuário. E ao fechar o
  // modal (param some) a seleção local é preservada.
  const modalParam = searchParams.get('modal');
  // Acompanha o par (items, modal): revisitar a entrada do modal por
  // Avançar muda só o `modal` (o items na base é igual) — e ainda assim
  // precisa ressincronizar com a seleção codificada na URL.
  const [prevNavEntry, setPrevNavEntry] = useState({ items: itemsParam, modal: modalParam });
  if (itemsParam !== prevNavEntry.items || modalParam !== prevNavEntry.modal) {
    setPrevNavEntry({ items: itemsParam, modal: modalParam });
    if (itemsParam && modalParam) setSelectedItems(new Set(itemsParam.split(',').filter(Boolean)));
  }
  // Modais compartilháveis via URL (?modal=batch-qr | ai-prediction).
  const [isBatchQRModalOpen, setIsBatchQRModalOpen] = useModalParam('batch-qr');
  const [isAIPredictionModalOpen, setIsAIPredictionModalOpen] = useModalParam('ai-prediction');
  const [isNewItemModalOpen, setIsNewItemModalOpen] = useModalParam('novo-item');
  // Mesmo modal para cadastrar e corrigir: com item preenchido entra em edicao
  // (etapa 281). O item nao vai para a URL porque o link compartilhado deve
  // abrir o cadastro, nao a edicao de um id que o outro usuario pode nao ver.
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const abrirCadastro = () => { setEditingItem(null); setIsNewItemModalOpen(true); };
  const abrirEdicao = (item: InventoryItem) => { setEditingItem(item); setIsNewItemModalOpen(true); };
  const debouncedSearch = useDebounce(searchTerm, 300);
  const isSearching = searchTerm !== debouncedSearch;



  const filteredItems = useMemo(() => {
    return items.filter(item => {
      const matchesSearch = item.name.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
                           item.specification?.toLowerCase().includes(debouncedSearch.toLowerCase());
      const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [items, searchTerm, selectedCategory]);

  // Etapa 281: item desativado saiu de linha -- nao gera alerta de reposicao.
  const lowStockItems = items.filter(item => item.is_active !== false && item.current_stock <= item.min_stock_level);

  return (
    <MainLayout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 animate-fade-in">
        <Helmet>
          <title>Gestão de Materiais | Inventory Intelligence</title>
          <meta name="description" content="Controle de insumos, tintas, telas e solventes com inteligência artificial e previsão de esgotamento." />
        </Helmet>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl text-title font-bold flex items-center gap-3">
              <Package className="h-8 w-8 text-primary" />
              Gestão de Materiais
            </h1>
            <p className="text-muted-foreground mt-1">Inventory Intelligence & Controle de Insumos</p>
          </div>
          <div className="flex flex-wrap gap-2">
             <Button variant="outline" className="gap-2 border-primary/20 hover:bg-primary/5" onClick={() => setIsAIPredictionModalOpen(true)}>
               <BrainCircuit className="h-4 w-4 text-primary" />
               Acurácia IA
             </Button>
             <Button variant="outline" className="gap-2" disabled={selectedItems.size === 0} onClick={() => setIsBatchQRModalOpen(true, { items: Array.from(selectedItems).join(',') })}>
               <QrCode className="h-4 w-4" />
               Etiquetas em Lote ({selectedItems.size})
             </Button>
             {/* Etapa 280: o botão volta agora que o formulário existe. Só
                 aparece para quem a policy deixa escrever (admin, gestor ou
                 coordenador) — oferecê-lo aos outros daria erro no envio. */}
             {canManageItems && (
               <Button className="gap-2" onClick={abrirCadastro}>
                 <Plus className="h-4 w-4" />
                 Novo Item
               </Button>
             )}
          </div>
        </div>


        {/* Inventory Stats */}
        <SectionErrorBoundary section="Estatísticas de Inventário">
          <SectionErrorBoundary section="Stats Inner">
            <InventoryStats items={items as InventoryItem[]} lowStockItems={lowStockItems as InventoryItem[]} stats={stats} />
          </SectionErrorBoundary>
        </SectionErrorBoundary>

        <SectionErrorBoundary section="Abas de Inventário">
          <Tabs defaultValue="inventory" className="space-y-6">
            <TabsList className="bg-muted/50 p-1">

            <TabsTrigger value="inventory" className="gap-2">
              <Package className="h-4 w-4" />
              Estoque Atual
            </TabsTrigger>
            <TabsTrigger value="wms" className="gap-2">
              <Map className="h-4 w-4" />
              Mapa WMS
            </TabsTrigger>
            <TabsTrigger value="history" className="gap-2">
              <History className="h-4 w-4" />
              Histórico
            </TabsTrigger>
          </TabsList>

          <TabsContent value="inventory" className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar material por nome, especificação ou localização..."
                  className="pl-10"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                <SelectTrigger className="w-full sm:w-[200px]">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Categoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas Categorias</SelectItem>
                  <SelectItem value="ink">Tintas</SelectItem>
                  <SelectItem value="screen">Telas</SelectItem>
                  <SelectItem value="solvent">Solventes</SelectItem>
                  <SelectItem value="consumable">Consumíveis</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <SectionErrorBoundary section="Grid de Produtos">
                {error && !isLoading ? (
                <div className="col-span-full">
                  <EmptyState
                    variant="error"
                    title="Não foi possível carregar o estoque"
                    description="A leitura dos materiais falhou, então a lista abaixo está vazia por falta de dado — não porque o estoque esteja zerado. Nada foi alterado: tente novamente."
                    action={{ label: "Tentar novamente", onClick: () => void refetch() }}
                  />
                </div>
              ) : (isLoading || isSearching) ? (
                <div className="col-span-full">
                  <ProductGridSkeleton />
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="col-span-full">
                  <EmptyState
                    variant="search"
                    title="Nenhum material encontrado"
                    description="Tente ajustar sua busca ou categoria."
                    size="sm"
                  />
                </div>
              ) : (
                filteredItems.map((item) => (
                  <InventoryCard
                    item={item as InventoryItem}
                    onMovement={recordMovement}
                    isSelected={selectedItems.has(item.id)}
                    canAdjustStock={canAdjustStock}
                    canRecordMovement={canManageItems}
                    activeJobs={activeJobs}
                    onEdit={canManageItems ? abrirEdicao : undefined}
                    onToggleActive={canDeactivateItems ? (alvo: InventoryItem) =>
                      void setItemActive({ id: alvo.id, active: alvo.is_active === false }) : undefined}
                    onSelect={(id: string, checked: boolean) => {
                      const next = new Set(selectedItems);
                      if (checked) next.add(id);
                      else next.delete(id);
                      setSelectedItems(next);
                    }}
                  />
                ))
              )}
              </SectionErrorBoundary>
            </div>
          </TabsContent>

          <TabsContent value="wms" className="space-y-6 animate-fade-in">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
               <div className="lg:col-span-2">
                  <SectionErrorBoundary section="Mapa WMS">
                    <WarehouseMap items={items} />
                  </SectionErrorBoundary>
               </div>
               <div className="space-y-6">
                  <Card className="glass-card">
                    <CardHeader>
                      <CardTitle className="text-sm text-title flex items-center gap-2">
                        <Boxes className="h-4 w-4 text-primary" />
                        Sugestões de Re-alocação
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                       <div className="p-3 rounded-lg bg-primary/5 border border-primary/20">
                          <p className="text-xs font-bold uppercase mb-1">Otimização de Fluxo</p>
                          <p className="text-[11px] text-muted-foreground">
                            Exemplo do criterio aplicado (giro alto + posicao distante da expedicao):
                            mover um material de B4 para A1 encurta o picking.
                          </p>
                       </div>
                       <p className="text-[10px] text-muted-foreground border-t border-border/40 pt-2">
                          Sugestao calculada pela ocupacao real do mapa acima. Nao ha historico de
                          consumo por endereco registrado, entao a tela nao gera lista automatica.
                       </p>
                    </CardContent>
                  </Card>
               </div>
            </div>
          </TabsContent>

          <TabsContent value="history">
            <Card className="glass-card">
              <CardContent className="p-0">
                <InventoryHistoryTable />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </SectionErrorBoundary>
    </div>


      <BatchQRLabelModal
        open={isBatchQRModalOpen}
        onOpenChange={setIsBatchQRModalOpen}
        items={items.filter(i => selectedItems.has(i.id)) as InventoryItem[]}
      />

      <InventoryItemFormModal
        open={isNewItemModalOpen}
        onOpenChange={(proximo) => {
          if (!proximo) setEditingItem(null);
          setIsNewItemModalOpen(proximo);
        }}
        item={editingItem}
        onSubmit={(form) => editingItem
          ? updateItem({ id: editingItem.id, form })
          : createItem(form)}
        isSubmitting={isCreatingItem || isUpdatingItem}
      />

      <AIPredictionValidationModal
        open={isAIPredictionModalOpen}
        onOpenChange={setIsAIPredictionModalOpen}
        items={items as InventoryItem[]}
        movements={movements || []}
      />
    </MainLayout>
  );
}
