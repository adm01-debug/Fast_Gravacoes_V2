import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Lightbulb, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { OEEData, MachineOEE } from "@/features/production/hooks/useOEE";

interface HyperInsight {
  id: string;
  type: "efficiency" | "cost" | "quality";
  title: string;
  description: string;
  impact: string;
  action: string;
  /** Aba do painel de OEE que mostra o dado citado. */
  aba: string;
  priority: "high" | "medium" | "low";
}

const numero = (v: number) => `${v.toFixed(1)}%`;

/**
 * A.9.73/.76/.83/.90/.93/.95: as três recomendações eram texto fixo
 * ("OEE 12% superior", "refugo +2,1%", "setup +18min") exibido com selo de
 * demonstração. Agora saem dos dados reais do período: pior equipamento,
 * melhor técnica e a maior perda. Sem dado suficiente, o painel diz que não há.
 */
function calcularInsights(dados: OEEData | null | undefined): HyperInsight[] {
  const insights: HyperInsight[] = [];
  const maquinas: MachineOEE[] = dados?.byMachine ?? [];
  if (maquinas.length === 0) return insights;

  const ordenadas = [...maquinas].sort((a, b) => a.oee - b.oee);
  const pior = ordenadas[0];
  const melhor = ordenadas[ordenadas.length - 1];
  const media = maquinas.reduce((soma, m) => soma + m.oee, 0) / maquinas.length;

  if (ordenadas.length > 1 && melhor.oee - pior.oee >= 1) {
    insights.push({
      id: "gap-maquina",
      type: "efficiency",
      title: `${melhor.machineName} roda ${(melhor.oee - pior.oee).toFixed(1)} p.p. acima de ${pior.machineName}`,
      description: `Média do período: ${numero(media)}. ${melhor.machineName} (${melhor.techniqueName}) está em ${numero(melhor.oee)} e ${pior.machineName} em ${numero(pior.oee)} — a diferença é o maior desvio da frota.`,
      impact: `+${(melhor.oee - pior.oee).toFixed(1)} p.p. no OEE do pior equipamento`,
      action: "Ver ranking de OEE",
      aba: "machines",
      priority: melhor.oee - pior.oee >= 10 ? "high" : "medium",
    });
  }

  const tecnicas = dados?.byTechnique ?? [];
  const tecnicaPior = [...tecnicas].sort((a, b) => a.averageOEE - b.averageOEE)[0];
  if (tecnicas.length > 1 && tecnicaPior) {
    insights.push({
      id: "tecnica",
      type: "cost",
      title: `Técnica ${tecnicaPior.techniqueName} é o gargalo do período`,
      description: `${tecnicas.length} técnicas rodaram; ${tecnicaPior.techniqueName} fechou em ${numero(tecnicaPior.averageOEE)} (disponibilidade ${numero(tecnicaPior.averageAvailability)}, performance ${numero(tecnicaPior.averagePerformance)}, qualidade ${numero(tecnicaPior.averageQuality)}).`,
      impact: `${(media - tecnicaPior.averageOEE).toFixed(1)} p.p. abaixo da média`,
      action: "Ver perdas por técnica",
      aba: "machines",
      priority: tecnicaPior.averageOEE < 60 ? "high" : "medium",
    });
  }

  const maiorPerda = [...maquinas].sort((a, b) => b.lostPieces - a.lostPieces)[0];
  if (maiorPerda && maiorPerda.lostPieces > 0) {
    const motivo =
      maiorPerda.quality < maiorPerda.availability && maiorPerda.quality < maiorPerda.performance
        ? "qualidade"
        : maiorPerda.availability < maiorPerda.performance
          ? "paradas"
          : "velocidade de ciclo";
    insights.push({
      id: "perdas",
      type: "quality",
      title: `Maior volume de perda em ${maiorPerda.machineName}`,
      description: `${maiorPerda.lostPieces} peças perdidas no período (qualidade ${numero(maiorPerda.quality)}). O fator que mais pesa é ${motivo}.`,
      impact: `${maiorPerda.lostPieces} peças`,
      action: "Abrir perdas",
      aba: "losses",
      priority: maiorPerda.lostPieces > 100 ? "high" : "medium",
    });
  }

  return insights.slice(0, 3);
}

interface HyperInsightsProps {
  data?: OEEData | null;
  onAbrirAba: (aba: string) => void;
}

export function HyperInsights({ data, onAbrirAba }: HyperInsightsProps) {
  // O painel fica acima das abas: trocar sem rolar parecia não fazer nada.
  const abrir = (aba: string) => {
    onAbrirAba(aba);
    document.getElementById('oee-abas')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const insights = useMemo(() => calcularInsights(data), [data]);

  if (insights.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="p-4 flex items-center gap-3 text-sm text-muted-foreground">
          <Lightbulb className="h-4 w-4 text-primary" aria-hidden="true" />
          Sem recomendações para este período — ainda não há OEE suficiente por máquina.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-primary/10 rounded-lg">
            <Lightbulb className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h3 className="text-sm font-bold uppercase tracking-tight">Insights e Recomendações (IA)</h3>
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest">
              Recomendações calculadas do período
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {insights.map((insight) => (
          <Card key={insight.id} className="relative overflow-hidden border-primary/10 hover:border-primary/30 transition-all group">
            <div className={cn(
              "absolute top-0 left-0 w-1 h-full",
              insight.priority === "high" ? "bg-red-500" : "bg-yellow-500"
            )} />
            <CardHeader className="p-4 pb-2">
              <div className="flex justify-between items-start mb-1">
                <Badge variant="secondary" className="text-[11px] uppercase font-bold py-0 h-4">
                  {insight.type}
                </Badge>
                <span className="text-xs font-black text-primary text-right">
                  {insight.impact}
                </span>
              </div>
              <CardTitle className="text-sm font-bold leading-tight">
                {insight.title}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <p className="text-xs text-muted-foreground leading-relaxed mb-4">
                {insight.description}
              </p>
              <div className="flex items-center justify-between mt-auto pt-3 border-t border-primary/5">
                <span className="text-xs font-bold uppercase text-muted-foreground">Ação sugerida</span>
                <button
                  type="button"
                  onClick={() => abrir(insight.aba)}
                  className="flex items-center gap-1 text-xs font-black uppercase text-primary hover:underline"
                >
                  {insight.action}
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
