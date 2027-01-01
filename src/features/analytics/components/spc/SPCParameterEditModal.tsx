import { useState, useId } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { SPCParameter } from '@/features/analytics/hooks/useSPC';

export interface SPCParameterEditValues {
  name: string;
  unit: string;
  target_value: number;
  upper_spec_limit: number;
  lower_spec_limit: number;
  sample_size: number;
  frequency_minutes: number;
  is_active: boolean;
}

interface SPCParameterEditModalProps {
  parameter: SPCParameter | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (id: string, values: SPCParameterEditValues) => void;
  isPending: boolean;
}

// A.9.9/A.9.50: corretor dos limites de um parametro ja criado e inativacao
// sem apagar o historico (o parametro continua no grafico, so deixa de pedir
// nova amostra).
export function SPCParameterEditModal({ parameter, onOpenChange, onSubmit, isPending }: SPCParameterEditModalProps) {
  const campoUid = useId();
  // O estado nasce do parâmetro no momento em que o modal abre (o componente é
  // remontado via `key` pelo pai), então não há cópia desatualizada na tela.
  const [form, setForm] = useState<SPCParameterEditValues>({
    name: parameter?.name ?? '',
    unit: parameter?.unit ?? '',
    target_value: parameter?.target_value ?? 0,
    upper_spec_limit: parameter?.upper_spec_limit ?? 0,
    lower_spec_limit: parameter?.lower_spec_limit ?? 0,
    sample_size: parameter?.sample_size ?? 5,
    frequency_minutes: parameter?.frequency_minutes ?? 60,
    is_active: parameter?.is_active ?? true,
  });

  const campo = (key: keyof SPCParameterEditValues, value: string | number | boolean) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  return (
    <Dialog open={parameter !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar Parâmetro de Controle</DialogTitle>
          <DialogDescription>
            Corrija os limites ou inative o parâmetro. As medições já registradas são preservadas.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-1`}>Nome *</Label>
              <Input id={`${campoUid}-1`} value={form.name} onChange={(e) => campo('name', e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-2`}>Unidade</Label>
              <Input id={`${campoUid}-2`} value={form.unit} onChange={(e) => campo('unit', e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-3`}>Valor Alvo *</Label>
              <Input id={`${campoUid}-3`} type="number" step="0.001" value={form.target_value} onChange={(e) => campo('target_value', parseFloat(e.target.value) || 0)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-4`}>LSL *</Label>
              <Input id={`${campoUid}-4`} type="number" step="0.001" value={form.lower_spec_limit} onChange={(e) => campo('lower_spec_limit', parseFloat(e.target.value) || 0)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-5`}>USL *</Label>
              <Input id={`${campoUid}-5`} type="number" step="0.001" value={form.upper_spec_limit} onChange={(e) => campo('upper_spec_limit', parseFloat(e.target.value) || 0)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-6`}>Tamanho Amostra</Label>
              <Input id={`${campoUid}-6`} type="number" value={form.sample_size} onChange={(e) => campo('sample_size', parseInt(e.target.value, 10) || 5)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-7`}>Frequência (min)</Label>
              <Input id={`${campoUid}-7`} type="number" value={form.frequency_minutes} onChange={(e) => campo('frequency_minutes', parseInt(e.target.value, 10) || 60)} />
            </div>
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <Label htmlFor="spc-parametro-ativo" className="text-sm">Parâmetro ativo</Label>
              <p className="text-xs text-muted-foreground">Inativar interrompe a coleta sem perder o histórico.</p>
            </div>
            <Switch id="spc-parametro-ativo" checked={form.is_active} onCheckedChange={(v) => campo('is_active', v)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button
              onClick={() => parameter && onSubmit(parameter.id, form)}
              disabled={isPending || form.name.trim() === ''}
            >
              Salvar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
