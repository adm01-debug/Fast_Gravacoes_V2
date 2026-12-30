import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { SlidersHorizontal, Save } from 'lucide-react';
import { toast } from 'sonner';
// Import por caminho direto: `@/features/admin` nao exporta este componente.
import { useBusinessConfig, type BusinessConfigValue } from '@/features/admin/hooks/useBusinessConfig';
import { useRBAC } from '@/features/auth';

interface NumericParam {
  key: string;
  label: string;
  /** Mesmo default usado por quem le a chave, para a tela nao inventar outro. */
  fallback: number;
  min: number;
  max: number;
  step: number;
  unidade: string;
}

/**
 * Os defaults repetem os de quem consome cada chave: `buffer_size`
 * (useAutoBufferPromotion.ts:20), os cinco limites de OEE
 * (useOEEAlerts.ts:99-112) e `price_per_piece` (useKPIs.ts:176).
 */
const PARAMETROS_NUMERICOS: NumericParam[] = [
  { key: 'buffer_size', label: 'Buffer mínimo por técnica', fallback: 3, min: 0, max: 50, step: 1, unidade: 'OS' },
  { key: 'oee_threshold_warning', label: 'OEE — atenção', fallback: 65, min: 0, max: 100, step: 1, unidade: '%' },
  { key: 'oee_threshold_critical', label: 'OEE — crítico', fallback: 50, min: 0, max: 100, step: 1, unidade: '%' },
  { key: 'availability_threshold_warning', label: 'Disponibilidade — atenção', fallback: 70, min: 0, max: 100, step: 1, unidade: '%' },
  { key: 'performance_threshold_warning', label: 'Performance — atenção', fallback: 75, min: 0, max: 100, step: 1, unidade: '%' },
  { key: 'speed_threshold_warning', label: 'Velocidade — atenção', fallback: 80, min: 0, max: 100, step: 1, unidade: '%' },
  { key: 'quality_threshold_warning', label: 'Qualidade — atenção', fallback: 95, min: 0, max: 100, step: 1, unidade: '%' },
  { key: 'price_per_piece', label: 'Preço por peça', fallback: 2.5, min: 0.01, max: 100000, step: 0.01, unidade: 'R$' },
];

const JORNADA_PADRAO = { start: '07:00', end: '18:00' };
const HORA_VALIDA = /^([01]\d|2[0-3]):([0-5]\d)$/;

type OperatingHours = { start?: string; end?: string } & Record<string, BusinessConfigValue>;

/**
 * Parâmetros de negócio que o sistema inteiro lê de `business_config` e que
 * até aqui só tinham tela para a meta de OEE. Gravação real na tabela (vale
 * para todos os usuários), não em localStorage.
 */
