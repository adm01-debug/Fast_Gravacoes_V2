import { useState, Suspense, useMemo, memo, useCallback, useEffect } from 'react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/ui/empty-state';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Activity,
  Clock,
  TrendingUp,
  AlertTriangle,
  BarChart3,
  Shield,
  Settings2,
  Sparkles,
  FileDown,
  ArrowRight,
  Calculator,
  Lightbulb,
  ArrowUpRight,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Bookmark,
  Save,
  Trash2,
  RefreshCw,
  Pencil,
} from 'lucide-react';
import { useOEE, WORLD_CLASS_OEE, useOEEAlerts, useProductionLosses } from '@/features/production';
import { OEE_LOSS_LABELS, largestLoss, oeeLosses } from '@/lib/oeeLosses';
import { useOEEDashboardFilters } from '@/features/analytics/hooks/useOEEDashboardFilters';
import { useOverflowing } from '@/hooks/use-overflowing';
import { exportOeeCsv, exportOeePdf } from '@/features/analytics/lib/oeeReportExport';
import { STUDIOS, INDUSTRY_BENCHMARKS } from '@/features/analytics/constants/oee';
import { SectionErrorBoundary } from '@/components/ui/section-error-boundary';
import {
  OEEAuditPanel,
  OEEBenchmarkTooltip,
  OEEOverviewTab,
  OEESimulatorPanel,
  OEEStudiosTab,
} from '@/features/analytics';
import { VoiceButton } from '@/components/voice/VoiceCommands';
import { useHapticFeedback } from '@/hooks/use-haptic-feedback';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { useDashboardPresets, DashboardPreset } from '@/features/admin';
import { useDashboardSettings } from '@/features/admin/hooks/useDashboardSettings';

/**
 * A.9.20: traduz as metas salvas em `business_config.kpi_thresholds` para a
 * referência de ramo que o painel usa. Sem `industry_benchmark` salvo, a
 * referência é a meta da empresa (oee_target) ou, na falta dela, World Class.
 */
function benchmarkFromThresholds(thresholds: Record<string, string | number> | undefined): string {
  const salvo = thresholds?.industry_benchmark;
  if (salvo && INDUSTRY_BENCHMARKS[String(salvo)]) return String(salvo);
  const meta = Number(thresholds?.oee_target);
  if (!Number.isFinite(meta) || meta <= 0) return 'world_class';
  const maisProxima = Object.entries(INDUSTRY_BENCHMARKS)
    .sort(([, a], [, b]) => Math.abs(a.target - meta) - Math.abs(b.target - meta))[0];
  return maisProxima?.[0] ?? 'world_class';
}

import { KPIPageSkeleton, ChartSkeleton, TableSkeleton } from '@/components/loading';
import { useTPM } from '@/features/maintenance/hooks/useTPM';
import { CreateScheduleModal } from '@/features/maintenance/components/CreateScheduleModal';
import { MachineDowntimeTab } from '@/components/machines/MachineDowntimeTab';
import { usePageTitle } from '@/hooks/usePageTitle';

// Lazy load heavy dashboard components
const OEEMachineTable = lazyWithRetry(() => import('@/features/analytics/components/oee/OEEMachineTable').then(m => ({ default: m.OEEMachineTable })));
const OEETrendChart = lazyWithRetry(() => import('@/features/analytics/components/oee/OEETrendChart').then(m => ({ default: m.OEETrendChart })));
const OEELossesChart = lazyWithRetry(() => import('@/features/analytics/components/oee/OEELossesChart').then(m => ({ default: m.OEELossesChart })));
const OEETechniqueComparison = lazyWithRetry(() => import('@/features/analytics/components/oee/OEETechniqueComparison').then(m => ({ default: m.OEETechniqueComparison })));
const OEEHeatmap = lazyWithRetry(() => import('@/features/analytics/components/oee/OEEHeatmap').then(m => ({ default: m.OEEHeatmap })));
const PredictiveAlerts = lazyWithRetry(() => import('@/features/analytics/components/oee/PredictiveAlerts').then(m => ({ default: m.PredictiveAlerts })));
const ParetoLossesChart = lazyWithRetry(() => import('@/features/analytics/components/oee/ParetoLossesChart').then(m => ({ default: m.ParetoLossesChart })));
const OEELossDrilldown = lazyWithRetry(() => import('@/features/analytics/components/oee/OEELossDrilldown').then(m => ({ default: m.OEELossDrilldown })));
const OEEShiftComparison = lazyWithRetry(() => import('@/features/analytics/components/oee/OEEShiftComparison').then(m => ({ default: m.OEEShiftComparison })));
const OEERecommendations = lazyWithRetry(() => import('@/features/analytics/components/oee/OEERecommendations').then(m => ({ default: m.OEERecommendations })));
const OEERankingGap = lazyWithRetry(() => import('@/features/analytics/components/oee/OEERankingGap').then(m => ({ default: m.OEERankingGap })));
const HyperInsights = lazyWithRetry(() => import('@/features/analytics/components/oee/HyperInsights').then(m => ({ default: m.HyperInsights })));



