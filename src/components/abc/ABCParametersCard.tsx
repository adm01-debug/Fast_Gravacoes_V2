import { Edit2, Save, Settings2, X } from 'lucide-react';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface ABCParametersCardProps {
  /** Horas de producao -> horas de mao de obra (era 1,2 fixo no codigo). */
  laborHoursFactor: number;
  onUpdateFactor: (factor: number) => void;
  /** Ausente quando a pessoa nao pode gerenciar o catalogo ABC. */
  canManage?: boolean;
  isSaving?: boolean;
}

const LIMITE_MINIMO = 0.1;
const LIMITE_MAXIMO = 10;

export function ABCParametersCard({
  laborHoursFactor,
  onUpdateFactor,
  canManage = false,
  isSaving = false,
}: ABCParametersCardProps) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(String(laborHoursFactor));

  const numero = Number.parseFloat(valor.replace(',', '.'));
  const valido = Number.isFinite(numero) && numero >= LIMITE_MINIMO && numero <= LIMITE_MAXIMO;

  const iniciarEdicao = () => {
    setValor(String(laborHoursFactor));
    setEditando(true);
  };

  const salvar = () => {
    if (!valido) return;
    onUpdateFactor(numero);
    setEditando(false);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Settings2 className="h-4 w-4 text-primary" />
          Parametros do custo
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="abc-labor-hours-factor" className="text-sm font-medium">
            Fator de mao de obra
          </Label>
          <p className="text-xs text-muted-foreground">
            Quantas horas de mao de obra cada hora de producao consome. Aplicado ao calcular o custo do job.
          </p>
        </div>

        {editando ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Input
                id="abc-labor-hours-factor"
                type="number"
                step="0.01"
                min={LIMITE_MINIMO}
                max={LIMITE_MAXIMO}
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && valido) salvar();
                  if (e.key === 'Escape') setEditando(false);
                }}
                className="w-28"
                autoFocus
              />
              <span className="text-sm text-muted-foreground">x horas de producao</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={salvar}
                disabled={!valido || isSaving}
                aria-label="Salvar fator de mao de obra"
              >
                <Save className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setEditando(false)}
                aria-label="Cancelar edicao do fator"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {!valido && (
              <p className="text-xs text-destructive">
                Informe um numero entre {LIMITE_MINIMO} e {LIMITE_MAXIMO}.
              </p>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2">
            <div>
              <span className="text-2xl font-bold text-title">
                {laborHoursFactor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="ml-2 text-sm text-muted-foreground">x horas de producao</span>
            </div>
            {canManage && (
              <Button
                size="sm"
                variant="ghost"
                onClick={iniciarEdicao}
                aria-label="Editar fator de mao de obra"
              >
                <Edit2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
