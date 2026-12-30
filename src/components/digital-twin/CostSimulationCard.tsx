import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DollarSign, TrendingUp, TrendingDown, Calculator, RefreshCw } from 'lucide-react';
import { motion } from 'framer-motion';
import { useKPIs } from '@/features/analytics/hooks/useKPIs';
import { formatarMoeda } from "@/lib/format";

export function CostSimulationCard() {
  const { data, isLoading } = useKPIs('day');
  const [scenario, setScenario] = useState<'current' | 'optimized'>('current');

  // Os botoes "Resetar Simulacao" e "Iniciar What-If" do cabecalho da pagina
  // controlam este cartao sem precisar de prop drilling: o cabecalho dispara o
  // evento e o cartao, que e dono do estado, obedece.
  useEffect(() => {
    const resetar = () => setScenario('current');
    const iniciar = () => setScenario('optimized');
    window.addEventListener('fast:twin-reset', resetar);
    window.addEventListener('fast:twin-whatif', iniciar);
    return () => {
      window.removeEventListener('fast:twin-reset', resetar);
      window.removeEventListener('fast:twin-whatif', iniciar);
    };
  }, []);

  const currentCost = data?.costOfLosses || 0;
  const currentRevenue = data?.estimatedRevenue || 0;

  // Premissas da simulacao, editaveis. Eram 0,65 e 1,1 cravados no codigo e
  // apresentados como resultado de "IA": numero nenhum do sistema produzia
  // aquilo. Agora o usuario informa o que espera ganhar e a tela rotula como
  // estimativa, com as duas premissas a vista.
  const [reducaoPerdas, setReducaoPerdas] = useState(35);
  const [aumentoReceita, setAumentoReceita] = useState(10);

  const fatorReducao = Math.min(100, Math.max(0, reducaoPerdas)) / 100;
  const fatorReceita = 1 + Math.max(0, aumentoReceita) / 100;
  const optimizedCost = currentCost * (1 - fatorReducao);
  const optimizedRevenue = currentRevenue * fatorReceita;

  const activeCost = scenario === 'current' ? currentCost : optimizedCost;
  const activeRevenue = scenario === 'current' ? currentRevenue : optimizedRevenue;
  const margin = activeRevenue > 0 ? ((activeRevenue - activeCost) / activeRevenue) * 100 : 0;

  return (
    <Card className="glass-card border-primary/20 bg-primary/5 relative overflow-hidden group">
      <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
        <Calculator className="h-32 w-32 text-primary" />
      </div>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-success" />
          Simulador What-If de Custo
        </CardTitle>
        <CardDescription className="text-[10px] font-bold">
          Estimativa com as premissas que você informa — não é previsão do sistema
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="p-4 rounded-xl bg-background/40 border border-border/50 space-y-3">
           <div className="flex justify-between items-center text-xs">
              <span className="font-bold text-muted-foreground uppercase">Revenue (Estimado)</span>
              <span className="font-black text-foreground">R$ {activeRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
           </div>

           <div className="flex justify-between items-center text-xs">
              <span className={`font-bold uppercase ${scenario === 'optimized' ? 'text-success' : 'text-muted-foreground'}`}>
                Custo de Perda {scenario === 'optimized' && '(cenário)'}
              </span>
              <span className={`font-black ${scenario === 'optimized' ? 'text-success' : 'text-foreground'}`}>
                R$ {activeCost.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
           </div>
           <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
              <motion.div
                className={`h-full ${scenario === 'optimized' ? 'bg-success' : 'bg-primary'}`}
                initial={false}
                animate={{ width: `${(activeCost / (activeRevenue || 1)) * 100}%` }}
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
              />
           </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
           <div className="p-3 rounded-lg bg-success/10 border border-success/20 text-center">
              {scenario === 'current' ? <TrendingDown className="h-4 w-4 mx-auto mb-1 text-success" /> : <RefreshCw className="h-4 w-4 mx-auto mb-1 text-success animate-spin-slow" />}
              <p className="text-[10px] font-black uppercase text-success">
                {scenario === 'current' ? `-${formatarMoeda(currentCost - optimizedCost, { casasDecimais: 0 })}` : 'OTIMIZADO'}
              </p>
              <p className="text-[11px] font-bold text-muted-foreground uppercase">Redução estimada</p>
           </div>
           <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20 text-center">
              <TrendingUp className="h-4 w-4 mx-auto mb-1 text-blue-600" />
              <p className="text-[10px] font-black uppercase text-blue-600">{margin.toFixed(1)}%</p>
              <p className="text-[11px] font-bold text-muted-foreground uppercase">Margem Op.</p>
           </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="whatif-reducao" className="text-[11px] font-bold uppercase text-muted-foreground">
              Redução de perdas (%)
            </Label>
            <Input
              id="whatif-reducao"
              type="number"
              min={0}
              max={100}
              step={1}
              value={reducaoPerdas}
              onChange={(e) => setReducaoPerdas(Number(e.target.value) || 0)}
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="whatif-receita" className="text-[11px] font-bold uppercase text-muted-foreground">
              Aumento de receita (%)
            </Label>
            <Input
              id="whatif-receita"
              type="number"
              min={0}
              step={1}
              value={aumentoReceita}
              onChange={(e) => setAumentoReceita(Number(e.target.value) || 0)}
              className="h-8 text-xs"
            />
          </div>
        </div>

        <Button
          variant={scenario === 'current' ? "outline" : "default"}
          onClick={() => setScenario(prev => prev === 'current' ? 'optimized' : 'current')}
          className="w-full h-9 text-[10px] font-black uppercase tracking-widest border-primary/30"
          disabled={isLoading}
        >
          {scenario === 'current' ? 'Aplicar premissas estimadas' : 'Voltar ao realizado'}
        </Button>
      </CardContent>
    </Card>
  );
}
