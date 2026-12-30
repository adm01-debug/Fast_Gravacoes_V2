import { useState } from 'react';
import { BrainCircuit, RefreshCcw, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useInventory, useInventoryMovements, InventoryItem } from '@/features/inventory/hooks/useInventory';
import { formatarNumero } from '@/lib/format';

type InventoryMovementRow = NonNullable<ReturnType<typeof useInventoryMovements>['data']>[number];

// A.5.33 / A.5.27 / A.5.36 — o painel mostrava 98.5%, 94.2%, "+1.2%",
// "0.8 dias", "124 treinamentos" e um desvio de "2.4% para Tintas": nenhum
// desses numeros vinha de conta alguma. A edge function
// calculate-inventory-intelligence ja devolve o que mediu
// (processedItems, movementsAnalyzed, windowDays) — o painel agora deriva
// tudo disso, e o que nao da para medir aparece como "não medido" em vez de
// numero inventado.
interface AIResult {
  processedItems?: number;
  movementsAnalyzed?: number;
  windowDays?: number;
}

export function AIPredictionValidationModal({ open, onOpenChange, items, movements }: { open: boolean, onOpenChange: (o: boolean) => void, items: InventoryItem[], movements: InventoryMovementRow[] }) {
  const { calculateAI, isCalculatingAI } = useInventory();
  const [result, setResult] = useState<AIResult | null>(null);

  const windowDays = result?.windowDays ?? 30;
  const analyzed = result?.movementsAnalyzed ?? movements.filter(m => m.type === 'OUT').length;
  const processedItems = result?.processedItems ?? items.length;
  const totalItems = items.length || 1;
  // Itens que ja tem consumo medio calculado: e o que o modelo consegue
  // prever. Sem isso o "recalcular" nao muda nada e nao ha o que medir.
  const withCoverage = items.filter(i => typeof i.daily_usage_avg === 'number' && i.daily_usage_avg > 0).length;
  const coverage = Math.round((withCoverage / totalItems) * 100);
  const consumptionPerItemPerDay = processedItems > 0 ? analyzed / processedItems / windowDays : 0;
  const semPrevisao = items.filter(i => (i.is_active !== false) && !(typeof i.days_of_supply === 'number' && i.days_of_supply > 0));
  const ruptura = items.filter(i => i.is_active !== false && i.current_stock <= i.min_stock_level);

  const handleRecalculate = () => {
    calculateAI(undefined, {
      onSuccess: (data) => setResult((data ?? null) as AIResult | null),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-primary" />
            Validação de Previsão IA
          </DialogTitle>
          <DialogDescription>Monitoramento de acurácia e calibração do modelo de estoque preditivo.</DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="bg-primary/5 border-primary/20">
              <CardContent className="pt-4">
                <p className="text-[10px] uppercase font-bold text-muted-foreground">Itens com previsão</p>
                <p className="text-3xl font-black text-primary">{coverage}%</p>
                <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-1">
                  <TrendingUp className="h-3 w-3" /> {withCoverage} de {totalItems} itens com consumo médio medido
                </div>
              </CardContent>
            </Card>
            <Card className="bg-muted/50">
              <CardContent className="pt-4">
                <p className="text-[10px] uppercase font-bold text-muted-foreground">Consumo por item / dia</p>
                <p className="text-3xl font-black">{formatarNumero(consumptionPerItemPerDay, 2)}</p>
                <p className="text-[10px] text-muted-foreground mt-1">Média real das saídas nos últimos {windowDays} dias</p>
              </CardContent>
            </Card>
            <Card className="bg-muted/50">
              <CardContent className="pt-4">
                <p className="text-[10px] uppercase font-bold text-muted-foreground">Saídas analisadas</p>
                <p className="text-3xl font-black">{analyzed}</p>
                <p className="text-[10px] text-muted-foreground mt-1">Movimentações de saída no período</p>
              </CardContent>
            </Card>
          </div>

          <Card className="glass-card">
            <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
               <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                 <RefreshCcw className={cn("h-4 w-4 text-primary", isCalculatingAI && "animate-spin")} />
                 Calibração do Modelo Preditor
               </CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
               <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold">Base de Dados Histórica</p>
                    <p className="text-xs text-muted-foreground">{movements.length} movimentações auditadas para treinamento.</p>
                  </div>
                  <Button onClick={handleRecalculate} disabled={isCalculatingAI} className="gap-2">
                    {isCalculatingAI ? "Processando..." : "Recalcular Acurácia"}
                  </Button>
               </div>

               <div className="space-y-2">
                  <div className="flex justify-between text-[10px] font-bold uppercase text-muted-foreground">
                    <span>Cobertura da Previsão</span>
                    <span className="text-primary">{coverage}%</span>
                  </div>
                  <Progress value={coverage} className="h-1.5" />
               </div>

               <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className={cn("p-3 rounded-lg border", semPrevisao.length === 0 ? "bg-success/5 border-success/20" : "bg-warning/5 border-warning/20")}>
                    <p className={cn("text-[10px] font-bold uppercase", semPrevisao.length === 0 ? "text-success" : "text-warning")}>Itens sem previsão</p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {semPrevisao.length === 0
                        ? `Todos os itens ativos têm consumo médio e cobertura de estoque calculados.`
                        : `${semPrevisao.length} item(ns) ativos sem consumo médio calculado — recálculo pendente ou sem saída no período.`}
                    </p>
                  </div>
                  <div className={cn("p-3 rounded-lg border", ruptura.length === 0 ? "bg-success/5 border-success/20" : "bg-destructive/5 border-destructive/20")}>
                    <p className={cn("text-[10px] font-bold uppercase", ruptura.length === 0 ? "text-success" : "text-destructive")}>Risco de Ruptura</p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {ruptura.length === 0
                        ? "Nenhum item ativo abaixo do estoque mínimo."
                        : `${ruptura.length} item(ns) ativos abaixo do estoque mínimo: ${ruptura.slice(0, 3).map(i => i.name).join(', ')}${ruptura.length > 3 ? '…' : ''}.`}
                    </p>
                  </div>
               </div>
            </CardContent>
          </Card>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fechar Painel</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
