import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Coins } from 'lucide-react';
import { useBusinessConfig } from '@/features/admin';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';
import { formatarMoeda } from "@/lib/format";
import { formatarNumero } from '@/lib/format';
import { erroDeLimite, precoPorPecaSchema } from '@/lib/settingsLimits.schema';

const PADRAO = 2.5;

/**
 * A.9.81: o preço por peça que alimenta `estimatedRevenue` dos KPIs existia
 * em `business_config.price_per_piece`, mas não havia nenhuma tela para
 * alterá-lo. Aqui o gestor edita o valor e o histórico de mudanças fica no
 * `audit_log` (trigger em business_config), com autor e data.
 */
export function PricePerPieceCard() {
  const { getConfig, updateConfig, isUpdating } = useBusinessConfig();
  const salvo = (() => {
    const n = Number(getConfig('price_per_piece', PADRAO));
    return Number.isFinite(n) && n > 0 ? n : PADRAO;
  })();
  const [editado, setEditado] = useState<string | null>(null);
  const valor = editado ?? formatarNumero(salvo, 2);

  const salvar = async () => {
    const numero = Number(valor.replace(',', '.'));
    const erro = erroDeLimite(precoPorPecaSchema, numero);
    if (erro) {
      toast.error('Valor inválido', { description: erro });
      return;
    }
    if (Math.abs(numero - salvo) < 0.0001) {
      toast('Nada mudou', { description: 'O preço já é esse.' });
      return;
    }
    try {
      await updateConfig({ key: 'price_per_piece', value: numero });
      setEditado(null);
      toast('Preço por peça atualizado', { description: 'Receita estimada dos KPIs recalculada.' });
    } catch (erro) {
      showErrorToast(erro, 'Não foi possível salvar o preço por peça');
    }
  };

  return (
    <Card className="glass-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Coins className="h-5 w-5 text-primary" />
          Preço por peça
        </CardTitle>
        <CardDescription>Base da receita estimada exibida nos KPIs e no gêmeo digital</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="price-per-piece" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Valor em R$ por peça produzida
          </Label>
          <div className="flex gap-2">
            <Input
              id="price-per-piece"
              inputMode="decimal"
              maxLength={12}
              value={valor}
              onChange={(e) => setEditado(e.target.value)}
              className="max-w-[160px] font-mono"
            />
            <Button onClick={salvar} disabled={isUpdating}>
              {isUpdating ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Vigente: {formatarMoeda(salvo)}. Cada alteração fica registrada na Trilha de Auditoria com autor e data.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
