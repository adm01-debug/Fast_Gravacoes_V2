import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { Database } from '@/integrations/supabase/types';
import { useAuth } from '@/features/auth';
import { Globe, Truck, Package, Clock, AlertTriangle, MapPin } from 'lucide-react';

type InventoryItemRow = Database['public']['Tables']['inventory_items']['Row'];
type ItemCritico = Pick<
  InventoryItemRow,
  'id' | 'name' | 'current_stock' | 'min_stock_level' | 'unit' | 'location' | 'days_of_supply' | 'is_active'
>;

const FORMATO_DIAS = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
// Cobertura (days_of_supply, consumo médio de 30 dias) igual ou abaixo disso
// também conta como urgente, mesmo acima do mínimo.
const LIMITE_DIAS_URGENTE = 7;
// O gatilho `tr_calculate_days_of_supply` roda em todo INSERT/UPDATE de
// `inventory_items` e, quando nao ha consumo medido (daily_usage_avg = 0),
// grava 999 por cima do null que a edge function acabou de calcular. Entao 999
// e sentinela de "sem dado", nao tres anos de estoque.
const DIAS_SEM_CONSUMO = 999;

/** Sem consumo medido: nulo (teorico) ou o sentinela que o gatilho grava. */
function semConsumoMedido(dias: number | null | undefined): boolean {
  return dias === null || dias === undefined || dias === DIAS_SEM_CONSUMO;
}

/**
 * Ordena pela urgência real de reposição: primeiro quem está mais abaixo do
 * mínimo (déficit = min_stock_level - current_stock) e, em caso de empate,
 * quem tem menos dias de estoque restantes. Itens sem days_of_supply ficam
 * depois dos que têm o dado.
 */
function compararUrgencia(a: ItemCritico, b: ItemCritico): number {
  const deficitA = a.min_stock_level - a.current_stock;
  const deficitB = b.min_stock_level - b.current_stock;
  if (deficitA !== deficitB) return deficitB - deficitA;

  const diasA = semConsumoMedido(a.days_of_supply) ? Number.POSITIVE_INFINITY : (a.days_of_supply as number);
  const diasB = semConsumoMedido(b.days_of_supply) ? Number.POSITIVE_INFINITY : (b.days_of_supply as number);
  return diasA - diasB;
}

export function SupplyChainPanel() {
  const { user } = useAuth();

  const { data: items = [], isLoading, isError } = useQuery({
    queryKey: ['supply-chain-critical-items'],
    queryFn: async (): Promise<ItemCritico[]> => {
      const { data, error } = await supabase
        .from('inventory_items')
        .select('id, name, current_stock, min_stock_level, unit, location, days_of_supply, is_active');

      if (error) throw error;

      // Item desativado não é reposição pendente (o filtro fica aqui, e não
      // em `.eq`, porque a ordenação por déficit também é feita no cliente).
      return (data || []).filter(item => item.is_active !== false);
    },
    enabled: Boolean(user?.id),
  });

  // O déficit depende de duas colunas, então a ordenação é feita aqui: o
  // PostgREST não ordena por expressão.
  const criticos = useMemo(
    () => [...items].sort(compararUrgencia).slice(0, 3),
    [items]
  );

  const abaixoDoMinimo = useMemo(
    () => items.filter(item => item.current_stock < item.min_stock_level).length,
    [items]
  );

  return (
    <Card className="glass-card border-primary/20 bg-primary/5 overflow-hidden">
      <CardHeader className="py-3 border-b border-primary/20 bg-primary/10">
        <CardTitle className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-2">
          <Globe className="h-4 w-4 animate-spin-slow" />
          Logística: Estoque Crítico
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="divide-y divide-primary/10">
          {isLoading ? (
            <div className="p-4 text-center text-[10px] text-muted-foreground animate-pulse font-bold uppercase">
              Carregando estoque...
            </div>
          ) : isError ? (
            <div
              role="alert"
              className="p-4 flex items-center justify-center gap-2 text-[10px] font-bold uppercase text-destructive"
            >
              <AlertTriangle className="h-3 w-3" />
              Falha ao carregar o estoque — números indisponíveis
            </div>
          ) : criticos.length === 0 ? (
            <div className="p-4 text-center text-[10px] text-muted-foreground font-bold uppercase">
              Nenhum item de estoque cadastrado
            </div>
          ) : criticos.map((item) => {
            const abaixoMinimo = item.current_stock < item.min_stock_level;
            const semConsumo = semConsumoMedido(item.days_of_supply);
            const dias = semConsumo ? null : (item.days_of_supply as number);
            const alerta = abaixoMinimo || (dias !== null && dias <= LIMITE_DIAS_URGENTE);

            return (
              <div key={item.id} className="p-3 flex items-start gap-3 hover:bg-primary/5 transition-colors">
                <div className={`mt-1 p-1.5 rounded-lg border text-primary ${alerta ? 'bg-warning/10 border-warning/30' : 'bg-background border-primary/10'}`}>
                  <Truck className={`h-3 w-3 ${alerta ? 'animate-bounce' : ''}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[10px] font-black uppercase truncate">{item.name}</span>
                    <Badge variant={alerta ? "destructive" : semConsumo ? "secondary" : "outline"} className="text-[11px] h-4 py-0 border-primary/30">
                      {alerta ? 'REPOR' : semConsumo ? 'SEM CONSUMO' : 'ESTOQUE OK'}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap">
                    <span className="flex items-center gap-1 font-bold">
                      <Package className="h-2.5 w-2.5" /> {item.current_stock} {item.unit}
                      <span className="font-normal">(mín. {item.min_stock_level})</span>
                    </span>
                    {dias === null ? (
                      <span className="flex items-center gap-1">
                        <Clock className="h-2.5 w-2.5" /> sem consumo medido
                      </span>
                    ) : dias < 1 ? (
                      // FLOOR no gatilho + coluna integer transformam 0,5 dia em
                      // 0: "0 dias de estoque" parece saldo zerado, quando e
                      // cobertura de menos de um dia.
                      <span className="flex items-center gap-1 font-bold text-warning">
                        <Clock className="h-2.5 w-2.5" /> menos de 1 dia de estoque
                      </span>
                    ) : (
                      <span className={`flex items-center gap-1 font-bold ${alerta ? 'text-warning' : ''}`}>
                        <Clock className="h-2.5 w-2.5" /> {FORMATO_DIAS.format(dias)} dias de estoque
                      </span>
                    )}
                    {item.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-2.5 w-2.5" /> {item.location}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {!isLoading && !isError && items.length > 0 && (
          <div className="p-3 bg-primary/5 border-t border-primary/10">
            <span className="text-[11px] font-black uppercase text-muted-foreground">
              {abaixoDoMinimo} de {items.length} itens abaixo do mínimo
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
