import { useState, useMemo, useCallback } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { useSchedulingData } from '@/features/jobs';
import { useOEE } from '@/features/production';
import {
  ResponsiveContainer,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from '@/lib/recharts';
import { Cpu, FileDown, RefreshCw } from 'lucide-react';
import { exportOEETabledData } from '@/lib/oeeExport';
import { cn } from '@/lib/utils';

export default function MachineComparisonPage() {
  const { machines, jobs, techniques, error: schedulingError, refetchAll } = useSchedulingData();
  const { data: oeeData, error: oeeError } = useOEE();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const activeMachines = useMemo(() => machines.filter(m => m.is_active), [machines]);

  const toggleMachine = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : prev.length < 4 ? [...prev, id] : prev
    );
  };

  interface MachineComparison {
    id: string;
    name: string;
    code: string;
    technique: string;
    techniqueColor: string;
    totalJobs: number;
    completedJobs: number;
    totalPieces: number;
    totalLost: number;
    lossRate: string;
    avgDuration: number;
    oeeScore: number;
    availability: number;
    performance: number;
    quality: number;
  }

  const comparisonData = useMemo((): MachineComparison[] => {
    return selectedIds.map(id => {
      const machine = machines.find(m => m.id === id);
      if (!machine) return null;

      const technique = techniques.find(t => t.id === machine.technique_id);
      const machineJobs = jobs.filter(j => j.machine_id === id);
      const finished = machineJobs.filter(j => j.status === 'finished');
      const totalPieces = finished.reduce((s, j) => s + (j.produced_quantity ?? 0), 0); // etapa 283: planejada nao e produzida
      const totalLost = finished.reduce((s, j) => s + (j.lost_pieces || 0), 0);
      const avgDuration = finished.length > 0
        ? finished.reduce((s, j) => s + j.estimated_duration, 0) / finished.length
        : 0;

      const oee = oeeData?.byMachine?.find(o => o.machineId === id);

      return {
        id,
        name: machine.name,
        code: machine.code,
        technique: technique?.name || '-',
        techniqueColor: technique?.color || '#888',
        totalJobs: machineJobs.length,
        completedJobs: finished.length,
        totalPieces,
        totalLost,
        lossRate: totalPieces > 0 ? ((totalLost / totalPieces) * 100).toFixed(1) : '0',
        avgDuration: Math.round(avgDuration),
        oeeScore: oee?.oee ?? 0,
        availability: oee?.availability ?? 0,
        performance: oee?.performance ?? 0,
        quality: oee?.quality ?? 0,
      };
    }).filter((x): x is MachineComparison => x !== null);
  }, [selectedIds, machines, jobs, techniques, oeeData]);

  const handleExportOee = useCallback((formatType: 'pdf' | 'csv') => {
    exportOEETabledData({
      byMachine: comparisonData.map((m) => ({
        machineName: `${m.code} - ${m.name}`,
        availability: m.availability,
        performance: m.performance,
        quality: m.quality,
        oee: m.oeeScore,
      })),
    }, formatType);
  }, [comparisonData]);

  const radarData = useMemo(() => {
    if (comparisonData.length === 0) return [];
    const metrics = ['OEE', 'Disponibilidade', 'Performance', 'Qualidade'] as const;
    return metrics.map(metric => {
      const point: Record<string, string | number> = { metric };
      comparisonData.forEach((m) => {
        switch (metric) {
          case 'OEE': point[m.code] = m.oeeScore; break;
          case 'Disponibilidade': point[m.code] = m.availability; break;
          case 'Performance': point[m.code] = m.performance; break;
          case 'Qualidade': point[m.code] = m.quality; break;
        }
      });
      return point;
    });
  }, [comparisonData]);

  const barData = useMemo(() => {
    return comparisonData.map((m) => ({
      name: m.code,
      'Jobs Concluídos': m.completedJobs,
      'Peças Produzidas': m.totalPieces,
      'Perdas': m.totalLost,
    }));
  }, [comparisonData]);

  const COLORS = ['hsl(var(--primary))', 'hsl(var(--accent-foreground))', '#22c55e', '#f59e0b'];

  // Etapa 269: falha de leitura deixava o comparativo sem máquina, indistinguivel de "nenhuma cadastrada".
  if (schedulingError || oeeError) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6">
          <EmptyState
            variant="error"
            titleAs="h1"
            title="Não foi possível carregar a comparação"
            description="A leitura das máquinas, das ordens de serviço ou do OEE falhou, então o comparativo não representa a produção real. Nada foi alterado: tente novamente para recarregar."
            action={{ label: "Tentar novamente", onClick: () => refetchAll(), icon: <RefreshCw className="h-4 w-4" /> }}
          />
        </div>
      </MainLayout>
    );
  }
  return (
    <MainLayout>
      <div className="space-y-6">
        <Breadcrumbs />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl text-title font-black tracking-tighter">
                <span className="gradient-text animate-pulse-glow">Benchmarking Industrial</span>
              </h1>
            </div>
            <p className="text-muted-foreground">Comparativo analítico de performance e eficiência entre ativos</p>
          </div>
          {/* exportOEETabledData existia só nos testes: o comparativo nao tinha
              como sair da tela (N37). */}
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex gap-2"
              disabled={comparisonData.length === 0}
              onClick={() => handleExportOee('pdf')}
            >
              <FileDown className="h-4 w-4" />
              <span className="hidden sm:inline">PDF</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="flex gap-2"
              disabled={comparisonData.length === 0}
              onClick={() => handleExportOee('csv')}
            >
              <FileDown className="h-4 w-4" />
              <span className="hidden sm:inline">CSV</span>
            </Button>
          </div>
        </div>

        {/* Machine Selection */}
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="text-base">Selecionar Máquinas</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {activeMachines.map(m => {
                const tech = techniques.find(t => t.id === m.technique_id);
                const isSelected = selectedIds.includes(m.id);
                return (
                  <Button
                    key={m.id}
                    variant={isSelected ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => toggleMachine(m.id)}
                    className={cn(
                      'transition-all',
                      isSelected && 'ring-2 ring-primary/50'
                    )}
                  >
                    <Cpu className="h-3 w-3 mr-1" />
                    {m.code}
                    {tech && (
                      <Badge variant="outline" className="ml-1 text-[10px] px-1" style={{ borderColor: tech.color, color: tech.color }}>
                        {tech.short_name}
                      </Badge>
                    )}
                  </Button>
                );
              })}
            </div>
            {selectedIds.length === 0 && (
              <p className="text-sm text-muted-foreground mt-3">Clique nas máquinas acima para selecionar</p>
            )}
          </CardContent>
        </Card>

        {comparisonData.length >= 2 && (
          <>
            {/* KPI Cards Side by Side */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {comparisonData.map((m, i) => (
                <Card key={m.id} className="glass-card border-t-2" style={{ borderTopColor: COLORS[i] }}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">{m.code} - {m.name}</CardTitle>
                    <Badge variant="outline" className="w-fit text-[10px]" style={{ borderColor: m.techniqueColor, color: m.techniqueColor }}>
                      {m.technique}
                    </Badge>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div>
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>OEE</span>
                        <span className="font-semibold text-foreground">{m.oeeScore.toFixed(1)}%</span>
                      </div>
                      <Progress value={m.oeeScore} className="h-2 mt-1" />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-muted-foreground">Jobs</span>
                        <p className="font-semibold text-foreground">{m.completedJobs}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Peças</span>
                        <p className="font-semibold text-foreground">{m.totalPieces.toLocaleString()}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Perdas</span>
                        <p className="font-semibold text-foreground">{m.lossRate}%</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Tempo Médio</span>
                        <p className="font-semibold text-foreground">{m.avgDuration}min</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Radar Chart */}
            <Card className="glass-card">
              <CardHeader>
                <CardTitle className="text-base">Radar de Performance</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={350}>
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="hsl(var(--border))" />
                    <PolarAngleAxis dataKey="metric" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }} />
                    {comparisonData.map((m, i) => (
                      <Radar
                        key={m.id}
                        name={m.code}
                        dataKey={m.code}
                        stroke={COLORS[i]}
                        fill={COLORS[i]}
                        fillOpacity={0.15}
                      />
                    ))}
                    <Legend />
                  </RadarChart>
                </ResponsiveContainer>
{/* A.9.12: alternativa textual ao grafico para leitor de tela. */}
                <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
                  <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    Ver dados em tabela
                  </summary>
                  <div className="overflow-x-auto px-3 pb-3">
                    <table className="w-full text-[10px]">
                      <caption className="sr-only">Metricas comparadas</caption>
                      <thead>
                        <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Métrica</th><th scope="col" className="py-1 text-right">Máquinas avaliadas</th></tr>
                      </thead>
                      <tbody>
                  {(radarData || []).map((d) => (
                    <tr key={`tab-${d.metric}`} className="border-t border-white/5">
                      <th scope="row" className="py-1 text-left font-bold">{String(d.metric)}</th>
                      <td className="py-1 text-right">{comparisonData.map((m) => `${m.code} ${Number(d[m.code]).toFixed(1)}%`).join(' · ')}</td>
                    </tr>
                  ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </CardContent>
            </Card>

            {/* Bar Chart */}
            <Card className="glass-card">
              <CardHeader>
                <CardTitle className="text-base">Produção Comparativa</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={barData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                    <YAxis tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                    <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }} />
                    <Legend />
                    <Bar dataKey="Jobs Concluídos" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Peças Produzidas" fill="#22c55e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Perdas" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
{/* A.9.12: alternativa textual ao grafico para leitor de tela. */}
                <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
                  <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    Ver dados em tabela
                  </summary>
                  <div className="overflow-x-auto px-3 pb-3">
                    <table className="w-full text-[10px]">
                      <caption className="sr-only">Indicadores por maquina</caption>
                      <thead>
                        <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Máquina</th><th scope="col" className="py-1 text-right">Jobs</th><th scope="col" className="py-1 text-right">Peças</th><th scope="col" className="py-1 text-right">Perdas</th></tr>
                      </thead>
                      <tbody>
                  {(barData || []).map((d) => (
                    <tr key={`tab-${d.name}`} className="border-t border-white/5">
                      <th scope="row" className="py-1 text-left font-bold">{d.name}</th>
                      <td className="py-1 text-right">{d['Jobs Concluídos']}</td>
                      <td className="py-1 text-right">{d['Peças Produzidas']}</td>
                      <td className="py-1 text-right">{d.Perdas}</td>
                    </tr>
                  ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </CardContent>
            </Card>
          </>
        )}

        {comparisonData.length === 1 && (
          <Card className="glass-card">
            <CardContent className="py-8 text-center text-muted-foreground">
              Selecione pelo menos mais 1 máquina para visualizar o comparativo
            </CardContent>
          </Card>
        )}
      </div>
    </MainLayout>
  );
}
