import { Skeleton } from '@/components/ui/skeleton';
import {
  describeSheetParams,
  pickSheetParams,
  type SheetProductionParams,
} from '@/hooks/technical-sheets/productionParams';
import { useMachineSettingProfiles, useProductionInks } from '@/hooks/technical-sheets/useProductionLibrary';

interface SheetProductionParamsViewProps {
  sheet: Partial<SheetProductionParams>;
}

/**
 * Parametros estruturados da ficha (RB-081), com tinta e configuracao de
 * maquina resolvidas na biblioteca do Fast. Usado na base de conhecimento e na
 * OS (aba Instrucoes).
 */
export function SheetProductionParamsView({ sheet }: SheetProductionParamsViewProps) {
  const params = pickSheetParams(sheet);
  const precisaTinta = !!params.ink_id;
  const precisaPerfil = !!params.machine_setting_profile_id;
  const inks = useProductionInks(precisaTinta);
  const profiles = useMachineSettingProfiles(precisaPerfil);

  if ((precisaTinta && inks.isLoading) || (precisaPerfil && profiles.isLoading)) {
    return <Skeleton className="h-16 w-full" data-testid="params-loading" />;
  }

  const falhou = Boolean((precisaTinta && inks.error) || (precisaPerfil && profiles.error));
  const linhas = describeSheetParams(params, inks.data ?? [], profiles.data ?? []);

  if (linhas.length === 0) {
    return (
      <p className="text-xs italic text-muted-foreground">
        Nenhum parâmetro estruturado preenchido nesta ficha.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {falhou && (
        <p role="alert" className="text-xs text-destructive">
          Não foi possível ler a biblioteca de tintas/configurações; o nome pode não aparecer.
        </p>
      )}
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {linhas.map((linha) => (
          <div key={linha.label} className="p-2 rounded bg-background border border-border/30">
            <dt className="text-[10px] font-bold uppercase text-muted-foreground">{linha.label}</dt>
            <dd className="text-xs font-mono break-words">{linha.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