interface OEEPreset {
  name: string;
  filters: {
    period?: string;
    machineId?: string;
    techniqueId?: string;
    shift?: string;
    simValues?: { availability: number; performance: number; quality: number };
  };
}

interface PresetsSalvosProps {
  presets: DashboardPreset[] | undefined;
  onApply: (preset: DashboardPreset) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, name: string) => void;
}

/**
 * Lista de presets dentro do popover do Radix, que so monta o conteudo depois
 * de abrir. Como componente proprio, o `useOverflowing` mede no mount, quando a
 * referencia existe — no dashboard o popover nasce fechado e a medicao nao
 * aconteceria de novo.
 */
function PresetsSalvos({ presets, onApply, onDelete, onRename }: PresetsSalvosProps) {
  // Lista rola dentro do popover; sem descendente focavel (lista vazia) a
  // regiao viola `scrollable-region-focusable`.
  const { ref, overflowing } = useOverflowing<HTMLDivElement>();
  // A.14.5: renomear dentro do proprio item, sem sair da tela.
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [nomeEditado, setNomeEditado] = useState('');

  const confirmarNome = (preset: DashboardPreset) => {
    const limpo = nomeEditado.trim();
    if (limpo && limpo !== preset.name) onRename(preset.id, limpo);
    setEditandoId(null);
    setNomeEditado('');
  };

  return (
    /* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- regiao rolavel precisa ser alcancavel por teclado (axe scrollable-region-focusable) */
    <div role="region" aria-label="Presets salvos" ref={ref} tabIndex={overflowing ? 0 : undefined} className="space-y-2 max-h-40 overflow-auto">
      {presets && presets.length === 0 ? (
        <p className="text-[10px] text-muted-foreground text-center py-4 italic">Nenhum preset salvo</p>
      ) : (
        presets?.map((preset) => (
          <div key={preset.id} className="flex items-center justify-between p-2 rounded-md bg-muted/50 hover:bg-muted transition-colors">
            {editandoId === preset.id ? (
              <Input
                autoFocus // eslint-disable-line jsx-a11y/no-autofocus -- usuario acabou de clicar em "Renomear"
                aria-label={`Novo nome para o preset ${preset.name}`}
                value={nomeEditado}
                onChange={(e) => setNomeEditado(e.target.value)}
                onBlur={() => confirmarNome(preset)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); confirmarNome(preset); }
                  if (e.key === 'Escape') { setEditandoId(null); setNomeEditado(''); }
                }}
                className="h-6 flex-1 text-xs"
              />
            ) : (
              <span role="button" tabIndex={0} aria-label={`Aplicar preset ${preset.name}`} className="text-xs font-medium truncate flex-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded" onClick={() => onApply(preset)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onApply(preset); } }}>{preset.name}</span>
            )}
            <Button variant="ghost" size="icon" aria-label={`Renomear preset ${preset.name}`} className="h-6 w-6" onClick={() => { setEditandoId(preset.id); setNomeEditado(preset.name); }}>
              <Pencil className="h-3 w-3" />
            </Button>
            <Button variant="ghost" size="icon" aria-label={`Excluir preset ${preset.name}`} className="h-6 w-6 text-destructive" onClick={() => onDelete(preset.id)}>
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        ))
      )}
    </div>
  );
}

