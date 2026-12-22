import { useState, useMemo, useId } from 'react';
import { format } from 'date-fns';
import { Activity, Plus, AlertTriangle, CheckCircle, TrendingUp, Target, Settings, BrainCircuit, Sparkles, ArrowRightLeft, FileSpreadsheet, History, Save, Pencil, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { useSPCParameters, useSPCMeasurements, useSPCAlerts, useSPCCapability, useSPCMutations, amostrasValidas, calculateCapabilityIndices, detectRunRules, SPCParameter, SPCMeasurement } from '@/features/analytics/hooks/useSPC';
import { SPCCreateParameterModal } from '@/features/analytics/components/spc/SPCCreateParameterModal';
import { SPCParameterEditModal, type SPCParameterEditValues } from '@/features/analytics/components/spc/SPCParameterEditModal';
import { SPCControlChart } from '@/features/analytics/components/spc/SPCControlChart';
import { QualityHistogram } from '@/features/analytics/components/spc/QualityHistogram';
import { exportSPCReport } from '@/lib/spcExport';
import { formatDateOnly } from '@/lib/dateUtils';
import { toast } from 'sonner';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useVirtualRows } from '@/hooks/useVirtualRows';
import { formatarNumero } from '@/lib/format';

export default function SPCDashboard() {
  usePageTitle("SPC — Controle Estatístico");
  const campoUid = useId();
  const [selectedParameter, setSelectedParameter] = useState<SPCParameter | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showMeasurementModal, setShowMeasurementModal] = useState(false);
  const [measurementValues, setMeasurementValues] = useState<string[]>(['', '', '', '', '']);
  const [newParam, setNewParam] = useState({
    name: '', measurement_type: 'dimensional', unit: 'mm', target_value: 0,
    upper_spec_limit: 0, lower_spec_limit: 0, sample_size: 5, frequency_minutes: 60, product_name: ''
  });

  const { data: parameters, isLoading: loadingParams, error: parametersError, refetch: refetchParameters } = useSPCParameters();
  const { data: measurements, error: measurementsError } = useSPCMeasurements(selectedParameter?.id || null, 50);
  // A.9.9: amostra anulada continua no historico (riscada na tabela) mas fica
  // fora do grafico, dos indices de capacidade e das contagens.
  const amostrasValidasCalc = useMemo(() => amostrasValidas(measurements ?? []), [measurements]);
  const amostrasVirtual = useVirtualRows(measurements ?? [], 41);
  const { scrollRef: amostrasScrollRef, bodyStyle: amostrasBodyStyle, rowStyle: amostrasRowStyle, rows: amostrasRows } = amostrasVirtual;

  const { data: alerts, error: alertsError } = useSPCAlerts(true);
  const {
    data: lastCapability,
    isLoading: loadingCapability,
    isError: capabilityError,
  } = useSPCCapability(selectedParameter?.id || null);
  const { createParameter, updateParameter, deleteMeasurement, addMeasurement, acknowledgeAlert, calculateControlLimits, saveCapabilitySnapshot } = useSPCMutations();
  const [paramEmEdicao, setParamEmEdicao] = useState<SPCParameter | null>(null);
  const [amostraParaAnular, setAmostraParaAnular] = useState<SPCMeasurement | null>(null);
  const [motivoAnulacao, setMotivoAnulacao] = useState('');

  const chartData = useMemo(() => {
    if (!selectedParameter) return [];
    return [...amostrasValidasCalc].reverse().map((m) => ({
      sample: m.sample_number, mean: m.mean_value, range: m.range_value,
      ucl: selectedParameter.upper_control_limit, lcl: selectedParameter.lower_control_limit,
      usl: selectedParameter.upper_spec_limit, lsl: selectedParameter.lower_spec_limit,
      target: selectedParameter.target_value, inControl: m.is_in_control
    }));
  }, [amostrasValidasCalc, selectedParameter]);

  const capability = useMemo(() => {
    if (!selectedParameter || amostrasValidasCalc.length === 0) return null;
    return calculateCapabilityIndices(amostrasValidasCalc, selectedParameter.upper_spec_limit, selectedParameter.lower_spec_limit);
  }, [amostrasValidasCalc, selectedParameter]);

  const runRuleViolations = useMemo(() => {
    if (!selectedParameter || !selectedParameter.upper_control_limit || !selectedParameter.lower_control_limit) return [];
    return detectRunRules(
      amostrasValidasCalc,
      selectedParameter.upper_control_limit,
      selectedParameter.lower_control_limit,
      selectedParameter.target_value
    );
  }, [amostrasValidasCalc, selectedParameter]);

  const stats = {
    total: parameters?.length || 0,
    active: parameters?.filter(p => p.is_active).length || 0,
    alertCount: alerts?.length || 0,
    inControl: amostrasValidasCalc.filter(m => m.is_in_control).length,
    outOfControl: amostrasValidasCalc.filter(m => !m.is_in_control).length
  };

  const handleCreateParameter = () => {
    createParameter.mutate(newParam, {
      onSuccess: () => {
        setShowCreateModal(false);
        setNewParam({ name: '', measurement_type: 'dimensional', unit: 'mm', target_value: 0, upper_spec_limit: 0, lower_spec_limit: 0, sample_size: 5, frequency_minutes: 60, product_name: '' });
      }
    });
  };

  const handleAddMeasurement = () => {
    if (!selectedParameter) return;
    const values = measurementValues.map(v => parseFloat(v)).filter(v => !isNaN(v));
    if (values.length < 2) return;
    addMeasurement.mutate({ parameter_id: selectedParameter.id, values }, {
      onSuccess: () => { setShowMeasurementModal(false); setMeasurementValues(['', '', '', '', '']); }
    });
  };

  const handleExport = async () => {
    if (!selectedParameter || !measurements) {
      toast.error('Selecione um parâmetro com medições para exportar.');
      return;
    }
    try {
      await exportSPCReport(selectedParameter, measurements, capability);
      toast.success('Relatório SPC gerado com sucesso!');
    } catch {

      toast.error('Erro ao gerar relatório PDF.');
    }
  };

  const handleSaveCapability = () => {
    if (!selectedParameter || !capability || !measurements || measurements.length === 0) {
      toast.error('Selecione um parâmetro com medições suficientes (mínimo 5) para registrar a capacidade.');
      return;
    }
    // Período analisado = janela das medições que alimentaram o Cp/Cpk.
    // period_start/period_end são DATE: manda o dia LOCAL (fuso do usuário), não
    // o timestamp ISO — medição das 23h em Brasília cai no dia seguinte em UTC.
    const momentos = measurements.map(m => m.measured_at).sort();
    saveCapabilitySnapshot.mutate({
      parameter_id: selectedParameter.id,
      period_start: formatDateOnly(new Date(momentos[0])),
      period_end: formatDateOnly(new Date(momentos[momentos.length - 1])),
      sample_count: measurements.length,
      mean: capability.mean,
      std_deviation: capability.stdDev,
      cp: capability.cp,
      cpk: capability.cpk,
    });
  };

  const handleGenerateAIPlan = () => {
    if (!selectedParameter || !capability) return;

    // Plano de ação derivado dos dados reais do parâmetro (Cp/Cpk,
    // estabilidade e violações de regras de corrida detectadas).
    const tips: string[] = [];
    // Recentralizar só ajuda quando a média está deslocada: Cpk bem abaixo
    // de Cp. Processo centrado e muito variável tem Cp ≈ Cpk (< 1,33) e mover
    // a média pioraria a capacidade.
    if (capability.cpk < 1.33 && capability.cp - capability.cpk > 0.1) {
      tips.push('Recentralizar o processo na meta (Cpk bem abaixo de Cp indica média deslocada)');
    }
    if (capability.cp < 1.33) {
      tips.push('Reduzir a variabilidade intrínseca (Cp < 1,33: revisar setup, ferramenta e material)');
    }
    if (runRuleViolations.length > 0) {
      tips.push('Investigar causas especiais de variação antes de ajustar o processo');
    }
    for (const v of runRuleViolations.slice(0, 3)) {
      tips.push(`Corrigir violação detectada: ${v.rule}`);
    }
    if (tips.length === 0) {
      tips.push('Processo capaz e estável — manter plano de amostragem atual');
    }

    toast.success(`Plano de ação — ${selectedParameter.name}`, {
      description: tips.map((t, i) => `${i + 1}. ${t}`).join(' '),
      duration: 12000,
    });
  };

  // Etapa 168: sem isto, um erro de leitura aparecia como "nenhum parametro
  // cadastrado", e o usuario podia recadastrar por cima do dado existente.
  if (parametersError || alertsError || measurementsError) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6 lg:p-8">
          <EmptyState
            variant="error"
            title="Não foi possível carregar o controle estatístico"
            description="A leitura dos parâmetros, das medições ou dos alertas falhou, então esta tela não mostra o estado real do processo. Nada foi alterado: tente novamente."
            action={{ label: 'Tentar novamente', onClick: () => void refetchParameters() }}
          />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <Breadcrumbs />
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-black text-title tracking-tight flex items-center gap-3">
              <Activity className="h-8 w-8 text-primary" />
              Statistical Process Control (SPC)
            </h1>
            <p className="text-muted-foreground mt-1 font-medium">Controle de Qualidade em Tempo Real e Análise de Tendências</p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" className="gap-2" onClick={handleExport}>
              <TrendingUp className="h-4 w-4" /> Relatório Completo
            </Button>
            <Button onClick={() => setShowCreateModal(true)} className="gap-2">
              <Plus className="h-4 w-4" /> Novo Parâmetro
            </Button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <Card className="glass-card bg-gradient-to-br from-primary/5 to-transparent border-primary/20">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-2">
                 <Target className="h-5 w-5 text-primary" />
                 <Badge variant="outline" className="text-[10px] font-black uppercase">Monitoramento</Badge>
              </div>
              <p className="text-3xl font-black">{stats.total}</p>
              <p className="text-xs text-muted-foreground uppercase font-bold tracking-widest">Itens Monitorados</p>
            </CardContent>
          </Card>

          <Card className="glass-card border-green-500/20 bg-green-500/5">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-2">
                 <CheckCircle className="h-5 w-5 text-green-500" />
                 <Badge variant="outline" className="text-[10px] font-black uppercase text-green-600 border-green-500/30">Estável</Badge>
              </div>
              <p className="text-3xl font-black text-green-600">{stats.inControl}</p>
              <p className="text-xs text-muted-foreground uppercase font-bold tracking-widest">Pontos em Controle</p>
            </CardContent>
          </Card>

          <Card className={cn("glass-card", stats.outOfControl > 0 ? "border-red-500/30 bg-red-500/5 shadow-[0_0_15px_rgba(239,68,68,0.1)]" : "border-border/50")}>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-2">
                 <AlertTriangle className={cn("h-5 w-5", stats.outOfControl > 0 ? "text-red-500 animate-pulse" : "text-muted-foreground")} />
                 {stats.outOfControl > 0 && <Badge variant="destructive" className="text-[11px] font-black uppercase animate-bounce">Ação Requerida</Badge>}
              </div>
              <p className={cn("text-3xl font-black", stats.outOfControl > 0 ? "text-red-500" : "text-foreground")}>{stats.outOfControl}</p>
              <p className="text-xs text-muted-foreground uppercase font-bold tracking-widest">Fora de Controle</p>
            </CardContent>
          </Card>

          <Card className="glass-card border-warning/20 bg-warning/5">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-2">
                 <TrendingUp className="h-5 w-5 text-warning" />
                 <Badge variant="outline" className="text-[10px] font-black uppercase text-warning border-warning/30">Capacidade</Badge>
              </div>
              <p className="text-3xl font-black text-warning">{formatarNumero(capability?.cpk, 2)}</p>
              <p className="text-xs text-muted-foreground uppercase font-bold tracking-widest">Cpk (Índice Médio)</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-1">
            <CardHeader><CardTitle className="flex items-center gap-2"><Settings className="h-5 w-5" />Parâmetros</CardTitle></CardHeader>
            <CardContent>
              {loadingParams ? <p className="text-muted-foreground">Carregando...</p> : parameters && parameters.length > 0 ? (
                <div className="space-y-2">
                  {parameters.map(param => (
                    <div key={param.id} role="button" tabIndex={0} aria-label={`Selecionar parâmetro ${param.name}`} className={`p-3 rounded-lg border cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selectedParameter?.id === param.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'}`} onClick={() => setSelectedParameter(param)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedParameter(param); } }}>
                      <div className="flex items-center justify-between gap-2">
                        <div><p className="font-medium">{param.name}</p><p className="text-sm text-muted-foreground">{param.target_value} {param.unit} (±{((param.upper_spec_limit - param.lower_spec_limit) / 2).toFixed(3)})</p></div>
                        <div className="flex items-center gap-1">
                          <Badge variant={param.is_active ? 'default' : 'secondary'}>{param.is_active ? 'Ativo' : 'Inativo'}</Badge>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            aria-label={`Editar parâmetro ${param.name}`}
                            onClick={(e) => { e.stopPropagation(); setParamEmEdicao(param); }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : <p className="text-center text-muted-foreground py-8">Nenhum parâmetro</p>}
            </CardContent>
          </Card>
          <div className="lg:col-span-2 space-y-6">
            <SPCControlChart
              selectedParameter={selectedParameter}
              chartData={chartData}
              capability={capability}
              onCalculateLimits={() => selectedParameter && calculateControlLimits.mutate(selectedParameter.id)}
              onShowMeasurement={() => setShowMeasurementModal(true)}
              isCalculating={calculateControlLimits.isPending}
            />

            {selectedParameter && runRuleViolations.length > 0 && (
              <Card className="border-warning/20 bg-warning/5 overflow-hidden">
                <CardHeader className="py-3 bg-warning/10">
                   <CardTitle className="text-sm font-black uppercase tracking-widest text-warning flex items-center gap-2">
                     <BrainCircuit className="h-4 w-4" />
                     Análise Automática de Tendências (Western Electric)
                   </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                  <div className="grid gap-3 md:grid-cols-2">
                    {runRuleViolations.map((violation, idx) => (
                      <div key={idx} className="p-3 rounded-lg bg-background border border-warning/30 flex items-start gap-3 shadow-sm">
                         <div className="p-2 rounded-full bg-warning/10 text-warning">
                           <AlertTriangle className="h-4 w-4" />
                         </div>
                         <div>
                            <p className="text-xs font-black uppercase text-warning tracking-tighter">{violation.rule}</p>
                            <p className="text-[11px] text-muted-foreground font-medium leading-tight mt-0.5">{violation.description}</p>
                         </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-4 italic">
                    💡 Padrões de variação não aleatória detectados pelas regras de corrida. Recomenda-se verificação de setup ou calibração de ferramenta.
                  </p>
                </CardContent>
              </Card>
            )}
            {selectedParameter && (
              <Card className="glass-card border-border/60 overflow-hidden">
                <CardHeader className="py-3 bg-muted/40 border-b border-border/60">
                  <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                    <History className="h-4 w-4" />
                    Histórico de Capacidade do Processo
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-4">
                  {loadingCapability ? (
                    <p className="text-xs text-muted-foreground font-medium">Carregando último registro...</p>
                  ) : capabilityError ? (
                    <p className="text-xs text-destructive font-medium">
                      Não foi possível carregar o histórico de capacidade deste parâmetro.
                    </p>
                  ) : lastCapability ? (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Cp registrado</p>
                        <p className="text-xl font-black">{formatarNumero(lastCapability.cp, 2) ?? '-'}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Cpk registrado</p>
                        <p className="text-xl font-black">{formatarNumero(lastCapability.cpk, 2) ?? '-'}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Amostras</p>
                        <p className="text-xl font-black">{lastCapability.sample_count}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Calculado em</p>
                        <p className="text-sm font-bold">{format(new Date(lastCapability.calculated_at), 'dd/MM/yyyy HH:mm')}</p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground font-medium italic">
                      Nenhuma capacidade registrada para este parâmetro. Registre a atual para começar o histórico.
                    </p>
                  )}

                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2 text-[10px] font-bold uppercase h-8"
                    onClick={handleSaveCapability}
                    disabled={!capability || saveCapabilitySnapshot.isPending}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saveCapabilitySnapshot.isPending ? 'Registrando...' : 'Registrar capacidade atual'}
                  </Button>
                </CardContent>
              </Card>
            )}
            {selectedParameter && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <QualityHistogram parameter={selectedParameter} measurements={measurements || []} />

                <Card className="glass-card border-primary/20 bg-primary/5 overflow-hidden">
                  <CardHeader className="py-3 bg-primary/10 border-b border-primary/20">
                    <CardTitle className="text-sm font-black uppercase tracking-widest text-primary flex items-center gap-2">
                      <Sparkles className="h-4 w-4" />
                      Otimização de Processo IA
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4 space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="mt-1 p-1.5 rounded-md bg-primary/10 text-primary">
                          <ArrowRightLeft className="h-3.5 w-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold uppercase">Ajuste de Tolerância</p>
                          <p className="text-[11px] text-muted-foreground leading-tight">
                            {capability && capability.cp >= 1.33
                              ? `Com Cp de ${formatarNumero(capability.cp, 2)}, a tolerância pode ser reduzida em até ${Math.min(50, Math.floor((1 - 1.33 / capability.cp) * 100))}% mantendo Cp ≥ 1,33.`
                              : `Cp de ${formatarNumero(capability?.cp, 2)}: sem margem para reduzir tolerância — primeiro reduza a variabilidade.`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <div className="mt-1 p-1.5 rounded-md bg-success/10 text-success">
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold uppercase text-success">Dispersão do Processo</p>
                          <p className="text-[11px] text-muted-foreground leading-tight">
                            {capability
                              ? `Desvio padrão de ${capability.stdDev.toFixed(3)} e média em ${capability.mean.toFixed(3)} — compare com a meta de ${selectedParameter.target_value ?? '—'}.`
                              : 'Sem dados de capacidade para este parâmetro.'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full text-[10px] font-bold uppercase h-8 border-primary/30 hover:bg-primary/10"
                      onClick={handleGenerateAIPlan}
                    >
                      Gerar Plano de Ação Qualidade
                    </Button>
                  </CardContent>
                </Card>
              </div>
            )}

            {selectedParameter && measurements && measurements.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <History className="h-5 w-5" />Últimas Amostras — {selectedParameter.name}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {/* Etapa 154 (A.19.41): 200+ amostras por parametro; so as visiveis viram DOM. */}
                  <div ref={amostrasScrollRef} className="h-[420px] overflow-auto rounded-md">
                  <Table caption="Amostras do controle estatistico">
                    <TableHeader className="sticky top-0 z-10 bg-card">
                      <TableRow>
                        <TableHead>Amostra</TableHead>
                        <TableHead>Média</TableHead>
                        <TableHead>Amplitude</TableHead>
                        <TableHead>Desvio</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody style={amostrasBodyStyle}>
                      {amostrasRows.map(({ item: m, key: _key, ...row }) => (
                        <TableRow key={m.id} style={amostrasRowStyle(row)} className={cn('bg-card', m.voided_at && 'opacity-60')}>
                          <TableCell className={cn(m.voided_at && 'line-through')}>#{m.sample_number}</TableCell>
                          <TableCell className={cn(m.voided_at && 'line-through')}>{m.mean_value} {selectedParameter.unit}</TableCell>
                          <TableCell>{m.range_value}</TableCell>
                          <TableCell>{m.std_deviation}</TableCell>
                          <TableCell>
                            {m.voided_at ? (
                              <Badge variant="outline" title={m.void_reason ?? undefined}>Anulada</Badge>
                            ) : (
                              <Badge variant={m.is_in_control ? 'secondary' : 'destructive'}>
                                {m.is_in_control ? 'No controle' : (m.out_of_control_type || 'Fora de controle')}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            {m.voided_at ? (
                              <span className="text-xs text-muted-foreground">fora dos cálculos</span>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="gap-1 text-destructive hover:text-destructive"
                                aria-label={`Anular amostra ${m.sample_number}`}
                                onClick={() => setAmostraParaAnular(m)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />Anular
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        {alerts && alerts.length > 0 && (
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-yellow-500" />Alertas SPC Ativos</CardTitle></CardHeader>
            <CardContent>
              <Table caption="Alertas SPC ativos">
                <TableHeader><TableRow><TableHead>Parâmetro</TableHead><TableHead>Tipo</TableHead><TableHead>Descrição</TableHead><TableHead>Data</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
                <TableBody>
                  {alerts.slice(0, 10).map(alert => (
                    <TableRow key={alert.id}>
                      <TableCell>{alert.parameter?.name || '-'}</TableCell>
                      <TableCell><Badge variant={alert.severity === 'critical' ? 'destructive' : 'secondary'}>{alert.alert_type}</Badge></TableCell>
                      <TableCell>{alert.description}</TableCell>
                      <TableCell>{format(new Date(alert.created_at), 'dd/MM HH:mm')}</TableCell>
                      <TableCell className="text-right"><Button size="sm" variant="outline" onClick={() => acknowledgeAlert.mutate({ id: alert.id })}>Reconhecer</Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>

      <SPCParameterEditModal
        key={paramEmEdicao?.id ?? 'nenhum'}
        parameter={paramEmEdicao}
        onOpenChange={(open) => { if (!open) setParamEmEdicao(null); }}
        onSubmit={(id, values: SPCParameterEditValues) => updateParameter.mutate({ id, ...values }, { onSuccess: () => setParamEmEdicao(null) })}
        isPending={updateParameter.isPending}
      />

      <Dialog open={amostraParaAnular !== null} onOpenChange={(open) => { if (!open) { setAmostraParaAnular(null); setMotivoAnulacao(''); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Anular amostra #{amostraParaAnular?.sample_number}</DialogTitle>
            <DialogDescription>
              A amostra sai do gráfico e do cálculo de capacidade. A anulação fica registrada nos alertas do parâmetro.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-1`}>Motivo *</Label>
              <Input id={`${campoUid}-1`}
                value={motivoAnulacao}
                onChange={(e) => setMotivoAnulacao(e.target.value)}
                placeholder="Ex: leitura com instrumento descalibrado"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => { setAmostraParaAnular(null); setMotivoAnulacao(''); }}>Cancelar</Button>
              <Button
                variant="destructive"
                disabled={deleteMeasurement.isPending || motivoAnulacao.trim() === ''}
                onClick={() => {
                  if (!amostraParaAnular) return;
                  deleteMeasurement.mutate({ measurement: amostraParaAnular, reason: motivoAnulacao.trim() }, {
                    onSuccess: () => { setAmostraParaAnular(null); setMotivoAnulacao(''); },
                  });
                }}
              >
                Anular
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <SPCCreateParameterModal open={showCreateModal} onOpenChange={setShowCreateModal} newParam={newParam} onParamChange={setNewParam} onSubmit={handleCreateParameter} isPending={createParameter.isPending} />

      <Dialog open={showMeasurementModal} onOpenChange={setShowMeasurementModal}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Medição</DialogTitle><DialogDescription>{selectedParameter?.name} - Insira os valores da amostra</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-5 gap-2">
              {measurementValues.map((val, idx) => (
                <div key={idx} className="space-y-1">
                  <Label htmlFor={`${campoUid}-1`} className="text-xs">#{idx + 1}</Label>
                  <Input id={`${campoUid}-1`} type="number" step="0.001" value={val} onChange={(e) => { const newVals = [...measurementValues]; newVals[idx] = e.target.value; setMeasurementValues(newVals); }} />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowMeasurementModal(false)}>Cancelar</Button>
              <Button onClick={handleAddMeasurement} disabled={addMeasurement.isPending}>Registrar</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
