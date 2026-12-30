import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { Database } from '@/integrations/supabase/types';
import { useAuth } from '@/features/auth';
import { Globe, Truck, Package, TrendingDown, AlertTriangle } from 'lucide-react';

type InventoryItemRow = Database['public']['Tables']['inventory_items']['Row'];

const FORMATO_DIAS = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export function SupplyChainPanel() {
  const { user } = useAuth();

  const { data: items = [], isLoading, isError } = useQuery({
    queryKey: ['supply-chain-critical-items'],
    queryFn: async (): Promise<InventoryItemRow[]> => {
      // Ordena pela cobertura que a funcao calculate-inventory-intelligence
      // grava em `days_of_supply` (consumo medio de 30 dias). Antes o painel
      // listava os 3 menores estoques, o que nao diz nada sobre urgencia:
      // 100 unidades de um item que consome 50/dia acabam em 2 dias.
      const { data, error } = await supabase
        .from('inventory_items')
        .select('*')
        .eq('is_active', true)
        .order('days_of_supply', { ascending: true, nullsFirst: false })
        .order('current_stock', { ascending: true })
        .limit(3);

      if (error) throw error;
      return data || [];
    },
    enabled: Boolean(user?.id),
  });

  const linhas = useMemo(
    () =>
      items.map((item) => {
        const semConsumo = item.days_of_supply === null || item.days_of_supply === undefined;
        const abaixoDoMinimo = item.current_stock < item.min_stock_level;
        return {
          id: item.id,
          name: item.name,
          stock: item.current_stock,
          unit: item.unit,
          location: item.location || '—',
          daysOfSupply: item.days_of_supply,
          semConsumo,
          abaixoDoMinimo,
          urgente: abaixoDoMinimo || (!semConsumo && (item.days_of_supply as number) <= 7),
        };
      }),
    [items],
  );

  // Cobertura media so dos itens que tem consumo medido. Sem nenhum item
  // medido nao existe percentual — mostrar "98%" era o numero fixo antigo.
  const cobertura = useMemo(() => {
    const medidos = linhas.filter((l) => !l.semConsumo);
    if (medidos.length === 0) return null;
    const soma = medidos.reduce((acc, l) => acc + (l.daysOfSupply as number), 0);
    return Math.round(soma / medidos.length);
  }, [linhas]);

  const semConsumoMedido = linhas.length > 0 && linhas.every((l) => l.semConsumo);

  return (
    <Card className="glass-card border-primary/20 bg-primary/5 overflow-hidden">
      <CardHeader className="py-3 border-b border-primary/20 bg-primary/10">
        <CardTitle className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-2">
          <Globe className="h-4 w-4 animate-spin-slow" />
          Cobertura de Estoque por Consumo
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="divide-y divide-primary/10">
          {isLoading ? (
            <div className="p-4 text-center text-[10px] text-muted-foreground animate-pulse font-bold uppercase">
              Lendo estoque e consumo...
            </div>
          ) : isError ? (
            <div className="p-4 text-center text-[10px] text-destructive font-bold uppercase">
              Não foi possível ler o estoque agora
            </div>
          ) : linhas.length === 0 ? (
            <div className="p-4 text-center text-[10px] text-muted-foreground font-bold uppercase">
              Nenhum item de estoque ativo cadastrado
            </div>
          ) : linhas.map((linha) => (
            <div key={linha.id} className="p-3 flex items-start gap-3 hover:bg-primary/5 transition-colors">
              <div className={`mt-1 p-1.5 rounded-lg border text-primary ${linha.urgente ? 'bg-warning/10 border-warning/30' : 'bg-background border-primary/10'}`}>
                <Truck className={`h-3 w-3 ${linha.urgente ? 'animate-bounce' : ''}`} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-[10px] font-black uppercase truncate">{linha.name}</span>
                  <Badge variant={linha.urgente ? 'destructive' : 'outline'} className="text-[11px] h-4 py-0 border-primary/30">
                    {linha.semConsumo
                      ? 'SEM CONSUMO MEDIDO'
                      : `COBERTURA: ${FORMATO_DIAS.format(linha.daysOfSupply as number)} DIAS`}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1 font-bold">
                    <Package className="h-2.5 w-2.5" /> {linha.stock} {linha.unit}
                  </span>
                  <span className="truncate">{linha.location}</span>
                  {linha.abaixoDoMinimo && (
                    <span className="flex items-center gap-1 text-warning font-black">
                      <AlertTriangle className="h-2.5 w-2.5" /> ABAIXO DO MÍNIMO
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="p-3 bg-success/10 border-t border-primary/10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-success animate-ping" />
              <span className="text-[11px] font-black text-success uppercase">
                {cobertura === null
                  ? 'Cobertura indisponível: nenhum consumo medido'
                  : `Cobertura média dos itens listados: ${cobertura} dias`}
              </span>
            </div>
            <span className="text-[11px] font-bold text-muted-foreground">
              <TrendingDown className="h-3 w-3 inline mr-1" />
              {semConsumoMedido
                ? 'Consumo de 30 dias não calculado'
                : 'Consumo médio dos últimos 30 dias'}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
