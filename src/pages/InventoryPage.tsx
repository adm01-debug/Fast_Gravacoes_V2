/* eslint-disable react-hooks/exhaustive-deps --
   Dependências intencionalmente omitidas: incluí-las causaria loops
   infinitos, invalidação excessiva de cache ou recomputação em cada
   render. Callbacks/valores externos são estáveis por contrato. */
import { useState, useMemo } from 'react';
import { useTabDefault } from '@/hooks/use-tab-default';
import { useSearchParams } from 'react-router-dom';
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
  BarChart3,
} from 'lucide-react';

import { useInventory, useInventoryMovements, InventoryItem, type InventoryItemFormData } from '@/features/inventory';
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
  CurvaAbcPanel,
} from '@/features/inventory';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { useModalParam } from '@/hooks/use-modal-param';
import { useSchedulingData } from '@/features/jobs';
import { PageHeader } from '@/components/layout/PageHeader';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAnuncioDeCarga } from '@/hooks/useLiveAnnounce';

export default function InventoryPage() {
  // A.18.46 (onda 2): a aba aberta fica em ?tab= para o link abrir direto nela.
  const { propriedadesAbas } = useTabDefault('inventory', ['inventory', 'wms', 'abc', 'history']);
  usePageTitle("Estoque", { "description": "Controle de insumos, tintas, telas e solventes com inteligência artificial e previsão de esgotamento." });
  const {
    items, isLoading, error: inventoryError, refetch: refetchInventory, recordMovement, stats, canManageItems,
    createItem, isCreatingItem, updateItem, isUpdatingItem,
    setItemActive,
  } = useInventory();
  useAnuncioDeCarga({
    carregando: isLoading,
    erro: Boolean(inventoryError),
    rotulo: 'Estoque',
    quantidade: items.length,
  });
  const { data: movements, error: movementsError, refetch: refetchMovements } = useInventoryMovements();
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
  // A.5.52: pagina a renderizacao do catalogo (o hook ja pagina a leitura).
  const [pagina, setPagina] = useState(1);
  const porPagina = 24;
  // Filtros persistidos na URL: sobrevivem a voltar/recarregar/compartilhar.
  const [searchParams, setSearchParams] = useSearchParams();
  const searchTerm = searchParams.get('q') ?? '';
  const selectedCategory = searchParams.get('categoria') ?? 'all';
  // Busca, categoria ou pagina nova voltam para a primeira pagina: sem isso
  // um resultado curto abriria numa pagina vazia.
  const setSearchTerm = (value: string) => {
    setPagina(1);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (value) next.set('q', value); else next.delete('q');
      return next;
    }, { replace: true });
  };
  const setSelectedCategory = (value: string) => {
    setPagina(1);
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
  // A.18.144: `?focus=<id>` vindo da busca abre o formulario do material.
  const focusItemId = searchParams.get('focus');
  const itemFocado = focusItemId ? items.find(i => i.id === focusItemId) ?? null : null;
  const [itemAbertoPorLink, setItemAbertoPorLink] = useState<string | null>(null);
  if (itemFocado && itemFocado.id !== itemAbertoPorLink) {
    setItemAbertoPorLink(itemFocado.id);
    setEditingItem(itemFocado);
    setIsNewItemModalOpen(true);
  }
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

  // A.5.52: a tela renderizava TODOS os itens de uma vez — o limite aqui nao
  // e o PostgREST e sim o navegador. Com estoque grande a listinha travava.
  const totalPaginas = Math.max(1, Math.ceil(filteredItems.length / porPagina));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const itensDaPagina = filteredItems.slice((paginaAtual - 1) * porPagina, paginaAtual * porPagina);

  const lowStockItems = items.filter(item => item.is_active !== false && item.current_stock <= item.min_stock_level);

  // A.5.27 — o card exibia "Tinta Azul deve ir de B4 para A1" fixo no codigo,
  // igual para qualquer oficina, e o botao so mostrava um toast. Agora a
  // sugestao sai do consumo real (inventory_movements OUT): quem mais sai do
  // estoque deveria estar na primeira posicao da grade (A1, depois A2...),
  // onde o picking e mais curto. Os enderecos vem da mesma grade do mapa WMS
  // (A-D x 1-4, WarehouseMap.tsx:31-32).
  const gradePick: string[] = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4', 'D1', 'D2', 'D3', 'D4'];
  const saidaPorItem = useMemo(() => {
    // `Map` aqui e o icone importado de lucide-react, nao o Map global —
    // por isso o acumulador e um objeto simples.
    const acumulado: Record<string, number> = {};
    (movements ?? []).forEach((m) => {
      if (m.type !== 'OUT' || !m.item_id) return;
      acumulado[m.item_id] = (acumulado[m.item_id] ?? 0) + Number(m.quantity ?? 0);
    });
    return acumulado;
  }, [movements]);
  const { sugestoesRealocacao, itensSemGiro } = useMemo(() => {
    const comSaida = items
      .filter(i => i.is_active !== false)
      .map(i => ({ item: i, saida: saidaPorItem[i.id] ?? 0, atual: (i.location ?? '').trim() }))
      .sort((a, b) => b.saida - a.saida || a.item.name.localeCompare(b.item.name));
    const ocupados = new Set(comSaida.map(x => x.atual).filter(Boolean));
    const livres = gradePick.filter(p => !ocupados.has(p));
    const sugestoes: { item: InventoryItem; atual: string; destino: string; saida: number }[] = [];
    for (const linha of comSaida) {
      if (linha.saida <= 0) break;
      const atualNaGrade = gradePick.indexOf(linha.atual);
      if (atualNaGrade !== -1 && atualNaGrade < comSaida.slice(0, 4).length) continue; // ja esta na area quente
      if (atualNaGrade !== -1 && gradePick.slice(0, atualNaGrade).every(p => !ocupados.has(p))) continue; // ja esta na melhor posicao livre
      const destino = livres.shift();
      if (!destino) break;
      if (destino === linha.atual) continue;
      sugestoes.push({ item: linha.item, atual: linha.atual || 'sem local', destino, saida: linha.saida });
      if (sugestoes.length >= 3) break;
    }
    const semGiro = comSaida.filter(x => x.saida === 0 && gradePick.slice(0, 4).includes(x.atual));
    return { sugestoesRealocacao: sugestoes, itensSemGiro: semGiro };
  }, [items, saidaPorItem]);
  const [aplicandoRealocacao, setAplicandoRealocacao] = useState<string | null>(null);
  const KATEGORIAS_VALIDAS = ['ink', 'screen', 'solvent', 'consumable', 'other'];
  const aplicarRealocacao = async (item: InventoryItem, destino: string) => {
    setAplicandoRealocacao(item.id);
    try {
      // `updateItem` recebe o formulario inteiro, nao um patch: monta-se com
      // os valores atuais do item e troca apenas o local.
      await updateItem({
        id: item.id,
        form: {
          name: item.name,
          // A tela mantem `category` como string livre, mas o formulario de
          // gravacao exige uma das chaves do enum.
          category: (KATEGORIAS_VALIDAS.includes(item.category) ? item.category : 'other') as InventoryItemFormData['category'],
          unit: item.unit,
          min_stock_level: item.min_stock_level,
          price_per_unit: item.price_per_unit,
          specification: item.specification ?? undefined,
          location: destino,
        },
      });
      toast.success(`${item.name} movido para ${destino}`);
    } catch {
      // updateItem ja exibe o erro; aqui so devolve o botao ao estado normal.
    } finally {
      setAplicandoRealocacao(null);
    }
  };

  return (
    <MainLayout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 animate-fade-in">
        {/* A.18.71: titulo e acao primaria sempre no mesmo lugar (PageHeader). */}
        <PageHeader
          showBreadcrumbs={false}
          title="Gestão de Materiais"
          description="Controle de insumos, tintas, telas e solventes"
          actions={
            <>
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
            </>
          }
        />


        {/* Inventory Stats */}
        <SectionErrorBoundary section="Estatísticas de Inventário">
          <InventoryStats items={items as InventoryItem[]} lowStockItems={lowStockItems as InventoryItem[]} stats={stats} />
        </SectionErrorBoundary>

        {/* A.18.4: leitura falha virava "estoque vazio" e o chao de fabrica
            pedia material que existia. */}
        {inventoryError && (
          <EmptyState
            variant="error"
            title="Não foi possível carregar o estoque"
            description="A leitura dos materiais falhou, então a lista abaixo pode estar incompleta. Nada foi alterado."
            action={{ label: 'Tentar novamente', onClick: () => void refetchInventory() }}
          />
        )}

        {/* QA.080: a leitura das movimentacoes alimenta a sugestao de compra e
            a validacao das previsoes; falhar em silencio escondia a causa. */}
        {movementsError && (
          <EmptyState
            variant="error"
            title="Não foi possível carregar as movimentações"
            description="As sugestões de compra e a validação das previsões usam o histórico de saídas e ficam incompletas até a leitura voltar. Nada foi alterado."
            action={{ label: 'Tentar novamente', onClick: () => void refetchMovements() }}
          />
        )}

        <SectionErrorBoundary section="Abas de Inventário">
          <Tabs {...propriedadesAbas} className="space-y-6">
            <TabsList className="bg-muted/50 p-1">

            <TabsTrigger value="inventory" className="gap-2">
              <Package className="h-4 w-4" />
              Estoque Atual
            </TabsTrigger>
            <TabsTrigger value="wms" className="gap-2">
              <Map className="h-4 w-4" />
              Mapa WMS
            </TabsTrigger>
            <TabsTrigger value="abc" className="gap-2">
              <BarChart3 className="h-4 w-4" />
              Curva ABC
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
                <SelectTrigger aria-label="Filtrar materiais por categoria" className="w-full sm:w-[200px]">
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
                {(isLoading || isSearching) ? (
                <div className="col-span-full">
                  <ProductGridSkeleton />
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="col-span-full py-12 flex flex-col items-center justify-center text-muted-foreground bg-muted/10 rounded-xl border border-dashed border-border/50">
                  <Package className="h-12 w-12 mb-4 opacity-20" />
                  <p className="text-lg font-medium">Nenhum material encontrado</p>
                  <p className="text-sm">Tente ajustar sua busca ou categoria</p>
                  {/* A.18.81: dizer qual e o proximo passo (limpar filtros) */}
                  <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearchTerm(''); setSelectedCategory('all'); }}>
                    Limpar busca e filtros
                  </Button>
                </div>
              ) : (
                itensDaPagina.map((item) => (
                  <InventoryCard
                    key={item.id}
                    item={item as InventoryItem}
                    onMovement={recordMovement}
                    isSelected={selectedItems.has(item.id)}
                    canAdjustStock={canAdjustStock}
                    canRecordMovement={canManageItems}
                    activeJobs={activeJobs}
                    onEdit={canManageItems ? abrirEdicao : undefined}
                    onToggleActive={canManageItems
                      ? (target, active) => { void setItemActive({ id: target.id, active }); }
                      : undefined}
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

              {filteredItems.length > porPagina && (
                <nav
                  className="col-span-full flex flex-wrap items-center justify-center gap-3 pt-2"
                  aria-label="Paginação do estoque"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPagina((p) => Math.max(1, p - 1))}
                    disabled={paginaAtual <= 1}
                  >
                    Anterior
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Página {paginaAtual} de {totalPaginas}
                    <span className="hidden sm:inline"> · {filteredItems.length} itens</span>
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                    disabled={paginaAtual >= totalPaginas}
                  >
                    Próxima
                  </Button>
                </nav>
              )}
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
                    <CardContent className="space-y-3">
                       {sugestoesRealocacao.length === 0 ? (
                          <div className="p-3 rounded-lg bg-muted/30 border border-border/50">
                            <p className="text-xs font-bold uppercase mb-1">Fluxo em ordem</p>
                            <p className="text-[11px] text-muted-foreground">
                              {Object.keys(saidaPorItem).length === 0
                                ? 'Sem saídas de estoque registradas — ainda não há consumo para ranquear.'
                                : 'Os itens de maior giro já estão nas posições mais próximas do picking.'}
                            </p>
                          </div>
                       ) : sugestoesRealocacao.map((sug) => (
                          <div key={sug.item.id} className="p-3 rounded-lg bg-primary/5 border border-primary/20 space-y-2">
                            <p className="text-xs font-bold uppercase">Otimização de Fluxo</p>
                            <p className="text-[11px] text-muted-foreground">
                              <span className="font-medium text-foreground">{sug.item.name}</span> é dos mais consumidos
                              ({sug.saida} {sug.item.unit} saíram). Mover de <span className="font-mono">{sug.atual}</span> para{' '}
                              <span className="font-mono text-primary">{sug.destino}</span> encurta o picking.
                            </p>
                            <Button
                              variant="outline"
                              size="sm"
                              className="w-full text-[10px] font-bold uppercase"
                              disabled={!canManageItems || aplicandoRealocacao === sug.item.id}
                              onClick={() => void aplicarRealocacao(sug.item, sug.destino)}
                            >
                              {aplicandoRealocacao === sug.item.id ? 'Movendo...' : `Mover para ${sug.destino}`}
                            </Button>
                          </div>
                       ))}
                       {itensSemGiro.length > 0 && (
                          <p className="text-[10px] text-muted-foreground">
                            {itensSemGiro.length} item(ns) ocupando posição nobre sem nenhuma saída no período — candidatos a ir para o fundo da grade.
                          </p>
                       )}
                    </CardContent>
                  </Card>
               </div>
            </div>
          </TabsContent>

          <TabsContent value="abc">
            <CurvaAbcPanel />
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
