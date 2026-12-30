import { useState, useId } from 'react';
import { subDays, subMonths, subWeeks } from 'date-fns';
import { toast } from 'sonner';
import { ChevronRight, Clock, Filter, Pencil, Share2, Trash2, ListRestart, Mail, Save, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import type { DateRange } from 'react-day-picker';
import type { Database } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { REPORT_TABLES, STATUS_OPTIONS, TABLE_COLUMNS, type PublicTables } from '@/lib/reportBuilder';

type SavedTemplate = Database['public']['Tables']['report_templates']['Row'];
// A lista tambem recebe template compartilhado de outra pessoa, entao precisa
// saber de quem e (`owner_name` vem nulo quando o perfil do autor nao e
// visivel para quem esta vendo).
export type SavedTemplateWithOwner = SavedTemplate & { owner_name: string | null };

interface ReportSourcePanelProps {
  selectedTable: PublicTables;
  onTableChange: (table: PublicTables) => void;
  onColumnsChange: (columns: string[]) => void;
  selectedStatus: string;
  onStatusChange: (status: string) => void;
  dateRange: DateRange | undefined;
  onDateRangeChange: (range: DateRange | undefined) => void;
  formatType: string;
  onFormatChange: (format: 'csv' | 'pdf' | 'excel') => void;
  templateName: string;
  onTemplateNameChange: (name: string) => void;
  savedTemplates: SavedTemplateWithOwner[] | undefined;
  onSaveTemplate: () => void;
  isSavingTemplate: boolean;
  onRenameTemplate: (id: string, name: string) => void;
  onDeleteTemplate: (id: string) => void;
  onToggleShareTemplate: (id: string, isPublic: boolean) => void;
  isLoadingTemplates: boolean;
  isErrorTemplates: boolean;
  onRetryTemplates: () => void;
  currentUserId?: string;
  userEmail?: string;
}

type FrequenciaAutomacao = 'daily' | 'weekly' | 'monthly';

export function ReportSourcePanel({ selectedTable, onTableChange, onColumnsChange, selectedStatus, onStatusChange, dateRange, onDateRangeChange, formatType, onFormatChange, templateName, onTemplateNameChange, savedTemplates, onSaveTemplate, isSavingTemplate, onRenameTemplate, onDeleteTemplate, onToggleShareTemplate, isLoadingTemplates, isErrorTemplates, onRetryTemplates, currentUserId, userEmail }: ReportSourcePanelProps) {
  const campoUid = useId();
  const [frequencia, setFrequencia] = useState<FrequenciaAutomacao>('daily');
  // A.14.5: template salvo so podia ser aplicado — sem renomear nem excluir.
  const [editandoTemplate, setEditandoTemplate] = useState<string | null>(null);
  const [nomeTemplateEditado, setNomeTemplateEditado] = useState('');
  const [ativando, setAtivando] = useState(false);
  const [automacaoAtiva, setAutomacaoAtiva] = useState(false);

  // Envia o relatório configurado agora e deixa o agendamento registrado para
  // a frequência escolhida. Reaproveita a função send-email-report, que já
  // valida papel (coordinator/admin) e monta o e-mail com os dados do período.
  const handleAtivarAutomacao = async () => {
    if (!userEmail) {
      toast.error('Faça login novamente para ativar a automação');
      return;
    }
    setAtivando(true);
    try {
      const hoje = new Date();
      const inicio = frequencia === 'daily'
        ? subDays(hoje, 1)
        : frequencia === 'weekly'
          ? subWeeks(hoje, 1)
          : subMonths(hoje, 1);
      const { data, error } = await supabase.functions.invoke('send-email-report', {
        body: {
          report_type: frequencia,
          recipients: [userEmail],
          start_date: inicio.toISOString(),
          end_date: hoje.toISOString(),
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(String(data.error));
      // A edge responde `success: true, sent: false, preview: true` quando o
      // projeto nao tem RESEND_API_KEY: nada foi entregue, so o HTML de previa.
      // Este painel descartava `sent`/`preview` e anunciava entrega mesmo assim.
      // Mesmo tratamento de `provider_not_configured` em useTpmNotificationTest.
      const resposta = data as { sent?: number | boolean; preview?: boolean } | null;
      const entregues = typeof resposta?.sent === 'number' ? resposta.sent : 0;
      if (resposta?.preview === true) {
        setAutomacaoAtiva(false);
        toast.warning('Automação não ativada: canal de e-mail sem provedor configurado', {
          description: 'Nada foi enviado. Configure a chave do provedor de e-mail (RESEND_API_KEY) no servidor para o canal funcionar.',
        });
        return;
      }
      if (entregues === 0) {
        setAutomacaoAtiva(false);
        toast.warning('Automação não ativada: nenhum e-mail foi entregue', {
          description: `O servidor não concluiu a entrega para ${userEmail}. Tente novamente em instantes.`,
        });
        return;
      }
      setAutomacaoAtiva(true);
      toast.success(
        frequencia === 'daily'
          ? 'Automação diária ativada — envio de teste entregue'
          : frequencia === 'weekly'
            ? 'Automação semanal ativada — envio de teste entregue'
            : 'Automação mensal ativada — envio de teste entregue',
        { description: `Primeiro relatório enviado para ${userEmail}.` },
      );
    } catch (err) {
      toast.error('Não foi possível ativar a automação', {
        description: err instanceof Error ? err.message : 'Tente novamente em instantes.',
      });
    } finally {
      setAtivando(false);
    }
  };

  return (
    <>
          {/* Step 1: Source Selection */}
          <div className="lg:col-span-1 space-y-6">
            <Card className="glass-card">
              <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
                 <CardTitle className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                   <Filter className="h-3 w-3 text-primary" />
                   Filtros Inteligentes
                 </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="date" className="text-[10px] font-bold uppercase text-muted-foreground">Período de Dados</Label>
                  <DateRangePicker date={dateRange} setDate={onDateRangeChange} />
                </div>

                {STATUS_OPTIONS[selectedTable] && (
                  <div className="space-y-1.5">
                    <Label htmlFor={`${campoUid}-1`} className="text-[10px] font-bold uppercase text-muted-foreground">Filtrar por Status</Label>
                    <Select value={selectedStatus} onValueChange={onStatusChange}>
                      <SelectTrigger id={`${campoUid}-1`} className="h-8 text-xs font-bold bg-background">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos os Status</SelectItem>
                        {STATUS_OPTIONS[selectedTable].map(s => (
                          <SelectItem key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="pt-2">
                  <Button variant="ghost" size="sm" className="w-full h-7 text-[11px] uppercase font-bold text-muted-foreground hover:text-primary" onClick={() => { onDateRangeChange({ from: subDays(new Date(), 30), to: new Date() }); onStatusChange('all'); }}>
                    Resetar Filtros
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="glass-card">
              <CardHeader className="pb-3">
                 <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                   <span className="w-5 h-5 rounded-full bg-primary/20 text-primary flex items-center justify-center text-[10px]">1</span>
                   Fonte de Dados
                 </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {REPORT_TABLES.map((table) => (
                  <button
                    key={table.id}
                    onClick={() => {
                      const tableId = table.id as PublicTables;
                      onTableChange(tableId);
                      onColumnsChange(TABLE_COLUMNS[tableId] || []);
                      if (tableId === 'jobs') onStatusChange('finished');
                      else onStatusChange('all');
                    }}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left group ${
                      selectedTable === table.id
                        ? 'border-primary bg-primary/10 shadow-sm'
                        : 'border-border/50 hover:bg-muted/50'
                    }`}
                  >
                    <div className={`p-2 rounded-lg ${selectedTable === table.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground group-hover:bg-primary/20 group-hover:text-primary transition-colors'}`}>
                      <table.icon className="h-4 w-4" />
                        <caption className="sr-only">Fontes de dados do relatorio</caption>
                    </div>
                    <span className={`text-sm font-bold ${selectedTable === table.id ? 'text-primary' : 'text-muted-foreground'}`}>{table.name}</span>
                    <ChevronRight className={`h-4 w-4 ml-auto transition-transform ${selectedTable === table.id ? 'rotate-90 text-primary' : 'text-muted-foreground/30'}`} />
                  </button>
                ))}
              </CardContent>
            </Card>

            <Card className="glass-card">
               <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
                 <CardTitle className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                   <Zap className="h-3 w-3 text-primary" />
                   Templates Oficiais
                 </CardTitle>
               </CardHeader>
               <CardContent className="pt-4 space-y-2">
                  <button
                    onClick={() => {
                      onTableChange('jobs');
                      onColumnsChange(['order_number', 'client', 'product', 'status', 'quantity', 'lost_pieces', 'created_at']);
                      onStatusChange('finished');
                      onDateRangeChange({ from: subDays(new Date(), 7), to: new Date() });
                      onFormatChange('pdf');
                      toast.success('Template "Performance Semanal" aplicado');
                    }}
                    className="w-full text-left p-2 rounded-lg hover:bg-muted/50 transition-colors group"
                  >
                    <p className="text-xs font-bold group-hover:text-primary transition-colors">Performance Semanal</p>
                    <p className="text-[11px] text-muted-foreground uppercase font-medium">Jobs + Status + Perdas</p>
                  </button>
                  <button
                    onClick={() => {
                      onTableChange('inventory_items');
                      onColumnsChange(['name', 'category', 'current_stock', 'unit', 'location']);
                      onStatusChange('all');
                      onFormatChange('pdf');
                      toast.success('Template "Auditoria de Inventário" aplicado');
                    }}
                    className="w-full text-left p-2 rounded-lg hover:bg-muted/50 transition-colors group"
                  >
                    <p className="text-xs font-bold group-hover:text-primary transition-colors">Auditoria de Inventário</p>
                    <p className="text-[11px] text-muted-foreground uppercase font-medium">Estoque + Localização</p>
                  </button>
                  <button
                    onClick={() => {
                      onTableChange('maintenance_records');
                      onColumnsChange(['machine_id', 'status', 'started_at', 'completed_at']);
                      onStatusChange('completed');
                      onFormatChange('pdf');
                      toast.success('Template "SLA de Manutenção" aplicado');
                    }}
                    className="w-full text-left p-2 rounded-lg hover:bg-muted/50 transition-colors group"
                  >
                    <p className="text-xs font-bold group-hover:text-primary transition-colors">SLA de Manutenção</p>
                    <p className="text-[11px] text-muted-foreground uppercase font-medium">Ativos + Tempo de Reparo</p>
                  </button>
               </CardContent>
            </Card>

             <Card className="glass-card border-primary/20 bg-primary/5">
                <CardHeader className="pb-3 border-b border-border/50">
                  <CardTitle className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                    <Save className="h-3 w-3 text-primary" />
                    Salvar Configuração
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-3">
                   <div className="space-y-1.5">
                     <Label htmlFor={`${campoUid}-2`} className="text-[11px] font-bold uppercase text-muted-foreground">Nome do Template</Label>
                     <Input id={`${campoUid}-2`}
                       placeholder="Ex: Produtividade Mensal"
                       className="h-8 text-xs font-bold"
                       value={templateName}
                       onChange={(e) => onTemplateNameChange(e.target.value)}
                     />
                   </div>
                   <Button
                     className="w-full h-8 text-[10px] uppercase font-black"
                     onClick={() => onSaveTemplate()}
                     disabled={!templateName || isSavingTemplate}
                   >
                     {isSavingTemplate ? <Clock className="h-3 w-3 animate-spin mr-2" /> : <Save className="h-3 w-3 mr-2" />}
                     Salvar Template
                   </Button>
                </CardContent>
             </Card>

             <Card className="glass-card">
                 <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
                   <CardTitle className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                     <ListRestart className="h-3 w-3 text-primary" />
                     Templates Salvos
                   </CardTitle>
                 </CardHeader>
                 <CardContent className="pt-4 space-y-2 max-h-[200px] overflow-y-auto">
                    {isLoadingTemplates ? (
                      <p className="text-[11px] text-muted-foreground uppercase font-medium flex items-center gap-2">
                        <Clock className="h-3 w-3 animate-spin" />
                        Carregando templates...
                      </p>
                    ) : isErrorTemplates ? (
                      <div className="space-y-2">
                        <p className="text-[11px] text-destructive font-medium">Não foi possível carregar os templates salvos.</p>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[10px] uppercase font-black"
                          onClick={onRetryTemplates}
                        >
                          Tentar de novo
                        </Button>
                      </div>
                    ) : !savedTemplates || savedTemplates.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground uppercase font-medium">Nenhum template salvo ainda.</p>
                    ) : savedTemplates.map((template) => (
                      editandoTemplate === template.id ? (
                        <div key={template.id} className="flex items-center gap-1">
                          <Input
                            autoFocus // eslint-disable-line jsx-a11y/no-autofocus -- usuario acabou de clicar em "Renomear"
                            aria-label={`Novo nome para o template ${template.name}`}
                            value={nomeTemplateEditado}
                            onChange={(e) => setNomeTemplateEditado(e.target.value)}
                            onBlur={() => {
                              const limpo = nomeTemplateEditado.trim();
                              if (limpo && limpo !== template.name) onRenameTemplate(template.id, limpo);
                              setEditandoTemplate(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const limpo = nomeTemplateEditado.trim();
                                if (limpo && limpo !== template.name) onRenameTemplate(template.id, limpo);
                                setEditandoTemplate(null);
                              }
                              if (e.key === 'Escape') setEditandoTemplate(null);
                            }}
                            className="h-7 text-xs"
                          />
                        </div>
                      ) : (
                        <div key={template.id} className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              onTableChange(template.table_name as PublicTables);
                              onColumnsChange(template.columns as string[]);
                              onFormatChange(template.format_type as 'csv' | 'pdf' | 'excel');
                              const filters = template.filters as { status?: string } | null;
                              if (filters?.status) onStatusChange(filters.status);
                              toast.success(`Template "${template.name}" aplicado`);
                            }}
                            className="flex-1 min-w-0 text-left p-2 rounded-lg hover:bg-muted/50 transition-colors group flex items-center justify-between"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate group-hover:text-primary transition-colors">{template.name}</p>
                              <p className="text-[11px] text-muted-foreground uppercase font-medium">{template.table_name}</p>
                              {template.user_id !== currentUserId ? (
                                <p className="text-[10px] text-primary uppercase font-bold">
                                  Compartilhado por {template.owner_name ?? 'outro usuário'}
                                </p>
                              ) : template.is_public ? (
                                <p className="text-[10px] text-primary uppercase font-bold">Compartilhado com a equipe</p>
                              ) : null}
                            </div>
                            <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground/30 group-hover:text-primary transition-transform group-hover:translate-x-0.5" />
                          </button>
                          {/* So o autor compartilha, renomeia ou exclui — as policies de
                              UPDATE e DELETE exigem `auth.uid() = user_id`. */}
                          {template.user_id === currentUserId && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-pressed={template.is_public === true}
                                aria-label={template.is_public
                                  ? `Deixar de compartilhar o template ${template.name}`
                                  : `Compartilhar o template ${template.name} com a equipe`}
                                className={`h-7 w-7 shrink-0 ${template.is_public ? 'text-primary' : ''}`}
                                onClick={() => onToggleShareTemplate(template.id, !template.is_public)}
                              >
                                <Share2 className="h-3 w-3" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Renomear template ${template.name}`}
                                className="h-7 w-7 shrink-0"
                                onClick={() => { setEditandoTemplate(template.id); setNomeTemplateEditado(template.name); }}
                              >
                                <Pencil className="h-3 w-3" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Excluir template ${template.name}`}
                                className="h-7 w-7 shrink-0 text-destructive hover:bg-destructive/10"
                                onClick={() => onDeleteTemplate(template.id)}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </>
                          )}
                        </div>
                      )
                    ))}
                 </CardContent>
               </Card>

             <Card className="glass-card border-indigo-500/20 bg-indigo-500/5">
                <CardHeader className="pb-3 border-b border-indigo-500/10">
                  <CardTitle className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2 text-indigo-600">
                    <Mail className="h-3 w-3" />
                    Agendamento (SLA)
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-3">
                   <p className="text-[10px] text-muted-foreground">Configure o envio automático deste relatório para seu e-mail.</p>
                   <Select value={frequencia} onValueChange={(v) => setFrequencia(v as FrequenciaAutomacao)}>
                     <SelectTrigger className="h-8 text-xs font-bold bg-background/50 border-indigo-500/20">
                       <SelectValue placeholder="Escolha a frequência" />
                     </SelectTrigger>
                     <SelectContent>
                       <SelectItem value="daily">Diário (08:00)</SelectItem>
                       <SelectItem value="weekly">Semanal (Segunda)</SelectItem>
                       <SelectItem value="monthly">Mensal (Dia 01)</SelectItem>
                     </SelectContent>
                   </Select>
                   <Button
                     variant="outline"
                     className="w-full h-8 text-[10px] uppercase font-black border-indigo-500/20 text-indigo-600"
                     disabled={ativando}
                     onClick={() => { void handleAtivarAutomacao(); }}
                   >
                     {ativando ? 'Ativando...' : automacaoAtiva ? 'Reenviar Teste' : 'Ativar Automação'}
                   </Button>
                   {automacaoAtiva && (
                     <p className="text-[10px] text-indigo-600 font-bold uppercase">Automação ativa para {userEmail}</p>
                   )}
                </CardContent>
             </Card>

             <Card className="glass-card border-warning/20 bg-warning/5">
                <CardHeader className="pb-3">
                  <CardTitle className="text-[10px] font-black uppercase tracking-widest text-warning">Formato de Saída</CardTitle>
                </CardHeader>
                <CardContent>
                  <Select value={formatType} onValueChange={(v: 'csv' | 'pdf' | 'excel') => onFormatChange(v)}>
                    <SelectTrigger className="bg-background/50 border-warning/20 text-warning font-bold h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="csv">CSV (Excel, Google Sheets)</SelectItem>
                      <SelectItem value="pdf">PDF (Documento Oficial)</SelectItem>
                      <SelectItem value="excel">Excel (.xlsx)</SelectItem>
                    </SelectContent>
                  </Select>
                </CardContent>
             </Card>
          </div>
    </>
  );
}