export function BusinessConfigCard() {
  const { configs, getConfig, updateConfig, isLoading, isUpdating, error } = useBusinessConfig();
  const { isManager } = useRBAC();
  // Rascunho por campo: vazio = campo intocado, que usa o valor do banco.
  const [rascunho, setRascunho] = useState<Record<string, string>>({});

  const jornadaAtual = useMemo(() => {
    const bruto = getConfig<OperatingHours>('operating_hours', JORNADA_PADRAO as OperatingHours);
    const obj = bruto && typeof bruto === 'object' && !Array.isArray(bruto) ? bruto : ({} as OperatingHours);
    return {
      start: typeof obj.start === 'string' && HORA_VALIDA.test(obj.start) ? obj.start : JORNADA_PADRAO.start,
      end: typeof obj.end === 'string' && HORA_VALIDA.test(obj.end) ? obj.end : JORNADA_PADRAO.end,
      resto: obj,
    };
  }, [getConfig]);

  const valorAtual = (p: NumericParam) => {
    const n = Number(getConfig(p.key, p.fallback));
    return Number.isFinite(n) ? n : p.fallback;
  };

  const valorExibido = (chave: string, atual: string) =>
    rascunho[chave] !== undefined ? rascunho[chave] : atual;

  const aoDigitar = (chave: string, valor: string) =>
    setRascunho(anterior => ({ ...anterior, [chave]: valor }));

  const handleSalvar = async () => {
    const pendentes: { key: string; value: BusinessConfigValue }[] = [];

    for (const p of PARAMETROS_NUMERICOS) {
      const bruto = rascunho[p.key];
      if (bruto === undefined) continue;
      const n = Number(bruto);
      if (bruto.trim() === '' || !Number.isFinite(n) || n < p.min || n > p.max) {
        toast.error(`${p.label}: informe um número entre ${p.min} e ${p.max}.`);
        return;
      }
      if (n !== valorAtual(p)) pendentes.push({ key: p.key, value: n });
    }

    const inicio = valorExibido('operating_hours_start', jornadaAtual.start);
    const fim = valorExibido('operating_hours_end', jornadaAtual.end);
    if (!HORA_VALIDA.test(inicio) || !HORA_VALIDA.test(fim)) {
      toast.error('Jornada: informe horários no formato HH:MM.');
      return;
    }
    if (inicio >= fim) {
      toast.error('Jornada: o fim precisa ser depois do início.');
      return;
    }
    if (inicio !== jornadaAtual.start || fim !== jornadaAtual.end) {
      // Mescla no objeto existente para nao apagar `extended_end`.
      pendentes.push({
        key: 'operating_hours',
        value: { ...jornadaAtual.resto, start: inicio, end: fim } as BusinessConfigValue,
      });
    }

    if (pendentes.length === 0) {
      toast.info('Nenhum parâmetro foi alterado.');
      return;
    }

    try {
      for (const p of pendentes) {
        await updateConfig(p);
      }
      setRascunho({});
    } catch {
      // `updateConfig` ja mostra o erro; o rascunho fica para nova tentativa.
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4" /> Parâmetros de negócio
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-2/3" />
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4" /> Parâmetros de negócio
          </CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            variant="error"
            title="Não foi possível carregar os parâmetros"
            description="A leitura das configurações falhou, então os valores abaixo não representam o que está no banco. Nada foi alterado: recarregue a página para tentar de novo."
          />
        </CardContent>
      </Card>
    );
  }

  const somenteLeitura = !isManager || isUpdating;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4" /> Parâmetros de negócio
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Valem para todos os usuários: alimentam o buffer automático, os alertas de OEE e a receita estimada.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {!isManager && (
          <p className="text-xs text-amber-500" role="status">
            Somente gestores podem alterar estes parâmetros. Os valores abaixo são os que estão em uso.
          </p>
        )}

        {configs.length === 0 && (
          <p className="text-xs text-muted-foreground" role="status">
            Nenhum parâmetro gravado ainda — os valores abaixo são os padrões do código e serão criados no primeiro salvamento.
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {PARAMETROS_NUMERICOS.map(p => (
            <div key={p.key} className="space-y-1">
              <Label htmlFor={`business-config-${p.key}`} className="text-xs text-muted-foreground">
                {p.label} ({p.unidade})
              </Label>
              <Input
                id={`business-config-${p.key}`}
                type="number"
                inputMode="decimal"
                min={p.min}
                max={p.max}
                step={p.step}
                disabled={somenteLeitura}
                value={valorExibido(p.key, String(valorAtual(p)))}
                onChange={e => aoDigitar(p.key, e.target.value)}
              />
            </div>
          ))}

          <div className="space-y-1">
            <Label htmlFor="business-config-jornada-inicio" className="text-xs text-muted-foreground">
              Jornada — início
            </Label>
            <Input
              id="business-config-jornada-inicio"
              type="time"
              disabled={somenteLeitura}
              value={valorExibido('operating_hours_start', jornadaAtual.start)}
              onChange={e => aoDigitar('operating_hours_start', e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="business-config-jornada-fim" className="text-xs text-muted-foreground">
              Jornada — fim
            </Label>
            <Input
              id="business-config-jornada-fim"
              type="time"
              disabled={somenteLeitura}
              value={valorExibido('operating_hours_end', jornadaAtual.end)}
              onChange={e => aoDigitar('operating_hours_end', e.target.value)}
            />
          </div>
        </div>

        {isManager && (
          <div className="flex justify-end">
            <Button size="sm" onClick={handleSalvar} disabled={isUpdating}>
              <Save className="h-4 w-4 mr-2" />
              {isUpdating ? 'Salvando...' : 'Salvar parâmetros'}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
