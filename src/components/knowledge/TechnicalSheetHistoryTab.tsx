import { format } from 'date-fns';
import { AlertCircle, History } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { useTechnicalSheetAudit } from '@/hooks/technical-sheets/useTechnicalSheetsQueries';

type AuditLogs = Exclude<ReturnType<typeof useTechnicalSheetAudit>['data'], undefined>;

// Colunas de controle: mudam em toda gravacao (ou a cada visualizacao) e
// poluiriam o antes/depois sem dizer nada sobre a ficha.
const CAMPOS_IGNORADOS = new Set(['updated_at', 'updated_by', 'view_count']);

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const formatarValor = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

const diffCampos = (previousData: unknown, newData: unknown) => {
  const antes = asRecord(previousData);
  const depois = asRecord(newData);
  if (!antes || !depois) return [];

  return [...new Set([...Object.keys(antes), ...Object.keys(depois)])]
    .filter((campo) => !CAMPOS_IGNORADOS.has(campo))
    .map((campo) => ({ campo, antes: formatarValor(antes[campo]), depois: formatarValor(depois[campo]) }))
    .filter(({ antes: a, depois: d }) => a !== d);
};

interface TechnicalSheetHistoryTabProps {
  auditLogs: AuditLogs;
  isError?: boolean;
  isLoading: boolean;
}

export function TechnicalSheetHistoryTab({ auditLogs, isLoading: isLoadingAudit, isError: isAuditError = false }: TechnicalSheetHistoryTabProps) {
  return (
                  <ScrollArea className="h-full">
                <div className="p-6">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h3 className="text-lg font-semibold">Log de Alterações</h3>
                      <p className="text-sm text-muted-foreground">Rastreabilidade completa de edições e homologações</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {isLoadingAudit ? (
                      <div className="text-center py-4 text-xs text-muted-foreground">Carregando histórico...</div>
                    ) : isAuditError ? (
                      <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm font-medium flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 text-destructive" aria-hidden="true" />
                        Não foi possível carregar o log de alterações desta ficha.
                      </div>
                    ) : auditLogs.length > 0 ? (
                      auditLogs.map((log) => {
                        const profiles = (log.profiles ?? null) as { avatar_url?: string | null; full_name?: string | null } | null;
                        const alteracoes = diffCampos(log.previous_data, log.new_data);
                        // Abrir a ficha incrementa view_count (RPC increment_sheet_view_count),
                        // o que gera registro de UPDATE sem nenhuma edicao real.
                        const semMudanca = Boolean(log.previous_data && log.new_data) && alteracoes.length === 0;
                        return (
                        <div key={log.id} className="relative pl-8 pb-8 border-l last:border-l-0">
                          <div className={`absolute -left-1.5 top-0 w-3 h-3 rounded-full ${
                            log.action === 'CREATE' ? 'bg-success' :
                            log.action === 'DELETE' ? 'bg-rose-500' : 'bg-primary'
                          } shadow-sm`} />
                          <div className="bg-muted/30 p-4 rounded-lg border border-border/50">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs font-bold uppercase tracking-wider">
                                {log.action === 'CREATE' ? 'Criação' :
                                 log.action === 'UPDATE' ? 'Atualização' :
                                 log.action === 'VERSION_BUMP' ? 'Nova Versão' : log.action}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {log.created_at ? format(new Date(log.created_at), "dd/MM/yyyy 'às' HH:mm") : '-'}
                              </span>
                            </div>
                            <p className="text-sm">
                              {log.change_summary || (
                                log.action === 'CREATE' ? 'Ficha técnica criada.' :
                                semMudanca ? 'Nenhum parâmetro da ficha mudou neste registro.' :
                                'Alterações realizadas nos parâmetros.'
                              )}
                            </p>
                            {alteracoes.length > 0 ? (
                              <ul className="mt-3 space-y-2">
                                  {alteracoes.map(({ campo, antes, depois }) => (
                                    <li key={campo} className="rounded border border-border/50 bg-background/50 p-2">
                                      <p className="text-xs font-semibold">{campo}</p>
                                      <div className="mt-1 grid gap-1 sm:grid-cols-2">
                                        <p className="text-xs text-muted-foreground break-words">
                                          <span className="font-medium">Antes:</span>{' '}
                                          <span className="line-through">{antes}</span>
                                        </p>
                                        <p className="text-xs break-words">
                                          <span className="font-medium text-muted-foreground">Depois:</span> {depois}
                                        </p>
                                      </div>
                                    </li>
                                  ))}
                              </ul>
                            ) : null}
                            <div className="flex items-center gap-2 mt-3">
                              {profiles?.avatar_url ? (
                                <img src={profiles.avatar_url} alt={profiles.full_name ?? ''} loading="lazy" decoding="async" className="h-6 w-6 rounded-full" />
                              ) : (
                                <div className="h-6 w-6 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-bold">
                                  {profiles?.full_name?.substring(0, 2).toUpperCase() || '??'}
                                </div>
                              )}
                              <span className="text-xs font-medium">{profiles?.full_name || 'Sistema'}</span>
                            </div>
                          </div>
                        </div>
                        );
                      })
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <History className="h-8 w-8 mx-auto mb-2 opacity-20" />
                        <p className="text-xs">Nenhum registro de auditoria encontrado.</p>
                      </div>
                    )}
                  </div>
                </div>
              </ScrollArea>
  );
}
