/* eslint-disable react-hooks/incompatible-library -- Padrões intencionais: sync com sistemas externos, memoização manual por performance, integração com libs (dnd-kit, framer-motion, supabase realtime). */
import { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { useUrlState } from '@/hooks/useUrlState';
import { useVirtualizer } from '@tanstack/react-virtual';
import { cn } from '@/lib/utils';
import { useFuseSearch } from '@/hooks/useFuseSearch';
import { useDebounce } from '@/hooks/useDebounce';
import { useOverflowing } from '@/hooks/use-overflowing';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '@/components/ui/empty-state';
import { format, differenceInDays } from 'date-fns';
import { parseDateOnly } from '@/lib/dateUtils';
import { sanitizeCsvCell } from '@/lib/csvSafety';
import {
  Package, Search, Plus, Eye, GitBranch, 
  FileText, QrCode, Download, CheckSquare,
  ArrowUpDown, X, Tag
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { FavoriteButton, FavoritesDropdown } from '@/components/navigation/FavoritesManager';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { JobsTruncationAlert } from '@/features/jobs/components/JobsTruncationAlert';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { useProductionLots, useTraceabilityMutations, ProductionLot } from '@/features/inventory';
import { useJobs } from '@/features/jobs';
import { lotFormSchema } from '@/features/jobs/types/lot.schema';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import LotDetailsModal from '@/components/traceability/LotDetailsModal';
import LotGenealogyView from '@/components/traceability/LotGenealogyView';
import { TraceabilityStatsCards } from '@/components/traceability/TraceabilityStatsCards';
import { LotQRCode } from '@/components/traceability/LotQRCode';
import { LotLabelPrint } from '@/components/traceability/LotLabelPrint';
import { CreateLotModal, type NewLotState } from '@/components/traceability/CreateLotModal';
import { VoiceButton } from '@/components/voice/VoiceCommands';
import { BlockchainIntegrityCard } from '@/components/traceability/BlockchainIntegrityCard';
import { ElectronicSignatureDialog } from '@/components/traceability/ElectronicSignatureDialog';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth';
import { useFormDraft } from '@/hooks/useFormDraft';
import { motion, AnimatePresence } from 'framer-motion';
import { usePageTitle } from '@/hooks/usePageTitle';

const STATUS_CONFIG: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  active: { label: 'Ativo', variant: 'default' },
  consumed: { label: 'Consumido', variant: 'secondary' },
  expired: { label: 'Expirado', variant: 'destructive' },
  quarantine: { label: 'Quarentena', variant: 'outline' },
  blocked: { label: 'Bloqueado', variant: 'destructive' },
};

const VALID_TRANSITIONS: Record<string, string[]> = {
  active: ['consumed', 'quarantine', 'blocked', 'expired'],
  quarantine: ['active', 'blocked'],
  blocked: ['quarantine', 'active'],
  consumed: [],
  expired: ['blocked'],
};

type SortField = 'lot_number' | 'product_name' | 'quantity' | 'production_date' | 'status';
type SortDir = 'asc' | 'desc';

function novoLoteEmBranco(): NewLotState {
  return {
    lot_number: '', product_name: '', quantity: 0, job_id: '',
    production_date: format(new Date(), 'yyyy-MM-dd'), expiration_date: '', notes: ''
  };
}

export default function TraceabilityPage() {
  usePageTitle("Rastreabilidade | Qualidade + Velocidade");
  const navigate = useNavigate();
  // A.18.49: filtros na URL (recarregar/Voltar/colar link preserva o filtro).
  const [searchTerm, setSearchTerm] = useUrlState('q');
  const [statusFilter, setStatusFilter] = useUrlState('status', 'all');
  // A.6.34: os dois estados existiam sem setter, entao o filtro de periodo
  // nunca podia ser preenchido — as linhas 111-112 testavam string vazia para
  // sempre. Agora a barra de filtros tem os dois campos de data.
  const [dateFrom, setDateFrom] = useUrlState('de');
  const [dateTo, setDateTo] = useUrlState('ate');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedLot, setSelectedLot] = useState<ProductionLot | null>(null);
  const [showGenealogyView, setShowGenealogyView] = useState(false);
  const [qrLot, setQrLot] = useState<ProductionLot | null>(null);
  const [labelLots, setLabelLots] = useState<ProductionLot[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sortField, setSortField] = useState<SortField>('production_date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
    const [signatureModal, setSignatureModal] = useState<{ open: boolean; status: string; validLots: ProductionLot[] }>({ open: false, status: '', validLots: [] });

  const parentRef = useRef<HTMLDivElement>(null);
  // A lista rola mas nem sempre tem descendente focavel (tabela vazia durante o
  // carregamento): sem `tabIndex` a regiao viola `scrollable-region-focusable`,
  // e fixar `tabIndex` sempre criaria parada de Tab quando tudo cabe na tela.
  const { overflowing: listaRolavel } = useOverflowing<HTMLDivElement>(parentRef);

  // A.18.122: o lote tem 7 campos e e digitado com o produto na mao; fechar a
  // aba no meio perdia numero, produto, job e validade.
  const { user } = useAuth();
  const { draft: rascunhoLote, saveDraft: salvarRascunhoLote, clearDraft: limparRascunhoLote } =
    useFormDraft<NewLotState>({ formId: 'create-lot', userId: user?.id });
  const [newLot, setNewLot] = useState<NewLotState>(() => ({
    ...novoLoteEmBranco(),
    ...(rascunhoLote?.values ?? {}),
  }));
  const rascunhoLoteAvisado = useRef(false);
  const loteEnviando = useRef(false);

  // O rascunho e gravado na troca de cada campo (e nao a cada render), para o
  // timer do debounce nao ser cancelado antes de disparar.
  const atualizarLote = useCallback<React.Dispatch<React.SetStateAction<NewLotState>>>(
    (acao) => {
      setNewLot((atual) => {
        const proximo = typeof acao === 'function' ? acao(atual) : acao;
        if (loteEnviando.current) return proximo;
        if (proximo.lot_number.trim() !== '' || proximo.product_name.trim() !== '') {
          salvarRascunhoLote(proximo);
        } else {
          limparRascunhoLote();
        }
        return proximo;
      });
    },
    [salvarRascunhoLote, limparRascunhoLote],
  );

  useEffect(() => {
    if (!showCreateModal || !rascunhoLote || rascunhoLoteAvisado.current) return;
    rascunhoLoteAvisado.current = true;
    toast.info('Rascunho do lote restaurado: continue de onde parou.');
  }, [showCreateModal, rascunhoLote]);


  const { data: lots, isError: lotsError, refetch: refetchLots } = useProductionLots();
  const { data: jobs } = useJobs();
  const { createLot } = useTraceabilityMutations();
    const queryClient = useQueryClient();

  const debouncedSearchTerm = useDebounce(searchTerm, 300);

  const fuseSearchedLots = useFuseSearch(lots || [], debouncedSearchTerm, {
    keys: ['lot_number', 'product_name'],
    threshold: 0.3,
  });

  const filteredAndSortedLots = useMemo(() => {
    const result = fuseSearchedLots.filter(lot => {
      if (statusFilter !== 'all' && lot.status !== statusFilter) return false;
      if (dateFrom && lot.production_date < dateFrom) return false;
      if (dateTo && lot.production_date > dateTo) return false;
      return true;
    });

    result.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'lot_number': cmp = a.lot_number.localeCompare(b.lot_number); break;
        case 'product_name': cmp = a.product_name.localeCompare(b.product_name); break;
        case 'quantity': cmp = a.quantity - b.quantity; break;
        case 'production_date': cmp = a.production_date.localeCompare(b.production_date); break;
        case 'status': cmp = a.status.localeCompare(b.status); break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return result;
  }, [fuseSearchedLots, statusFilter, dateFrom, dateTo, sortField, sortDir]);
  const rowVirtualizer = useVirtualizer({
    count: filteredAndSortedLots.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 64,
    overscan: 10,
  });


  const handleCreateLot = () => {
    // A checagem manual so via campo vazio e quantidade <= 0: deixava passar
    // quantidade fracionada, numero de lote/produto acima do limite da coluna e
    // job_id que nao e uuid — o erro so aparecia como falha do banco.
    const validacao = lotFormSchema.safeParse({
      lot_number: newLot.lot_number,
      product_name: newLot.product_name,
      quantity: newLot.quantity,
      job_id: newLot.job_id || null,
      notes: newLot.notes || null,
    });
    if (!validacao.success) {
      toast.error(validacao.error.issues[0].message);
      return;
    }
    // Mesmo padrao do embarque: o rascunho so cai quando o lote e criado; se a
    // mutation falhar, o que foi digitado continua guardado.
    loteEnviando.current = true;
    createLot.mutate({
      ...newLot,
      job_id: newLot.job_id || undefined,
      expiration_date: newLot.expiration_date || undefined,
      notes: newLot.notes || undefined
    }, {
      onSuccess: () => {
        limparRascunhoLote();
        setShowCreateModal(false);
        setNewLot(novoLoteEmBranco());
      },
      onError: () => {
        // Nao foi criado: o rascunho volta a valer para o usuario nao redigitar.
        loteEnviando.current = false;
      }
    });
  };

  const processBulkStatusUpdate = useCallback(async (validLots: ProductionLot[], newStatus: string, reason?: string): Promise<{ applied: boolean; appliedIds: string[]; abortedIds: string[]; message?: string }> => {
      const lotIds = validLots.map(l => l.id);
      if (lotIds.length === 0) return { applied: false, appliedIds: [], abortedIds: [], message: 'Nenhum lote selecionado.' };

      // Revalida contra o estado ATUAL no banco (nao usa a lista filtrada da tela,
      // que pode esconder lotes que mudaram de status e pode estar desatualizada).
      const { data: freshLots, error: fetchError } = await supabase
        .from('production_lots')
        .select('id, status, notes')
        .in('id', lotIds);
      if (fetchError) throw fetchError;

      const freshById = new Map((freshLots || []).map(l => [l.id, l]));
      const appliedIds: string[] = [];
      const abortedIds: string[] = [];

      for (const lot of validLots) {
        const current = freshById.get(lot.id);
        // Lote sumiu ou mudou para status que nao permite mais a transicao: aborta so esse.
        if (!current || !VALID_TRANSITIONS[current.status]?.includes(newStatus)) {
          abortedIds.push(lot.id);
          continue;
      }
        const { error: updateError } = await supabase
          .from('production_lots')
          .update({
            status: newStatus,
            notes: reason ? `${current.notes || ''}\n[Assinado]: ${reason}` : (current.notes ?? null),
          })
          .eq('id', lot.id)
          .eq('status', current.status); // guard: nao sobscreve se mudou entre a leitura e o update
        if (updateError) throw updateError;
        appliedIds.push(lot.id);
      }

      // Abortou ao menos um lote? Operacao parcial ou total: nao registra assinatura
      // de sucesso (o dialogo so audita o que foi aplicado), e informa o conflito.
      if (abortedIds.length > 0 && appliedIds.length === 0) {
        return { applied: false, appliedIds: [], abortedIds, message: `${abortedIds.length} lote(s) deixaram de ser elegíveis para "${STATUS_CONFIG[newStatus]?.label || newStatus}". Reabra a assinatura para reconfirmar.` };
      }

      if (appliedIds.length > 0) {
        toast.success(`${appliedIds.length} lote(s) atualizados para ${STATUS_CONFIG[newStatus]?.label || newStatus}`);
        setSelectedIds(new Set());
              await queryClient.invalidateQueries({ queryKey: ['production-lots'] });
      }
      return { applied: appliedIds.length > 0, appliedIds, abortedIds };
          }, [queryClient]);

  const handleBulkStatusChange = useCallback((newStatus: string) => {
    const validLots = filteredAndSortedLots.filter(l =>
      selectedIds.has(l.id) && VALID_TRANSITIONS[l.status]?.includes(newStatus)
    );
    if (validLots.length === 0) {
      toast.error('Nenhum lote pode ser alterado para este status');
      return;
    }

    if (['blocked', 'quarantine', 'active'].includes(newStatus)) {
        setSignatureModal({ open: true, status: newStatus, validLots });
    } else {
        void processBulkStatusUpdate(validLots, newStatus);
    }
  }, [filteredAndSortedLots, selectedIds, processBulkStatusUpdate]);


  const handleExportCSV = () => {
    const headers = ['Lote', 'Produto', 'Quantidade', 'Produzido', 'Status', 'Data Produção', 'Validade', 'Job'];
    // A.6.24: `r.join(';')` cru quebrava a planilha quando o nome do produto
    // tinha ponto e virgula, aspas ou quebra de linha — e nada barrava
    // formula (nome com "=" virava formula no Excel). Mesmo escape do
    // manifesto de embalagem (PackagingDashboard.tsx).
    const escape = (v: unknown) => {
      const str = sanitizeCsvCell(v === null || v === undefined ? '' : String(v));
      return /[",;\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const rows = filteredAndSortedLots.map(l => [
      l.lot_number, l.product_name, l.quantity, l.produced_quantity,
      STATUS_CONFIG[l.status]?.label || l.status,
      format(parseDateOnly(l.production_date) ?? new Date(), 'dd/MM/yyyy'),
      l.expiration_date ? format(parseDateOnly(l.expiration_date) ?? new Date(), 'dd/MM/yyyy') : '',
      l.job?.order_number || ''
    ]);
    const csv = [headers, ...rows].map(r => r.map(escape).join(';')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rastreabilidade-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV exportado com sucesso');
  };

  const getExpirationBadge = (lot: ProductionLot) => {
    if (!lot.expiration_date || lot.status !== 'active') return null;
    const daysLeft = differenceInDays(parseDateOnly(lot.expiration_date) ?? new Date(), new Date());
    if (daysLeft < 0) return <Badge variant="destructive" className="text-[11px]">Expirado</Badge>;
    if (daysLeft <= 3) return <Badge variant="destructive" className="text-[11px] motion-safe:animate-pulse">⚠ {daysLeft}d</Badge>;
    if (daysLeft <= 7) return <Badge variant="outline" className="text-[11px] text-warning border-warning/40 bg-warning/10">⏰ {daysLeft}d</Badge>;
    return null;
  };

  const selectAll = () => {
    if (selectedIds.size === filteredAndSortedLots.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredAndSortedLots.map(l => l.id)));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  return (
    <MainLayout>
      <div className="space-y-6 pb-20">
        <Breadcrumbs />

        {/* A.18.4: sem isto, leitura de lote falha aparecia como "nenhum lote
            encontrado" — o rastreio parecia limpo quando estava sem dado. */}
        {lotsError && (
          <EmptyState
            variant="error"
            title="Não foi possível carregar os lotes"
            description="A rastreabilidade está vazia porque a leitura falhou, não porque não há lote. Tente novamente."
            action={{ label: 'Tentar novamente', onClick: () => void refetchLots() }}
          />
        )}

        <ElectronicSignatureDialog
          open={signatureModal.open}
          onOpenChange={(open) => setSignatureModal(prev => ({ ...prev, open }))}
          onConfirm={(reason) =>
            processBulkStatusUpdate(signatureModal.validLots, signatureModal.status, reason)
          }
          title={`Assinar Alteração: ${STATUS_CONFIG[signatureModal.status]?.label}`}
                  description={`Você está orquestrando a alteração de status de ${signatureModal.validLots.length} lote(s) elegível(is). Confirmar identidade para compliance.`}
          operationMetadata={{
                    lotes: signatureModal.validLots.map(l => l.id),
            status_destino: signatureModal.status,
                    quantidade_lotes: signatureModal.validLots.length,
          }}
        />

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl text-title font-black tracking-tighter flex items-center gap-3">
                <Package className="h-8 w-8 text-primary animate-float" />
                Rastreabilidade
              </h1>
              <FavoriteButton path="/traceability" name="Rastreabilidade" />
            </div>
            <p className="text-muted-foreground text-xs uppercase tracking-tighter">Genealogia Profunda, Monitoramento Blockchain e Compliance FDA/GAMP5</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <VoiceButton />
            <FavoritesDropdown onNavigate={(url) => navigate(url)} />
            <Button variant="outline" size="sm" onClick={handleExportCSV}>
              <Download className="h-4 w-4 mr-1" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => {
              if (selectedIds.size === 0) {
                toast.error('Selecione pelo menos um lote');
                return;
              }
              setLabelLots(filteredAndSortedLots.filter(l => selectedIds.has(l.id)));
            }}>
              <Tag className="h-4 w-4 mr-1" /> QR Lote
            </Button>
            <Button className="font-bold" onClick={() => setShowCreateModal(true)}>
              <Plus className="h-4 w-4 mr-2" /> Novo Lote
            </Button>
          </div>
        </div>

        {/* Etapa 180 — a página lista os lotes das OS carregadas em conjunto. */}
        <JobsTruncationAlert />

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-3">
             <TraceabilityStatsCards lots={lots || []} />
          </div>
          <div className="lg:col-span-1">
             <BlockchainIntegrityCard />
          </div>
        </div>

        <AnimatePresence>
          {selectedIds.size > 0 && (
            <motion.div initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 50 }}
              className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-card/80 border border-primary/20 shadow-2xl rounded-full px-6 py-3 flex items-center gap-6 backdrop-blur-xl">
               <div className="flex items-center gap-2 pr-6 border-r border-border">
                  <CheckSquare className="h-5 w-5 text-primary" />
                  <span className="font-bold text-sm">{selectedIds.size} selecionados</span>
               </div>
               <div className="flex items-center gap-2">
                 <Button size="sm" variant="outline" className="border-success/20 text-success hover:bg-success" onClick={() => handleBulkStatusChange('active')}>Liberar</Button>
                 <Button size="sm" variant="outline" className="border-warning/20 text-warning hover:bg-warning/10" onClick={() => handleBulkStatusChange('quarantine')}>Quarentena</Button>
                 <Button size="sm" variant="outline" className="border-destructive/20 text-destructive hover:bg-destructive/10" onClick={() => handleBulkStatusChange('blocked')}>Bloquear</Button>
                 <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}><X className="h-4 w-4" /></Button>
               </div>
            </motion.div>
          )}
        </AnimatePresence>

        <Card className="bg-card/40 backdrop-blur-xl border-border/50 overflow-hidden">
          <CardHeader className="bg-muted/30 border-b border-border/50">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-xl flex items-center gap-2">
                   <FileText className="h-5 w-5 text-primary" /> Orquestração de Lotes (Audit Trail Blockchain)
                </CardTitle>
                <CardDescription className="font-mono text-[10px] uppercase tracking-widest">{filteredAndSortedLots.length} registros auditáveis com integridade verificada</CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Buscar lotes..." className="pl-10 w-[200px]" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[130px]"><SelectValue placeholder="Status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    <SelectItem value="active">Ativos</SelectItem>
                    <SelectItem value="quarantine">Quarentena</SelectItem>
                    <SelectItem value="blocked">Bloqueados</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  type="date"
                  aria-label="Produzido a partir de"
                  title="Produzido a partir de"
                  className="w-[145px]"
                  value={dateFrom}
                  max={dateTo || undefined}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
                <Input
                  type="date"
                  aria-label="Produzido até"
                  title="Produzido até"
                  className="w-[145px]"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(e) => setDateTo(e.target.value)}
                />
                {(dateFrom || dateTo) && (
                  <Button variant="ghost" size="sm" onClick={() => { setDateFrom(''); setDateTo(''); }}>
                    Limpar período
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- regiao rolavel precisa ser alcancavel por teclado (axe scrollable-region-focusable) */}
            <div className="relative h-[600px] overflow-auto scrollbar-thin" ref={parentRef} tabIndex={listaRolavel ? 0 : undefined}>
              <Table caption="Lotes rastreados, ordenáveis por coluna">
                <TableHeader className="sticky top-0 z-20 bg-card">
                  <TableRow className="bg-muted/30 border-b">
                    <TableHead className="w-10 pl-6"><Checkbox checked={selectedIds.size === filteredAndSortedLots.length && filteredAndSortedLots.length > 0} onCheckedChange={selectAll} /></TableHead>
                    <SortableHead label="Lote" field="lot_number" current={sortField} dir={sortDir} onSort={toggleSort} />
                    <SortableHead label="Produto" field="product_name" current={sortField} dir={sortDir} onSort={toggleSort} />
                    <SortableHead label="Status" field="status" current={sortField} dir={sortDir} onSort={toggleSort} />
                    <TableHead>Produzido</TableHead>
                    <TableHead className="text-right pr-6">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: 'relative' }}>
                  {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                    const lot = filteredAndSortedLots[virtualRow.index];
                    return (
                      <TableRow
                        key={lot.id}
                        className={cn(selectedIds.has(lot.id) ? 'bg-primary/5' : '', "absolute w-full border-b")}
                        style={{
                          height: `${virtualRow.size}px`,
                          transform: `translateY(${virtualRow.start}px)`,
                        }}
                      >
                        <TableCell className="pl-6 w-10"><Checkbox checked={selectedIds.has(lot.id)} onCheckedChange={() => toggleSelect(lot.id)} /></TableCell>
                        <TableCell className="font-mono font-black text-[11px]">{lot.lot_number}</TableCell>
                        <TableCell className="font-bold text-xs">{lot.product_name}</TableCell>
                        <TableCell>
                          <Badge variant={STATUS_CONFIG[lot.status]?.variant || 'default'} className="text-[10px] uppercase font-black">
                            {STATUS_CONFIG[lot.status]?.label || lot.status}
                          </Badge>
                          {getExpirationBadge(lot)}
                        </TableCell>
                        <TableCell>
                           <div className="flex flex-col gap-1 w-24">
                              <span className="text-[10px] font-bold">{lot.produced_quantity} / {lot.quantity}</span>
                              <Progress value={(lot.produced_quantity / lot.quantity) * 100} className="h-1" />
                           </div>
                        </TableCell>
                        <TableCell className="text-right pr-6">
                           <div className="flex justify-end gap-1">
                             <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Ver detalhes do lote ${lot.lot_number}`} onClick={() => setSelectedLot(lot)}><Eye className="h-4 w-4" /></Button>
                             <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" aria-label={`Ver genealogia do lote ${lot.lot_number}`} onClick={() => { setSelectedLot(lot); setShowGenealogyView(true); }}><GitBranch className="h-4 w-4" /></Button>
                             <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Abrir QR code do lote ${lot.lot_number}`} onClick={() => setQrLot(lot)}><QrCode className="h-4 w-4" /></Button>
                             <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Imprimir etiqueta do lote ${lot.lot_number}`} onClick={() => setLabelLots([lot])}><Tag className="h-4 w-4" /></Button>
                           </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      {selectedLot && !showGenealogyView && <LotDetailsModal lot={selectedLot} open={!!selectedLot} onClose={() => setSelectedLot(null)} />}
      {selectedLot && showGenealogyView && <LotGenealogyView lot={selectedLot} open={showGenealogyView} onClose={() => { setShowGenealogyView(false); setSelectedLot(null); }} />}
      {qrLot && <LotQRCode lot={qrLot} open={!!qrLot} onClose={() => setQrLot(null)} />}
      <LotLabelPrint lots={labelLots} open={labelLots.length > 0} onClose={() => setLabelLots([])} />
      <CreateLotModal
        open={showCreateModal}
        onOpenChange={setShowCreateModal}
        newLot={newLot}
        setNewLot={atualizarLote}
        jobs={jobs}
        onCreateLot={handleCreateLot}
        isPending={createLot.isPending}
        valorInicial={novoLoteEmBranco()}
      />
    </MainLayout>
  );
}

interface SortableHeadProps {
  label: string;
  field: SortField;
  current: SortField;
  dir: SortDir;
  onSort: (field: SortField) => void;
}

function SortableHead({ label, field, current, dir, onSort }: SortableHeadProps) {
  return (
    <TableHead aria-sort={current === field ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <Button variant="ghost" size="sm" className="h-auto p-0 font-black uppercase text-[10px] tracking-widest hover:bg-transparent" onClick={() => onSort(field)}>
        {label} <ArrowUpDown className={`ml-1 h-3 w-3 ${current === field ? 'text-primary' : 'text-muted-foreground/30'}`} />
      </Button>
    </TableHead>
  );
}
