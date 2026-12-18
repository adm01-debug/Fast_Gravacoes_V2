import { useState, useMemo, useId } from 'react';
import { addDays, format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowUpRight, ArrowDownRight, Map, QrCode, Timer, Pencil, Power } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { QRLabelModal } from '@/components/inventory/QRLabelModal';
import { InventoryItem, InventoryMovement } from '@/features/inventory/hooks/useInventory';
import { diasDeCobertura } from '@/features/inventory/utils/diasDeEstoque';

export function InventoryCard({
  item,
  onMovement,
  isSelected,
  onSelect,
  canAdjustStock,
  onEdit,
  onToggleActive,
  canRecordMovement = true,
  activeJobs = [],
}: {
  item: InventoryItem,
  onMovement: (data: Omit<InventoryMovement, 'id' | 'created_at' | 'user_id'>) => Promise<unknown>,
  isSelected: boolean,
  onSelect: (id: string, checked: boolean) => void,
  canAdjustStock: boolean,
  /** Ausente quando o usuario nao pode gerenciar itens: o lapis nao aparece. */
  onEdit?: (item: InventoryItem) => void,
  /**
   * O botao de entrada so existe quando o usuario pode gravar em
   * inventory_movements (policy "Active roles can insert inventory movements"):
   * oferecer para leitor gerava erro de RLS no envio.
   */
  canRecordMovement?: boolean,
  /**
   * Etapa 281: desativa/reativa sem excluir. Ausente quando o usuario nao
   * gerencia o cadastro. Excluir apagaria a referencia do historico de
   * movimentacoes, entao o caminho certo e desativar.
   */
  onToggleActive?: (item: InventoryItem, active: boolean) => void,

  /**
   * OS em producao, para vincular a saida de material ao lote que a consumiu
   * (`inventory_movements.job_id`). Sem isso o movimento nasce orfao e o custo
   * por OS nao fecha.
   */
  activeJobs?: { id: string; order_number: string; client: string | null }[],

}) {
  const campoUid = useId();
  const isLowStock = item.current_stock <= item.min_stock_level;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);
  const [movementType, setMovementType] = useState<'IN' | 'OUT'>('IN');

  const [quantity, setQuantity] = useState('1');
  const [jobId, setJobId] = useState<string>('sem-vinculo');

  const handleRecord = async () => {
      if (movementType === 'OUT' && !canAdjustStock) {
        toast.error('Você não tem permissão para registrar saídas de estoque');
        return;
      }

    // AT.5: quantidade negativa invertia o sentido do movimento (saída virando
    // entrada), e o saldo subia. Zero também não é movimento.
    const quantidade = Number(quantity);
    if (!Number.isFinite(quantidade) || quantidade <= 0) {
      toast.error('Informe uma quantidade maior que zero');
      return;
    }

    if (movementType === 'OUT' && quantidade > item.current_stock) {
      toast.error('Saldo insuficiente para realizar a saída');
      return;
    }

    await onMovement({
      item_id: item.id,
      type: movementType,
      quantity: quantidade,
      reason: movementType === 'IN' ? 'Reposição' : 'Saída para produção',
      from_location: null,
      to_location: null,
      job_id: jobId === 'sem-vinculo' ? null : jobId,

    });
    setIsModalOpen(false);
    setJobId('sem-vinculo');
  };


  // 999 é o sentinela que o gatilho grava quando não há consumo medido: exibi-lo
  // como "999 dias" (em verde) e projetar esgotamento ~2,7 anos à frente era
  // previsão inventada.
  const diasDeEstoque = diasDeCobertura(item.days_of_supply);

  const depletionDate = useMemo(() => {
    if (!diasDeEstoque) return null;
    return addDays(new Date(), diasDeEstoque);
  }, [diasDeEstoque]);

  return (
    <Card className={cn(
      "glass-card hover:border-primary/30 transition-all overflow-hidden hover:shadow-glow-primary group",
      isLowStock && "border-red-500/30",
      // Desativado continua visivel (historico), mas visivelmente fora de linha.
      item.is_active === false && "opacity-60 saturate-50"
    )} data-focus-id={item.id}>

      <CardHeader className="pb-3 border-b border-border/50 bg-muted/20 relative">
        <div className="absolute top-3 left-3 z-10" role="presentation" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <Checkbox
            checked={isSelected}
            onCheckedChange={(checked) => onSelect(item.id, !!checked)}
            aria-label={`Selecionar material ${item.name}`}
            className="h-4 w-4 bg-background data-[state=checked]:bg-primary"
          />
        </div>
        <div className="flex justify-between items-start pl-7">

          <Badge variant="outline" className="text-[11px] uppercase font-black border-primary/20">
            {item.category}
          </Badge>
          <div className="flex gap-1">
            {item.location && (
              <Badge variant="secondary" className="text-[11px] font-black h-5 flex items-center gap-1">
                <Map className="h-2 w-2" /> {item.location}
              </Badge>
            )}
            {isLowStock && (
              <Badge variant="destructive" className="text-[11px] font-black h-5 animate-pulse">ESTOQUE BAIXO</Badge>
            )}
          </div>
        </div>
        <div className="flex justify-between items-center mt-2">
          <CardTitle className="text-lg font-bold group-hover:text-primary transition-colors">{item.name}</CardTitle>
          <div className="flex items-center gap-1">
            {onEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="max-md:h-11 max-md:w-11 text-muted-foreground hover:text-primary"
                aria-label={`Editar ${item.name}`}
                onClick={() => onEdit(item)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            )}
            {onToggleActive && (
              <Button
                variant="ghost"
                size="icon"
                className={`h-8 w-8 ${item.is_active ? 'text-muted-foreground hover:text-destructive' : 'text-muted-foreground hover:text-success'}`}
                aria-label={item.is_active ? `Desativar ${item.name}` : `Reativar ${item.name}`}
                title={item.is_active
                  ? 'Desativar: some das listas de reposi\u00e7\u00e3o e mant\u00e9m o hist\u00f3rico de movimenta\u00e7\u00f5es'
                  : 'Reativar: volta a aparecer nas listas de reposi\u00e7\u00e3o'}
                onClick={() => onToggleActive(item, !item.is_active)}
              >
                <Power className="h-4 w-4" />
              </Button>
            )}
            <Button variant="ghost" size="icon" className="max-md:h-11 max-md:w-11 text-muted-foreground hover:text-primary" aria-label={`Etiqueta de ${item.name}`} onClick={() => setIsQRModalOpen(true)}>
              <QrCode className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground line-clamp-1">{item.specification || 'Sem especificação'}</p>
      </CardHeader>
      <CardContent className="pt-4 space-y-4">
        <div className="flex justify-between items-end">
          <div>
            <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">Saldo Atual</p>
            <p className="text-3xl font-black text-foreground">
              {item.current_stock} <span className="text-sm font-bold text-muted-foreground uppercase">{item.unit}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">Previsão AI</p>
            {diasDeEstoque !== null ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className={cn(
                    "flex items-center gap-1 text-xs font-bold",
                    diasDeEstoque < 7 ? "text-primary" : "text-success"
                  )}>
                    <Timer className="h-3 w-3" />
                    {diasDeEstoque} dias
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p className="text-[10px]">Esgotamento previsto para:</p>
                  <p className="font-bold">{depletionDate ? format(depletionDate, "dd 'de' MMMM", { locale: ptBR }) : '---'}</p>
                </TooltipContent>
              </Tooltip>
            ) : (
              <p className="text-xs font-bold text-muted-foreground">
                {item.days_of_supply === undefined ? 'Calculando...' : 'Sem consumo medido'}
              </p>
            )}
          </div>
        </div>

        <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
          <div
            className={cn(
              "h-full transition-all",
              isLowStock ? "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]" : "bg-primary shadow-glow-primary"
            )}
            style={{ width: `${Math.min(100, (item.current_stock / (item.min_stock_level * 3)) * 100)}%` }}
          />
        </div>

        <div className="flex gap-2">
          <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
            {canRecordMovement && (
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="flex-1 text-xs gap-1.5 hover:bg-success/10 hover:text-success hover:border-success/50" onClick={() => setMovementType('IN')}>
                <ArrowUpRight className="h-3 w-3" /> Entrada
              </Button>
            </DialogTrigger>
            )}
            <DialogContent className="sm:max-w-[425px]">
              <DialogHeader>
                <DialogTitle>Registrar Movimentação: {item.name}</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor={`${campoUid}-1`}>Tipo</Label>
                  <Select value={movementType} onValueChange={(v: 'IN' | 'OUT') => setMovementType(v)}>
                    <SelectTrigger id={`${campoUid}-1`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="IN">Entrada (Reposição)</SelectItem>
                                          {canAdjustStock && (
                                            <SelectItem value="OUT">Saída (Consumo)</SelectItem>
                                          )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`${campoUid}-2`}>Quantidade ({item.unit})</Label>
                  <Input
                    id={`${campoUid}-2`}
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </div>
              </div>
              {movementType === 'OUT' && (
                <div className="space-y-2">
                  <Label htmlFor={`job-${item.id}`}>Lote em produção (opcional)</Label>
                  <Select value={jobId} onValueChange={setJobId}>
                    <SelectTrigger id={`job-${item.id}`}>
                      <SelectValue placeholder="Sem vínculo com OS" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sem-vinculo">Sem vínculo com OS</SelectItem>
                      {activeJobs.map((job) => (
                        <SelectItem key={job.id} value={job.id}>
                          {job.order_number}{job.client ? ` · ${job.client}` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Vincule o material à OS que o consumiu para o custo por lote fechar.
                  </p>
                </div>
              )}
              <Button onClick={handleRecord} className="w-full">Confirmar Movimentação</Button>
            </DialogContent>
          </Dialog>

          {/* Ajuste de estoque exige inventory:adjust (decidido pela pagina).
              A leitura do cartao continua livre: quem nao pode ajustar ainda
              precisa ver o saldo. */}
          {canRecordMovement && (
            <Button variant="outline" size="sm" className="flex-1 text-xs gap-1.5 hover:bg-emerald-500/10 hover:text-emerald-500 hover:border-emerald-500/50" onClick={() => { setMovementType('IN'); setIsModalOpen(true); }}>
              <ArrowUpRight className="h-3 w-3" /> Entrada
            </Button>
          )}
          {canAdjustStock && (
            <Button variant="outline" size="sm" className="flex-1 text-xs gap-1.5 hover:bg-red-500/10 hover:text-red-500 hover:border-red-500/50" onClick={() => { setMovementType('OUT'); setIsModalOpen(true); }}>
              <ArrowDownRight className="h-3 w-3" /> Saída
            </Button>
          )}
        </div>
      </CardContent>

      <QRLabelModal
        open={isQRModalOpen}
        onOpenChange={setIsQRModalOpen}
        item={item}
      />
    </Card>
  );
}

// Extracted to @/components/inventory/QRLabelModal
