import { useState } from 'react';
import { Archive, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useDebounce } from '@/hooks/useDebounce';
import { parseDateOnly } from '@/lib/dateUtils';
import { useArchivedJobs, type ArchivedJob } from '@/features/jobs/hooks/useArchivedJobs';

function formatarArquivadaEm(valor: string): string {
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? '-' : data.toLocaleString('pt-BR');
}

function formatarDataAgendada(valor: string | null): string {
  return parseDateOnly(valor)?.toLocaleDateString('pt-BR') ?? '-';
}

/** Tabelas filhas arquivadas junto com a OS, em `archived_jobs.children`. */
function listarPacoteDeFilhos(children: ArchivedJob['children']): Array<{ tabela: string; total: number }> {
  if (!children || typeof children !== 'object' || Array.isArray(children)) return [];
  return Object.entries(children as Record<string, unknown>)
    .map(([tabela, linhas]) => ({ tabela, total: Array.isArray(linhas) ? linhas.length : 0 }))
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);
}

function LinhaDeDetalhe({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="space-y-0.5">
      <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{rotulo}</p>
      <p className="text-sm font-medium break-words">{valor}</p>
    </div>
  );
}

/**
 * Historico de OS arquivadas: o aviso de "Arquivar OS" promete que a OS "ficara
 * no historico de arquivadas", mas nenhuma tela lia `archived_jobs`. Somente
 * gerente e admin passam pela policy de SELECT da tabela, por isso a aba e'
 * condicionada ao papel em AuditTrailPage.
 */
export function ArchivedJobsTab() {
  const [busca, setBusca] = useState('');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [selecionada, setSelecionada] = useState<ArchivedJob | null>(null);
  const buscaDebounced = useDebounce(busca, 300);

  const { data, isLoading, error } = useArchivedJobs({ busca: buscaDebounced, de, ate });
  const pacote = selecionada ? listarPacoteDeFilhos(selecionada.children) : [];

  return (
    <section className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="space-y-1.5 lg:col-span-2">
          <Label htmlFor="arquivadas-busca">Buscar</Label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden />
            <Input
              id="arquivadas-busca"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Pedido, cliente ou produto"
              className="pl-9"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="arquivadas-de">Arquivada de</Label>
          <Input id="arquivadas-de" type="date" value={de} onChange={(e) => setDe(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="arquivadas-ate">Arquivada até</Label>
          <Input id="arquivadas-ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
        </div>
      </div>

      {isLoading && (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      )}

      {error && (
        <div className="text-sm text-destructive p-4 border border-destructive/30 rounded-md bg-destructive/10">
          Não foi possível carregar as OS arquivadas. O histórico é restrito a gerente e administrador.
        </div>
      )}

      {!isLoading && !error && (data?.length ?? 0) === 0 && (
        <div className="text-sm text-muted-foreground text-center py-16 border border-dashed border-border rounded-md">
          Nenhuma OS arquivada encontrada com os filtros atuais.
        </div>
      )}

      {!isLoading && !error && (data?.length ?? 0) > 0 && (
        <div className="rounded-md border border-border overflow-x-auto">
          <Table caption="Ordens de servico arquivadas">
            <TableHeader>
              <TableRow>
                <TableHead>OS</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Produto</TableHead>
                <TableHead>Produzido</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Máquina</TableHead>
                <TableHead>Arquivada em</TableHead>
                <TableHead className="sr-only">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.map((os) => (
                <TableRow key={os.id}>
                  <TableCell className="font-bold">{os.order_number}</TableCell>
                  <TableCell>{os.client}</TableCell>
                  <TableCell>{os.product}</TableCell>
                  <TableCell>
                    {os.produced_quantity ?? 0}/{os.quantity}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{os.status}</Badge>
                  </TableCell>
                  <TableCell>{os.machine_name ?? '-'}</TableCell>
                  <TableCell>{formatarArquivadaEm(os.archived_at)}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelecionada(os)}
                      aria-label={`Ver detalhes da OS arquivada ${os.order_number}`}
                    >
                      Detalhes
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={selecionada !== null} onOpenChange={(aberto) => { if (!aberto) setSelecionada(null); }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Archive className="h-4 w-4" aria-hidden />
              OS arquivada {selecionada?.order_number}
            </DialogTitle>
            <DialogDescription>
              Registro somente leitura, movido de operação para o histórico.
            </DialogDescription>
          </DialogHeader>

          {selecionada && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <LinhaDeDetalhe rotulo="Pedido" valor={selecionada.order_number} />
                <LinhaDeDetalhe rotulo="Cliente" valor={selecionada.client} />
                <LinhaDeDetalhe rotulo="Produto" valor={selecionada.product} />
                <LinhaDeDetalhe rotulo="Técnica" valor={selecionada.technique_id} />
                <LinhaDeDetalhe rotulo="Máquina" valor={selecionada.machine_name ?? '-'} />
                <LinhaDeDetalhe rotulo="Status" valor={selecionada.status} />
                <LinhaDeDetalhe rotulo="Prioridade" valor={selecionada.priority} />
                <LinhaDeDetalhe rotulo="Quantidade" valor={String(selecionada.quantity)} />
                <LinhaDeDetalhe rotulo="Produzido" valor={String(selecionada.produced_quantity ?? 0)} />
                <LinhaDeDetalhe rotulo="Perdas" valor={String(selecionada.lost_pieces ?? 0)} />
                <LinhaDeDetalhe rotulo="Agendada para" valor={formatarDataAgendada(selecionada.scheduled_date)} />
                <LinhaDeDetalhe rotulo="Arquivada em" valor={formatarArquivadaEm(selecionada.archived_at)} />
                <LinhaDeDetalhe
                  rotulo="Início real"
                  valor={selecionada.actual_start_time ? formatarArquivadaEm(selecionada.actual_start_time) : '-'}
                />
                <LinhaDeDetalhe
                  rotulo="Fim real"
                  valor={selecionada.actual_end_time ? formatarArquivadaEm(selecionada.actual_end_time) : '-'}
                />
                <LinhaDeDetalhe rotulo="Referência externa" valor={selecionada.external_ref ?? '-'} />
              </div>

              {(selecionada.notes || selecionada.cancel_reason) && (
                <div className="space-y-3">
                  {selecionada.notes && <LinhaDeDetalhe rotulo="Observações" valor={selecionada.notes} />}
                  {selecionada.cancel_reason && (
                    <LinhaDeDetalhe rotulo="Motivo do cancelamento" valor={selecionada.cancel_reason} />
                  )}
                </div>
              )}

              <div className="space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Pacote arquivado junto
                </p>
                {pacote.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum registro filho foi arquivado com esta OS.</p>
                ) : (
                  <ul className="space-y-1">
                    {pacote.map((item) => (
                      <li key={item.tabela} className="text-sm flex items-center justify-between gap-4">
                        <span className="font-mono text-xs">{item.tabela}</span>
                        <span className="text-muted-foreground">{item.total} registro(s)</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
