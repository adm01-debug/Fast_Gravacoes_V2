import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import {
  firstIssue,
  inkLabel,
  pickSheetParams,
  sheetParamsSchema,
  SQUEEGEE_EDGE_LABELS,
  SQUEEGEE_EDGES,
  SQUEEGEE_TYPE_LABELS,
  SQUEEGEE_TYPES,
  type SheetProductionParams,
} from '@/hooks/technical-sheets/productionParams';
import {
  useMachineSettingProfiles,
  useProductionInks,
  useSaveSheetProductionParams,
} from '@/hooks/technical-sheets/useProductionLibrary';

const NENHUM = '__nenhum__';

type Form = Record<keyof SheetProductionParams, string>;

const paraForm = (params: SheetProductionParams): Form =>
  Object.fromEntries(
    Object.entries(params).map(([k, v]) => [k, v === null || v === undefined ? '' : String(v)]),
  ) as Form;

interface SheetProductionParamsDialogProps {
  sheetId: string;
  techniqueId: string;
  sheet: Partial<SheetProductionParams>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Edicao dos parametros estruturados da ficha (RB-081). So coordenador abre. */
export function SheetProductionParamsDialog({
  sheetId,
  techniqueId,
  sheet,
  open,
  onOpenChange,
}: SheetProductionParamsDialogProps) {
  const [form, setForm] = useState<Form>(() => paraForm(pickSheetParams(sheet)));
  const [erro, setErro] = useState<string | null>(null);
  const inks = useProductionInks(open);
  const profiles = useMachineSettingProfiles(open);
  const salvar = useSaveSheetProductionParams();

  // Tinta/configuracao desativada continua aparecendo se for a que a ficha usa.
  const tintas = (inks.data ?? []).filter((i) => i.is_active || i.id === form.ink_id);
  const perfis = (profiles.data ?? []).filter(
    (p) => p.technique_id === techniqueId && (p.is_active || p.id === form.machine_setting_profile_id),
  );

  const set = (campo: keyof Form) => (valor: string) =>
    setForm((f) => ({ ...f, [campo]: valor === NENHUM ? '' : valor }));
  const campoTexto = (campo: keyof Form) => ({
    value: form[campo],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(campo)(e.target.value),
  });

  const handleSalvar = async () => {
    const parsed = sheetParamsSchema.safeParse(form);
    if (!parsed.success) {
      setErro(firstIssue(parsed.error));
      return;
    }
    setErro(null);
    try {
      await salvar.mutateAsync({ sheetId, params: parsed.data as SheetProductionParams });
      onOpenChange(false);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao gravar.');
    }
  };

  const numero = (campo: keyof Form, label: string, extra?: { step?: string; placeholder?: string }) => (
    <div className="space-y-1">
      <Label htmlFor={`p-${campo}`}>{label}</Label>
      <Input id={`p-${campo}`} inputMode="decimal" {...extra} {...campoTexto(campo)} />
    </div>
  );

  const lista = (
    campo: keyof Form,
    label: string,
    opcoes: Array<{ value: string; label: string }>,
  ) => (
    <div className="space-y-1">
      <Label htmlFor={`p-${campo}`}>{label}</Label>
      <Select value={form[campo] || NENHUM} onValueChange={set(campo)}>
        <SelectTrigger id={`p-${campo}`} aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NENHUM}>—</SelectItem>
          {opcoes.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Parâmetros de produção</DialogTitle>
          <DialogDescription>
            Ficha por produto × técnica. Tinta e configuração de máquina vêm da biblioteca do Fast.
          </DialogDescription>
        </DialogHeader>

        {Boolean(inks.error || profiles.error) && (
          <p role="alert" className="text-sm text-destructive">
            Não foi possível ler a biblioteca de tintas/configurações.
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="p-gifts_product_id">Produto no Promo Gifts (código)</Label>
            <Input
              id="p-gifts_product_id"
              placeholder="Vazio = ficha-mãe da categoria"
              {...campoTexto('gifts_product_id')}
            />
          </div>

          <div className="sm:col-span-2">
            {lista(
              'ink_id',
              'Tinta (biblioteca)',
              tintas.map((i) => ({ value: i.id, label: `${inkLabel(i)}${i.is_active ? '' : ' (desativada)'}` })),
            )}
          </div>

          <div className="space-y-1">
            <Label htmlFor="p-screen_size">Tela — tamanho (cm)</Label>
            <Input id="p-screen_size" placeholder="20x30" {...campoTexto('screen_size')} />
          </div>
          {numero('screen_mesh_count', 'Tela — fios', { placeholder: '55' })}

          {lista(
            'squeegee_type',
            'Rodo — tipo',
            SQUEEGEE_TYPES.map((t) => ({ value: t, label: SQUEEGEE_TYPE_LABELS[t] })),
          )}
          {numero('squeegee_length_cm', 'Rodo — tamanho (cm)', { placeholder: '15' })}
          {numero('squeegee_shore', 'Rodo — dureza (Shore A)', { placeholder: '70' })}
          {lista(
            'squeegee_edge',
            'Rodo — acabamento',
            SQUEEGEE_EDGES.map((t) => ({ value: t, label: SQUEEGEE_EDGE_LABELS[t] })),
          )}

          {numero('coats', 'Demãos', { placeholder: '1' })}
          {numero('uv_conveyor_speed_level', 'Esteira UV — velocidade (nível)', { placeholder: '2' })}
          {numero('uv_conveyor_temperature_c', 'Esteira UV — temperatura (°C)', { placeholder: '60' })}
          {numero('flash_cure_temperature_c', 'Flash cure — temperatura (°C)', { placeholder: '50' })}

          <div className="sm:col-span-2">
            {lista(
              'machine_setting_profile_id',
              'Configuração da máquina (laser)',
              perfis.map((p) => ({ value: p.id, label: `${p.name}${p.is_active ? '' : ' (desativada)'}` })),
            )}
            {perfis.length === 0 && !profiles.isLoading && (
              <p className="text-[11px] text-muted-foreground mt-1">
                Nenhuma configuração cadastrada para esta técnica na biblioteca.
              </p>
            )}
          </div>
        </div>

        {erro && (
          <p role="alert" className="text-sm text-destructive">
            {erro}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSalvar} disabled={salvar.isPending}>
            {salvar.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
            Salvar parâmetros
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
