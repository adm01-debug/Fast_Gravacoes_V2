import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Hand } from 'lucide-react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useGestoVoltarPreferencia } from '@/hooks/useGestoVoltarPreferencia';
import { salvarPreferenciaGestoVoltar } from '@/lib/preferencia-gesto-voltar';

/**
 * A.18b.7: o gesto de voltar arrastando da borda esquerda existia e nao tinha
 * como desligar. Aqui ele vira escolha do dispositivo (ligado por padrao).
 */
export function GestoVoltarSettings() {
  const ativo = useGestoVoltarPreferencia();
  const telaDeToque = useMediaQuery('(pointer: coarse)');

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Hand className="size-5 text-primary" aria-hidden />
          Voltar com gesto
        </CardTitle>
        <CardDescription>
          Arrastar da borda esquerda da tela para a direita volta para a pagina anterior. A
          preferencia fica salva neste dispositivo.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between rounded-lg border border-border p-4">
          <div className="space-y-0.5">
            <Label htmlFor="gesto-voltar" className="text-base">
              Gesto de voltar ativo
            </Label>
            <p className="text-sm text-muted-foreground">
              Desative se voce volta de pagina sem querer ao rolar a tela.
            </p>
          </div>
          <Switch
            id="gesto-voltar"
            checked={ativo}
            onCheckedChange={(valor) => salvarPreferenciaGestoVoltar(valor)}
          />
        </div>

        {!telaDeToque && (
          <p className="rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
            Este dispositivo usa mouse ou teclado. O gesto so acontece em tela de toque, mas a
            preferencia vale quando a mesma conta abrir o sistema no celular.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export default GestoVoltarSettings;
