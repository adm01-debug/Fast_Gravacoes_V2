import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { BrainCircuit, Filter, Package, Zap, TrendingDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { SequencingSuggestion } from '@/features/jobs';
import type { LoadBalancingSuggestion } from '@/features/analytics/types';
import { useSmartSequencingWithActions } from '@/features/jobs';
import { useLoadBalancingWithActions } from '@/features/analytics/hooks/useLoadBalancingWithActions';
import { useBusinessConfig } from '@/features/admin';
import { operatingWindowMinutes } from '@/lib/businessHours';

interface AISuggestionDetailsProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  suggestion:
    | { type: 'setup'; data: SequencingSuggestion }
    | { type: 'balancing'; data: LoadBalancingSuggestion }
    | null;
}

export function AISuggestionDetails({ isOpen, onOpenChange, suggestion }: AISuggestionDetailsProps) {
  // A.3.26: o painel explicava a recomendacao mas nao tinha como aplicar — o
  // usuario tinha de sair da tela e refazer a acao na mao. Os motores ja existem
  // (applySequencing / applySuggestion); aqui so passam a ser acionaveis.
  const { getConfig, isLoading: configLoading } = useBusinessConfig();
  const { applySequencing, isApplying: isApplyingSequence } = useSmartSequencingWithActions();
  const { applySuggestion, isApplying: isApplyingBalance } = useLoadBalancingWithActions();

  const operatingHoursLabel = (() => {
    if (configLoading) return '…';
    const hours = getConfig<{ start?: string; end?: string }>('operating_hours', {});
    if (!hours.start || !hours.end) return 'padrão';
    const minutos = operatingWindowMinutes(hours);
    const h = Math.floor(minutos / 60);
    const m = minutos % 60;
    return m === 0 ? `${h}h/dia` : `${h}h${String(m).padStart(2, '0')}/dia`;
  })();

  if (!suggestion) return null;

  const isApplying = isApplyingSequence || isApplyingBalance;
  const handleApply = async () => {
    if (suggestion.type === 'setup') {
      await applySequencing(suggestion.data);
    } else {
      await applySuggestion(suggestion.data);
    }
    onOpenChange(false);
  };

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-md overflow-y-auto">
        <SheetHeader className="mb-6">
          <SheetTitle className="flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-primary" />
            Explicação Técnica da IA
          </SheetTitle>
          <SheetDescription>
            Transparência total sobre as regras e inputs utilizados para esta recomendação.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-8">
          {/* Rules Section */}
          <section>
            <h3 className="text-sm font-bold flex items-center gap-2 mb-4">
              <Filter className="h-4 w-4 text-primary" />
              Regras e Lógica Aplicada
            </h3>
            <div className="space-y-3">
              {suggestion.type === 'setup' ? (
                <>
                  <div className="p-3 rounded-lg bg-muted/50 border border-border/50">
                    <p className="text-xs font-bold mb-1">Agrupamento por Afinidade de Cor</p>
                    <p className="text-[11px] text-muted-foreground">Jobs com o mesmo valor no campo 'gravure_color' são agrupados para minimizar trocas de tinta e limpeza de clichê.</p>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/50 border border-border/50">
                    <p className="text-xs font-bold mb-1">Ordenação por Prioridade Interna</p>
                    <p className="text-[11px] text-muted-foreground">Dentro de cada grupo de cor, jobs 'Urgentes' e de 'Alta Prioridade' são posicionados no início para garantir o SLA.</p>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/50 border border-border/50">
                    <p className="text-xs font-bold mb-1">Cálculo de Setup Dinâmico</p>
                    <p className="text-[11px] text-muted-foreground">Utiliza o 'setup_time' definido para a técnica {suggestion.data.techniqueName} ({suggestion.data.estimatedSavings / (Math.max(1, suggestion.data.currentChanges - suggestion.data.optimizedChanges))}min por troca).</p>
                  </div>
                </>
              ) : (
                <>
                  <div className="p-3 rounded-lg bg-muted/50 border border-border/50">
                    <p className="text-xs font-bold mb-1">Diferencial de Carga (Ocupação)</p>
                    <p className="text-[11px] text-muted-foreground">Detectado desvio de {Math.round(suggestion.data.loadDifference)}% entre máquinas da mesma técnica. O gatilho de IA dispara quando o desvio ultrapassa 30%.</p>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/50 border border-border/50">
                    <p className="text-xs font-bold mb-1">Compatibilidade de Técnica</p>
                    <p className="text-[11px] text-muted-foreground">Apenas máquinas certificadas para a técnica original são consideradas como destino para garantir qualidade.</p>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/50 border border-border/50">
                    <p className="text-xs font-bold mb-1">Proteção de Urgências</p>
                    <p className="text-[11px] text-muted-foreground">Jobs com status 'production' ou prioridade 'urgent' são bloqueados para remanejamento automático para evitar riscos operacionais.</p>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Inputs Section */}
          <section>
            <h3 className="text-sm font-bold flex items-center gap-2 mb-4">
              <Package className="h-4 w-4 text-primary" />
              Inputs Utilizados
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-2 rounded bg-card border border-border text-center">
                <p className="text-[10px] text-muted-foreground uppercase">Técnica</p>
                <p className="text-xs font-bold">{suggestion.type === 'setup' ? suggestion.data.techniqueName : (suggestion.data.suggestedMachineName || 'Digital')}</p>
              </div>
              <div className="p-2 rounded bg-card border border-border text-center">
                <p className="text-[10px] text-muted-foreground uppercase">Carga Total</p>
                <p className="text-xs font-bold">
                  {suggestion.type === 'setup'
                    ? suggestion.data.totalMinutes
                    : suggestion.data.estimatedDuration ?? 0}m
                </p>
              </div>
              <div className="p-2 rounded bg-card border border-border text-center">
                <p className="text-[10px] text-muted-foreground uppercase">Trocas (Setup)</p>
                <p className="text-xs font-bold">
                  {suggestion.type === 'setup'
                    ? `${suggestion.data.currentChanges} → ${suggestion.data.optimizedChanges}`
                    : '—'}
                </p>
              </div>
              {/* "11h/dia" era numero cravado. A capacidade que o motor usa vem de
                  `business_config.operating_hours`; quando nao carrega, o painel
                  admite em vez de exibir jornada que pode nao existir. */}
              <div className="p-2 rounded bg-card border border-border text-center">
                <p className="text-[10px] text-muted-foreground uppercase">Jornada/dia</p>
                <p className="text-xs font-bold">{operatingHoursLabel}</p>
              </div>
            </div>
          </section>

          {/* Savings Section */}
          <section className="p-4 rounded-xl bg-primary/5 border border-primary/20 relative overflow-hidden">
            <div className="absolute -bottom-4 -right-4 opacity-10">
              <TrendingDown className="h-20 w-20 text-primary" />
            </div>
            <h3 className="text-sm font-bold flex items-center gap-2 mb-4 text-primary">
              <Zap className="h-4 w-4" />
              Previsão de Economia
            </h3>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-muted-foreground">Redução de Ociosidade / Setup</span>
                  <span className="font-bold text-primary">
                    {suggestion.type === 'setup' ? `-${suggestion.data.estimatedSavings} min` : '—'}
                  </span>
                </div>
                {/* A.3.26: barra fixa em 75% e "+8,5%"/"12%" de OEE eram numeros
                    inventados. A economia de setup vem do motor; o balanco nao tem
                    medicao, entao mostra "—" em vez de estimativa sem base. */}
                {suggestion.type === 'setup' && (
                  <Progress
                    value={suggestion.data.currentChanges > 0
                      ? Math.min(100, Math.round((1 - suggestion.data.optimizedChanges / suggestion.data.currentChanges) * 100))
                      : 0}
                    className="h-1.5"
                  />
                )}
              </div>
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase font-bold">Trocas de Setup</p>
                  <p className="text-lg font-bold text-success">
                    {suggestion.type === 'setup'
                      ? `${suggestion.data.currentChanges} → ${suggestion.data.optimizedChanges}`
                      : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase font-bold">Máquina Sugerida</p>
                  <p className="text-sm font-bold text-blue-500">
                    {suggestion.type === 'balancing' ? suggestion.data.suggestedMachineName : suggestion.data.machineName}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <div className="pt-6 space-y-2">
            <Button
              className="w-full gap-2"
              onClick={handleApply}
              disabled={isApplying}
            >
              <Zap className="h-4 w-4" />
              {isApplying
                ? 'Aplicando…'
                : suggestion.type === 'setup'
                  ? 'Aplicar Sequência Otimizada'
                  : 'Mover para a Máquina Sugerida'}
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => onOpenChange(false)}
              disabled={isApplying}
            >
              Fechar Explicação
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
