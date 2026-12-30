import { useEffect, useMemo, useState } from 'react';
import { Archive, Search, RotateCcw, Package, User, CalendarClock } from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { SwipeActions, SwipeActionPresets } from '@/components/mobile/SwipeActions';
import { EmptyState } from '@/components/ui/empty-state';
import { useArchivedJobs, useJobs, usePaginatedArchivedJobs } from '@/features/jobs';
import type { ArchivedJob } from '@/features/jobs';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useDebounce } from '@/hooks/useDebounce';
import { parseDateOnly } from '@/lib/dateUtils';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAnuncioDeCarga } from '@/hooks/useLiveAnnounce';

const FORMATO_DATA = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const FORMATO_DATA_HORA = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function formatar(valor: string | null, comHora = false): string {
  if (!valor) return '—';
  const data = parseDateOnly(valor) ?? new Date(valor);
  if (Number.isNaN(data.getTime())) return '—';
  return (comHora ? FORMATO_DATA_HORA : FORMATO_DATA).format(data);
}

export default function ArchivedJobsPage() {
  const [busca, setBusca] = useState('');
  const buscaDebounced = useDebounce(busca, 300);
  const { data: arquivadas, isLoading, error, refetch } = useArchivedJobs({ limit: 200, search: buscaDebounced });
  // Paginacao real de `archived_jobs`: `archive_jobs()` MOVE a OS para la, entao
  // paginar a tabela `jobs` trazia a operacao ativa para esta tela.
  const paginados = usePaginatedArchivedJobs();
  const { setSearch: setBuscaPaginada, data: arquivadasPaginadas, totalCount } = paginados;
  const { data: ativas, refetch: refetchAtivas } = useJobs();
  const [restaurando, setRestaurando] = useState<string | null>(null);

  usePageTitle('OS Arquivadas');

  useEffect(() => {
    setBuscaPaginada(buscaDebounced);
  }, [buscaDebounced, setBuscaPaginada]);

  const ativosPorNumero = useMemo(
    () => new Set((ativas ?? []).map((j) => j.order_number)),
    [ativas],
  );

  // O total sai do count exato da consulta paginada; `arquivadas` (limite 200)
  // fica como fonte da linha completa para a restauracao.
  const total = totalCount ?? arquivadas?.length ?? 0;
  useAnuncioDeCarga({ carregando: isLoading, erro: Boolean(error), rotulo: 'OS arquivadas', quantidade: total });

  const handleRestaurar = async (job: ArchivedJob) => {
    // Arquivar so move: a linha continua valida em archived_jobs. Restaurar e'
    // reinserir em jobs com os mesmos campos e apagar do arquivo, na ordem
    // inversa — se o insert falhar, o historico permanece intacto.
    setRestaurando(job.id);
    try {
      const { archived_at: _a, children: _c, ...campos } = job;
      const { error: erroInsert } = await supabase.from('jobs').insert(campos);
      if (erroInsert) throw erroInsert;
      const { error: erroDelete } = await supabase.from('archived_jobs').delete().eq('id', job.id);
      if (erroDelete) throw erroDelete;
      toast.success(`OS ${job.order_number} restaurada para a operação.`);
      await Promise.all([refetch(), refetchAtivas(), paginados.refetch()]);
    } catch (e) {
      toast.error('Não foi possível restaurar a OS', {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setRestaurando(null);
    }
  };

  return (
    <MainLayout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 animate-fade-in">
        <Breadcrumbs />

        <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-2 border-b border-border/40">
          <div>
            <h1 className="text-2xl font-semibold flex items-center gap-2">
              <Archive className="h-6 w-6" />
              OS arquivadas
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Ordens finalizadas que saíram da operação e ficam aqui com toda a produção registrada.
            </p>
          </div>
          {total > 0 && <Badge variant="secondary">{total} arquivada{total === 1 ? '' : 's'}</Badge>}
        </header>

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por OS, cliente ou produto"
            className="pl-9"
            aria-label="Buscar OS arquivada"
          />
        </div>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : error ? (
          <EmptyState
            variant="error"
            title="Não foi possível carregar as OS arquivadas"
            description="A leitura do histórico falhou, então a lista vazia não significa que não há nada arquivado. Nada foi alterado: tente novamente."
            action={{ label: 'Tentar novamente', onClick: () => void refetch() }}
          />
        ) : total === 0 ? (
          <EmptyState
            variant="no-data"
            title={buscaDebounced ? 'Nenhuma OS arquivada corresponde à busca' : 'Nenhuma OS arquivada ainda'}
            description={
              buscaDebounced
                ? 'Ajuste o termo pesquisado para encontrar a ordem.'
                : 'Ordens finalizadas aparecem aqui depois de arquivadas pelo gerente na tela de detalhes da OS.'
            }
          />
        ) : (
          <section className="grid gap-3" aria-label="Lista de OS arquivadas">
            {arquivadasPaginadas?.map((jobView) => {
              // A linha ja vem de `archived_jobs` (todos os campos, inclusive
              // `children`); `arquivadas` serve de reserva quando a consulta
              // paginada nao trouxe o registro.
              const job = arquivadas?.find((a) => a.id === jobView.id) ?? jobView;
              const numeroEmUso = ativosPorNumero.has(job.order_number);
              return (
                <SwipeActions
                  key={job.id}
                  disabled={numeroEmUso || restaurando === job.id}
                  rightActions={[SwipeActionPresets.restore(() => void handleRestaurar(job))]}
                >
                  <Card className="hover:bg-accent/30 transition-colors">
                    <CardContent className="pt-4">
                      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-semibold">OS {job.order_number}</span>
                            <Badge variant="outline" className="gap-1">
                              <User className="h-3 w-3" />
                              {job.client}
                            </Badge>
                            {numeroEmUso && (
                              <Badge variant="warning" title="Existe uma OS ativa com este número">
                                número em uso
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground flex items-center gap-1">
                            <Package className="h-3.5 w-3.5" />
                            {job.product} · {job.quantity} un.
                          </p>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <CalendarClock className="h-3.5 w-3.5" />
                            Agendada {formatar(job.scheduled_date)}
                          </span>
                          <span>Produzido {job.produced_quantity ?? 0} / {job.quantity}</span>
                          <span>Perdido {job.lost_pieces ?? 0}</span>
                          <span>Fim da produção {formatar(job.actual_end_time, true)}</span>
                          <span className="col-span-2">Arquivada em {formatar(job.archived_at, true)}</span>
                        </div>

                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1 shrink-0"
                          disabled={numeroEmUso || restaurando === job.id}
                          onClick={() => void handleRestaurar(job)}
                          title={numeroEmUso ? 'Já existe uma OS ativa com este número' : 'Devolver a OS para a operação'}
                        >
                          <RotateCcw className={`h-3.5 w-3.5 ${restaurando === job.id ? 'animate-spin' : ''}`} />
                          {restaurando === job.id ? 'Restaurando...' : 'Restaurar'}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </SwipeActions>
              );
            })}
          </section>
        )}
        {!isLoading && !error && (totalCount ?? 0) > 0 && (
          <PaginationControls
            totalItems={totalCount ?? 0}
            page={paginados.options.page}
            pageSize={paginados.options.pageSize}
            onPageChange={paginados.goToPage}
            onPageSizeChange={paginados.setPageSize}
            itemLabel={totalCount === 1 ? 'arquivada' : 'arquivadas'}
            className="rounded-lg border bg-card/50"
          />
        )}
      </div>
    </MainLayout>
  );
}