const OEEDashboard = memo(function OEEDashboard() {
  usePageTitle("OEE Dashboard | FAST GRAVAÇÕES", { "description": "Análise de Eficiência Global dos Equipamentos (OEE) e indicadores de performance industrial." });
  const { t } = useTranslation();
  const {
    period, setPeriod,
    machineId, setMachineId,
    techniqueId, setTechniqueId,
    studioId, setStudioId,
    shift, setShift,
    activeTab, setActiveTab,
    oeeFilters,
    lossFilters,
    handleShare,
  } = useOEEDashboardFilters();

  const [showSimulator, setShowSimulator] = useState(false);
  const [simValues, setSimValues] = useState({ availability: 85, performance: 90, quality: 98 });
  const [presetName, setPresetName] = useState('');
  const { presets, savePreset, deletePreset, updatePreset } = useDashboardPresets('oee');
  const [showAudit, setShowAudit] = useState(false);
  // A.9.11: o registro de parada da máquina só existia dentro do perfil da
  // máquina; no painel de OEE não havia como apontar uma parada não planejada.
  const [downtimeMachineId, setDowntimeMachineId] = useState<string>('');
  // A.9.20: um hook exportado sem consumidor — `useDashboardSettings` lê as
  // metas de OEE de `business_config` (chaves com "threshold"). A escolha de
  // referência do ramo vivia só no estado da tela e voltava a "world_class" a
  // cada visita, então a meta salva em `/executive` nunca valia aqui.
  const { thresholds } = useDashboardSettings();
  const [industryBenchmark, setIndustryBenchmark] = useState(benchmarkFromThresholds(thresholds));
  // Etapa 082: os botões "Agendar Manutenção" e "Ignorar" dos alertas
  // preditivos existiam habilitados e sem ação. Agora abrem o agendamento
  // com a máquina pré-selecionada e dispensam o alerta em manutenção.
  const [scheduleMachine, setScheduleMachine] = useState<{ id: string; name: string } | null>(null);
  const {
    machines: tpmMachines,
    maintenanceTypes: tpmMaintenanceTypes,
    alerts: tpmAlerts,
    createSchedule: tpmCreateSchedule,
    resolveAlert: tpmResolveAlert,
  } = useTPM();
  const { trigger: haptic } = useHapticFeedback();

  const currentBenchmark = INDUSTRY_BENCHMARKS[industryBenchmark];
  // Meta da empresa (business_config.kpi_thresholds.oee_target, gravada em
  // /executive) tem precedência sobre a referência do ramo na comparação de gap.
  const metaDaEmpresa = Number(thresholds?.oee_target);
  const metaEfetiva = Number.isFinite(metaDaEmpresa) && metaDaEmpresa > 0
    ? { ...currentBenchmark, target: metaDaEmpresa, label: 'Meta da empresa' }
    : currentBenchmark;

  const { data, isLoading, error: oeeError, downloadReport } = useOEE(parseInt(period, 10), 30, oeeFilters);
  const { losses } = useProductionLosses(undefined, lossFilters);

  // A.11.7: o cartão de resumo citava o primeiro estúdio/técnica/material da
  // lista (ordem fixa do mapa), não o de pior desempenho. Só entram estúdios
  // com job finalizado no período — estúdio sem leitura tem oee 0 e não é gargalo.
  const estudiosComDados = (data?.byStudio ?? []).filter(s => s.hasData);
  const piorEstudio = estudiosComDados.length > 0
    ? estudiosComDados.reduce((pior, atual) => (atual.oee < pior.oee ? atual : pior))
    : null;
  const tecnicasComDados = data?.byTechnique ?? [];
  const piorTecnica = tecnicasComDados.length > 0
    ? tecnicasComDados.reduce((pior, atual) => (atual.averagePerformance < pior.averagePerformance ? atual : pior))
    : null;
  const materiaisComDados = data?.byMaterial ?? [];
  const piorMaterial = materiaisComDados.length > 0
    ? materiaisComDados.reduce((pior, atual) => (atual.oee < pior.oee ? atual : pior))
    : null;

  const applyPreset = (preset: DashboardPreset) => {
    const p = preset as unknown as OEEPreset;
    if (p.filters.period) setPeriod(p.filters.period);
    if (p.filters.machineId) setMachineId(p.filters.machineId);
    if (p.filters.techniqueId) setTechniqueId(p.filters.techniqueId);
    if (p.filters.shift) setShift(p.filters.shift);
    // A.9.98: o simulador era só estado da tela — fechava e o cenário sumia.
    if (p.filters.simValues) {
      setSimValues(p.filters.simValues);
      setShowSimulator(true);
    }
    toast.success(`Filtro "${p.name}" aplicado`);
  };

  // A.14.5: salvar/atualizar o preset pelo nome digitado.
  const handleAtualizarPreset = () => {
    const nome = presetName.trim();
    if (!nome) return;
    const existente = presets?.find(p => p.name === nome);
    const filtros = showSimulator
      ? { period, machineId, techniqueId, shift, simValues }
      : { period, machineId, techniqueId, shift };
    if (existente) {
      updatePreset({ id: existente.id, name: nome, filters: filtros });
    } else {
      savePreset({ name: nome, filters: filtros });
    }
    setPresetName('');
  };

  const handleSavePreset = () => {
    if (!presetName) return;
    savePreset({
      name: presetName,
      // O cenário do simulador só acompanha o preset se o simulador estiver aberto.
      filters: showSimulator
        ? { period, machineId, techniqueId, shift, simValues }
        : { period, machineId, techniqueId, shift },
    });
    setPresetName('');
    toast.success('Preset salvo com sucesso');
  };

  const handleDownloadReport = useCallback(async (reportFormat: 'excel' | 'pdf' | 'csv') => {
    if (!data) return;

    try {
      if (reportFormat === 'csv') {
        exportOeeCsv(data);
      } else if (reportFormat === 'pdf') {
        await exportOeePdf(data, { period, machineId, techniqueId, shift });
      } else {
        await downloadReport(reportFormat);
      }
      toast.success(t('common.reportExported', 'Relatório exportado com sucesso!'));
    } catch (err) {
      // A.14.22: antes o sucesso era anunciado mesmo quando nada era gerado.
      toast.error(t('common.reportExportFailed', 'Não foi possível gerar o relatório.'), {
        description: err instanceof Error ? err.message : undefined,
      });
    }
  }, [data, downloadReport, t, period, machineId, techniqueId, shift]);

  // Activate OEE alerts - and optimize rendering
  useOEEAlerts();

  // Scroll to top on mount
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const machinesAtWorldClass = useMemo(() => data?.byMachine.filter(m => m.oee >= WORLD_CLASS_OEE).length ?? 0, [data?.byMachine]);
  const machinesBelowTarget = useMemo(() => data?.byMachine.filter(m => m.oee < 65 && m.totalJobs > 0).length ?? 0, [data?.byMachine]);
  const activeMachinesCount = useMemo(() => data?.byMachine.filter(m => m.totalJobs > 0).length ?? 0, [data?.byMachine]);
  // Heatmap: os cartoes de "Residuos Evitados", "Otimizacao" e "Eficiencia
  // Energetica" multiplicavam componentes do OEE por 100/1,2/0,9 e inventavam
  // quilos e percentuais. Agora mostram a perda real de cada componente.
  const perdas = useMemo(() => oeeLosses({
    overallAvailability: data?.overallAvailability ?? 0,
    overallPerformance: data?.overallPerformance ?? 0,
    overallQuality: data?.overallQuality ?? 0,
    availabilityLosses: data?.availabilityLosses,
    performanceLosses: data?.performanceLosses,
    qualityLosses: data?.qualityLosses,
  }), [data]);
  const maiorPerda = largestLoss(perdas);

  // Etapa 267: falha de leitura caía no bloco de "sem dado", escondendo o erro de rede.
  if (oeeError) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6">
          <EmptyState
            variant="error"
            title="Não foi possível carregar o OEE"
            description="A leitura das ordens de serviço ou das máquinas falhou, então a eficiência exibida não representaria a produção real. Nada foi alterado: recarregue a página para tentar de novo."
            action={{ label: "Recarregar", onClick: () => window.location.reload(), icon: <RefreshCw className="h-4 w-4" /> }}
          />
        </div>
      </MainLayout>
    );
  }
  if (isLoading) {
    return (
      <MainLayout>
        <KPIPageSkeleton />
      </MainLayout>
    );
  }

  if (!data) {
    return (
      <MainLayout>
        <div className="p-6">
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              <AlertTriangle className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
              <p>{t('oee.loadingError', 'Não foi possível carregar os dados de OEE.')}</p>
            </CardContent>
          </Card>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative">
          <div className="absolute -top-10 -left-10 w-64 h-64 bg-primary/5 rounded-full blur-3xl -z-10" />
          <div className="flex flex-col">
            <div className="flex items-center gap-2 mb-1">
               <Badge className="bg-primary/20 text-foreground border-primary/30 text-[11px] font-black uppercase tracking-tighter px-1.5 py-0 h-4">Industrial Intelligence</Badge>
               <div className="h-px w-12 bg-primary/20" />
            </div>
            <h1 className="text-display-lg flex items-center gap-3 tracking-tighter">
              <span className="text-primary italic">FAST</span> GRAVAÇÕES - GESTÃO DE GRAVAÇÃO
            </h1>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-70">
              QUALIDADE + VELOCIDADE
            </p>
          </div>


          <div className="flex flex-wrap items-center gap-2">
            <VoiceButton />
            
            <Button 
              variant="outline" 
              size="sm" 
              aria-label="Compartilhar dashboard"
              onClick={handleShare}
              className="flex gap-2 border-primary/20 hover:bg-primary/5 active:scale-95 transition-transform"
            >
              <ArrowUpRight className="h-4 w-4" />
              <span className="hidden sm:inline">Compartilhar</span>
            </Button>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" aria-label="Presets de filtros" className="flex gap-2 border-primary/20 hover:bg-primary/5 active:scale-95 transition-transform">
                  <Bookmark className="h-4 w-4" />
                  <span className="hidden sm:inline">Presets</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-4">
                <div className="space-y-4">
                  <h4 className="font-bold text-sm">Presets do Dashboard</h4>
                  <div className="flex gap-2">
                    <Input 
                      placeholder="Nome do preset..." 
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      className="h-8 text-xs"
                    />
                    <Button size="sm" aria-label="Salvar preset" onClick={handleSavePreset} className="h-8 px-3">
                      <Save className="h-3 w-3" />
                    </Button>
                    {/* A.14.5: sobrescreve o preset pelo nome informado com o recorte atual. */}
                    <Button size="sm" variant="outline" aria-label="Atualizar preset com os filtros atuais" onClick={handleAtualizarPreset} className="h-8 px-3">
                      <RefreshCw className="h-3 w-3" />
                    </Button>
                  </div>
                  <PresetsSalvos presets={presets} onApply={applyPreset} onDelete={deletePreset} onRename={(id, name) => updatePreset({ id, name })} />
                </div>
              </PopoverContent>
            </Popover>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" aria-label={t('common.export', 'Exportar')} className="flex gap-2 border-primary/20 hover:bg-primary/5 active:scale-95 transition-transform">
                  <FileDown className="h-4 w-4" />
                  <span className="hidden sm:inline">{t('common.export', 'Exportar')}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => handleDownloadReport('excel')}>
                  <FileSpreadsheet className="h-4 w-4 mr-2 text-green-500" /> Excel (.xlsx)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleDownloadReport('pdf')}>
                  <FileText className="h-4 w-4 mr-2 text-red-500" /> Relatório PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleDownloadReport('csv')}>
                  <FileSpreadsheet className="h-4 w-4 mr-2 text-blue-500" /> Dados CSV
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger aria-label={t('common.period', 'Período')} className="w-[100px] sm:w-28 md:w-36 glass-card border-primary/20">
                <SelectValue placeholder={t('common.period', 'Período')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">{t('common.last7Days', '7 dias')}</SelectItem>
                <SelectItem value="14">{t('common.last14Days', '14 dias')}</SelectItem>
                <SelectItem value="30">{t('common.last30Days', '30 dias')}</SelectItem>
                <SelectItem value="60">{t('common.last60Days', '60 dias')}</SelectItem>
                <SelectItem value="90">{t('common.last90Days', '90 dias')}</SelectItem>
                <SelectItem value="180">{t('common.last180Days', '180 dias')}</SelectItem>
                <SelectItem value="365">{t('common.last365Days', '365 dias')}</SelectItem>
              </SelectContent>
            </Select>

            <Select value={studioId} onValueChange={setStudioId}>
              <SelectTrigger aria-label="Studio" className="w-[120px] sm:w-36 md:w-52 glass-card border-primary/20">
                <SelectValue placeholder="Studio" />
              </SelectTrigger>
              <SelectContent>
                {STUDIOS.map(s => (
                  <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={techniqueId} onValueChange={setTechniqueId}>
              <SelectTrigger aria-label={t('common.technique', 'Técnica')} className="w-[110px] sm:w-32 md:w-44 glass-card border-primary/20">
                <SelectValue placeholder={t('common.technique', 'Técnica')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('common.allTechniques', 'Todas Técnicas')}</SelectItem>
                {data.byTechnique
                  .filter(tech => {
                    if (studioId === 'all') return true;
                    const studio = STUDIOS.find(s => s.id === studioId);
                    return !!studio?.techniques?.includes(tech.techniqueId) || tech.techniqueName.toLowerCase().includes(studio?.id.split('_')[0] || '');
                  })
                  .map(tech => (
                  <SelectItem key={tech.techniqueId} value={tech.techniqueId}>{tech.techniqueName}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={machineId} onValueChange={setMachineId}>
              <SelectTrigger aria-label={t('common.machine', 'Máquina')} className="w-[110px] sm:w-32 md:w-44 glass-card border-primary/20">
                <SelectValue placeholder={t('common.machine', 'Máquina')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('common.allMachines', 'Todas Máquinas')}</SelectItem>
                {data.byMachine
                  .filter(m => techniqueId === 'all' || m.techniqueId === techniqueId)
                  .map(m => (
                    <SelectItem key={m.machineId} value={m.machineId}>{m.machineName}</SelectItem>
                  ))}
              </SelectContent>
            </Select>

            <Select value={shift} onValueChange={setShift}>
              <SelectTrigger aria-label="Turno" className="w-[100px] sm:w-28 md:w-36 glass-card border-primary/20">
                <SelectValue placeholder="Turno" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos Turnos</SelectItem>
                <SelectItem value="1">Turno 1 (Manhã)</SelectItem>
                <SelectItem value="2">Turno 2 (Tarde)</SelectItem>
                <SelectItem value="3">Turno 3 (Noite)</SelectItem>
              </SelectContent>
            </Select>

          </div>
        </div>

        {/* AI Performance Insight Banner */}
        <Card className="bg-black/40 border-primary/30 backdrop-blur-2xl relative overflow-hidden group shadow-2xl">
          <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
            <Sparkles className="h-32 w-32 text-primary" />
          </div>
          <CardContent className="py-6 flex flex-col md:flex-row items-center gap-6">
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-2">
                 <h2 className="text-xl font-bold tracking-tight">Análise Preditiva FAST - {data.hasOEEData ? `${data.overallOEE.toFixed(1)}%` : '—'}</h2>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {!data.hasOEEData
                  ? "Sem jobs finalizados neste período — configure um intervalo com produção concluída para ver a análise preditiva."
                  : data.overallOEE >= metaEfetiva.target
                    ? `Sua operação atingiu a meta de ${metaEfetiva.target}% definida em ${metaEfetiva.label}.`
                    : `Detectamos o menor OEE no Studio ${piorEstudio?.studioName || '—'} (${piorEstudio ? `${piorEstudio.oee.toFixed(1)}%` : 'sem leitura'}). A performance com ${piorMaterial?.material || 'materiais variados'} está ${(metaEfetiva.target - data.overallOEE).toFixed(1)} pontos abaixo da meta de ${metaEfetiva.target}% (${metaEfetiva.label}).`}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 bg-background/40 p-4 rounded-2xl border border-border/50 backdrop-blur-sm">
              <div className="text-center px-4 border-r border-border/50">
                 <p className="text-2xl font-black text-primary">{data.hasOEEData ? `${data.overallAvailability.toFixed(0)}%` : '—'}</p>
                 <p className="text-[10px] font-bold text-muted-foreground uppercase">{t('oee.availabilityShort', 'Disponib.')}</p>
              </div>
              <div className="text-center px-4 border-r border-border/50">
                 <p className="text-2xl font-black text-indicator-info">{data.hasOEEData ? `${data.overallPerformance.toFixed(0)}%` : '—'}</p>
                 <p className="text-[10px] font-bold text-muted-foreground uppercase">{t('oee.performanceShort', 'Perform.')}</p>
              </div>
              <div className="text-center px-4">
                 <p className="text-2xl font-black text-accent-purple">{data.hasOEEData ? `${data.overallQuality.toFixed(0)}%` : '—'}</p>
                 <p className="text-[10px] font-bold text-muted-foreground uppercase">{t('common.quality', 'Qualidade')}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        {/* Predictive Maintenance & Health Insights */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SectionErrorBoundary compact><Suspense fallback={<div className="h-24 animate-pulse bg-muted rounded-xl" />}>
            <PredictiveAlerts
              alerts={data.maintenanceAlerts}
              onScheduleMaintenance={(machineId, machineName) => setScheduleMachine({ id: machineId, name: machineName })}
              onDismiss={(machineId, message) => {
                const pending = tpmAlerts.filter(
                  (a) => a.machine_id === machineId && !a.is_resolved && a.message === message,
                );
                if (pending.length === 0) {
                  toast.info('Este alerta preditivo ainda não foi registrado em Manutenção', {
                    description: 'Abra a tela de Manutenção para dispensá-lo depois de gerar os alertas.',
                  });
                  return;
                }
                pending.forEach((alert) => tpmResolveAlert.mutate(alert.id));
              }}
              isDismissing={(machineId, message) =>
                tpmResolveAlert.isPending &&
                tpmAlerts.some((a) => a.machine_id === machineId && !a.is_resolved && a.message === message)
              }
            />
          </Suspense></SectionErrorBoundary>
          <SectionErrorBoundary compact><Suspense fallback={<div className="h-24 animate-pulse bg-muted rounded-xl" />}>
            <OEERecommendations data={data} />
          </Suspense></SectionErrorBoundary>
        </div>

        <div className="flex flex-col lg:flex-row gap-4">
          <div className="flex-1 grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="border-l-4 border-l-indicator-info bg-indicator-info/10">
              <CardHeader className="p-4 pb-0">
                <Badge variant="outline" className="text-[11px] font-black uppercase border-indicator-info/30 text-indicator-info">Insights</Badge>
              </CardHeader>
              <CardContent className="p-4 pt-2 flex gap-4">
                <div className="h-10 w-10 rounded-full bg-indicator-info/20 flex items-center justify-center shrink-0">
                  <Activity className="h-5 w-5 text-indicator-info" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Status da Linha</h3>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                    Operação estabilizada com {machinesAtWorldClass} máquinas em modo de alta performance.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-l-4 border-l-indicator-warning bg-indicator-warning/10">
              <CardContent className="p-4 flex gap-4">
                <div className="h-10 w-10 rounded-full bg-indicator-warning/20 flex items-center justify-center shrink-0">
                  <Lightbulb className="h-5 w-5 text-indicator-warning" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-sm truncate">{data.overallPerformance < metaEfetiva.target ? t('oee.performanceBottleneck', 'Gargalo de Performance') : 'Otimização Ativa'}</h3>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-1">
                    {data.overallPerformance < metaEfetiva.target
                      ? (piorTecnica ? `A técnica ${piorTecnica.techniqueName} tem a menor performance (${piorTecnica.averagePerformance.toFixed(1)}%).` : 'Performance estabilizada.')
                      : 'Performance estabilizada.'}
                  </p>
                  <Button variant="link" size="sm" onClick={() => setActiveTab('losses')} className="p-0 h-auto text-indicator-warning text-[10px] font-black uppercase mt-1">
                    {t('common.viewDetails', 'Ver Detalhes')} <ArrowRight className="ml-1 h-3 w-3" />
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="border-l-4 border-l-indicator-info bg-indicator-info/5">
              <CardContent className="p-4 flex gap-4">
                <div className="h-10 w-10 rounded-full bg-indicator-info/10 flex items-center justify-center shrink-0">
                  <Calculator className="h-5 w-5 text-indicator-info" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-sm truncate">Audit & Simulação</h3>
                  <div className="flex gap-2 mt-2">
                    <Button variant="outline" size="sm" onClick={() => { setShowAudit(!showAudit); haptic('light'); }} className="h-7 text-[11px] font-black uppercase border-indicator-info/20 hover:bg-indicator-info/10 flex-1">
                      {showAudit ? 'Fechar Audit' : 'Audit OEE'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => { setShowSimulator(!showSimulator); haptic('light'); }} className="h-7 text-[11px] font-black uppercase border-indicator-info/20 hover:bg-indicator-info/10 flex-1">
                      {showSimulator ? 'Fechar Sim' : 'Simular'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <OEEBenchmarkTooltip data={data} />
          </div>
        </div>

        {showAudit && (
          <OEEAuditPanel data={data} machineId={machineId} industryBenchmark={industryBenchmark} onBenchmarkChange={setIndustryBenchmark} currentBenchmark={currentBenchmark} />
        )}

        {showSimulator && (
          <OEESimulatorPanel simValues={simValues} onSimValuesChange={setSimValues} overallOEE={data.overallOEE} />
        )}

        <SectionErrorBoundary compact><Suspense fallback={<ChartSkeleton />}>
          <HyperInsights data={data} />
        </Suspense></SectionErrorBoundary>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="bg-background/50 border border-primary/20 p-1 flex-wrap h-auto">
            <TabsTrigger value="overview" className="gap-2 text-xs font-bold uppercase tracking-tight">
              <LayoutDashboard className="h-4 w-4" /> Visão Geral
            </TabsTrigger>
            <TabsTrigger value="studios" className="gap-2 text-xs font-bold uppercase tracking-tight">
              <Shield className="h-4 w-4" /> Studios & Saúde
            </TabsTrigger>
            <TabsTrigger value="losses" className="gap-2 text-xs font-bold uppercase tracking-tight">
              <AlertTriangle className="h-4 w-4" /> Análise de Perdas
            </TabsTrigger>
            <TabsTrigger value="machines" className="gap-2 text-xs font-bold uppercase tracking-tight">
              <Settings2 className="h-4 w-4" /> Ranking & Eficiência
            </TabsTrigger>
            <TabsTrigger value="heatmap" className="gap-2 text-xs font-bold uppercase tracking-tight">
              <BarChart3 className="h-4 w-4" /> Produtividade
            </TabsTrigger>
            <TabsTrigger value="downtime" className="gap-2 text-xs font-bold uppercase tracking-tight">
              Paradas
            </TabsTrigger>
            <TabsTrigger value="shifts" className="gap-2 text-xs font-bold uppercase tracking-tight">
              <Clock className="h-4 w-4" /> Comparativo de Turnos
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6 focus-visible:outline-none outline-none">
            <OEEOverviewTab data={data} machineId={machineId} currentBenchmark={currentBenchmark} />
          </TabsContent>

          <TabsContent value="studios" className="space-y-6 focus-visible:outline-none outline-none">
            <OEEStudiosTab data={data} machineId={machineId} machinesAtWorldClass={machinesAtWorldClass} machinesBelowTarget={machinesBelowTarget} activeMachinesCount={activeMachinesCount} />
          </TabsContent>


          <TabsContent value="losses" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                <SectionErrorBoundary compact><Suspense fallback={<ChartSkeleton />}><OEELossDrilldown filters={lossFilters} /></Suspense></SectionErrorBoundary>
                <SectionErrorBoundary compact><Suspense fallback={<ChartSkeleton />}><OEELossesChart availabilityLosses={data.availabilityLosses} performanceLosses={data.performanceLosses} qualityLosses={data.qualityLosses} overallOEE={data.overallOEE} filters={lossFilters} /></Suspense></SectionErrorBoundary>
              </div>
              <div className="space-y-6">
                <SectionErrorBoundary compact><Suspense fallback={<ChartSkeleton />}><ParetoLossesChart losses={losses || []} /></Suspense></SectionErrorBoundary>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="machines" className="space-y-6">
            <SectionErrorBoundary compact><Suspense fallback={<ChartSkeleton />}>
              <OEERankingGap machines={data.byMachine} techniques={data.byTechnique} targetOEE={metaEfetiva.target} />
            </Suspense></SectionErrorBoundary>
            <SectionErrorBoundary compact><Suspense fallback={<TableSkeleton />}><OEEMachineTable machines={data.byMachine} /></Suspense></SectionErrorBoundary>
            <SectionErrorBoundary compact><Suspense fallback={<ChartSkeleton />}><OEETechniqueComparison techniques={data.byTechnique} worldClassBenchmark={data.worldClassBenchmark} /></Suspense></SectionErrorBoundary>
          </TabsContent>

          <TabsContent value="heatmap" className="space-y-6">
            <SectionErrorBoundary compact><Suspense fallback={<ChartSkeleton />}><OEETrendChart data={data.trendData} worldClassBenchmark={data.worldClassBenchmark} comparison={data.comparison} /></Suspense></SectionErrorBoundary>
            <SectionErrorBoundary compact><Suspense fallback={<ChartSkeleton />}><OEEHeatmap data={data.heatmapData} /></Suspense></SectionErrorBoundary>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {([
                ['availability', perdas.availability, data.overallAvailability, 'bg-destructive/5 border-destructive/20', 'text-destructive'],
                ['performance', perdas.performance, data.overallPerformance, 'bg-warning/5 border-warning/20', 'text-warning'],
                ['quality', perdas.quality, data.overallQuality, 'bg-indicator-info/5 border-indicator-info/20', 'text-indicator-info'],
              ] as const).map(([chave, perda, medido, borda, cor]) => (
                <Card key={chave} className={borda}>
                  <CardContent className="pt-6">
                    <h3 className="font-bold text-sm">Perda de {OEE_LOSS_LABELS[chave]}</h3>
                    <p className={`text-3xl font-black ${cor}`}>{perda.toFixed(1)} pp</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Medido {medido.toFixed(1)}% no período.
                      {maiorPerda === chave ? ' Maior perda do período.' : ''}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>
          
          <TabsContent value="downtime" className="space-y-6">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold uppercase tracking-tight">Registro de parada de máquina</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                  <span className="text-xs text-muted-foreground">Máquina:</span>
                  <Select value={downtimeMachineId} onValueChange={setDowntimeMachineId}>
                    <SelectTrigger className="h-9 max-w-xs">
                      <SelectValue placeholder="Escolha a máquina" />
                    </SelectTrigger>
                    <SelectContent>
                      {data.byMachine.map((m) => (
                        <SelectItem key={m.machineId} value={m.machineId}>{m.machineName}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {downtimeMachineId ? (
                  <MachineDowntimeTab machineId={downtimeMachineId} />
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Escolha a máquina para registrar uma parada (setup, quebra, manutenção) ou encerrar a que está aberta.
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="shifts" className="space-y-6">
            <SectionErrorBoundary compact><Suspense fallback={<ChartSkeleton />}>
              <OEEShiftComparison shifts={data.byShift || []} />
            </Suspense></SectionErrorBoundary>
          </TabsContent>
        </Tabs>

        <Card className="bg-muted/30">
          <CardContent className="py-4">
            <div className="flex items-start gap-3">
              <TrendingUp className="h-5 w-5 text-primary mt-0.5" />
              <div className="text-sm">
                <p className="font-medium mb-1">Benchmarks de OEE na Indústria</p>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs text-muted-foreground">
                  <div><span className="text-indicator-success font-medium">≥85%</span> World Class</div>
                  <div><span className="text-success font-medium">75-84%</span> Excelente</div>
                  <div><span className="text-indicator-warning font-medium">65-74%</span> Bom</div>
                  <div><span className="text-priority-high font-medium">50-64%</span> Aceitável</div>
                  <div><span className="text-primary font-medium">&lt;50%</span> Crítico</div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      {scheduleMachine && (
        <CreateScheduleModal
          machines={tpmMachines}
          maintenanceTypes={tpmMaintenanceTypes}
          onSubmit={(payload) => tpmCreateSchedule.mutate(payload)}
          isSubmitting={tpmCreateSchedule.isPending}
          initialMachineId={scheduleMachine.id}
          isOpen
          onOpenChange={(open) => { if (!open) setScheduleMachine(null); }}
        />
      )}
    </MainLayout>
  );
});

export default OEEDashboard;
