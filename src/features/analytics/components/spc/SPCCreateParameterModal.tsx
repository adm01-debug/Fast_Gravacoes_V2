import { useId } from "react";
import { Button, LoadingButton } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const MEASUREMENT_TYPES = [
  { value: 'dimensional', label: 'Dimensional' },
  { value: 'weight', label: 'Peso' },
  { value: 'temperature', label: 'Temperatura' },
  { value: 'pressure', label: 'Pressão' },
  { value: 'visual', label: 'Visual' }
];

interface SPCCreateParameterModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  newParam: {
    name: string; measurement_type: string; unit: string; target_value: number;
    upper_spec_limit: number; lower_spec_limit: number; sample_size: number;
    frequency_minutes: number; product_name: string;
  };
  onParamChange: (updater: (prev: ParamType) => ParamType) => void;
  onSubmit: () => void;
  isPending: boolean;
}

type ParamType = SPCCreateParameterModalProps['newParam'];

export function SPCCreateParameterModal({ open, onOpenChange, newParam, onParamChange, onSubmit, isPending }: SPCCreateParameterModalProps) {
  const campoUid = useId();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Novo Parâmetro de Controle</DialogTitle>
          <DialogDescription>Configure um novo parâmetro para monitoramento SPC</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-1`}>Nome *</Label>
              <Input id={`${campoUid}-1`} value={newParam.name} onChange={(e) => onParamChange((p: ParamType) => ({ ...p, name: e.target.value }))} placeholder="Ex: Diâmetro Externo" />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-2`}>Tipo de Medição</Label>
              <Select value={newParam.measurement_type} onValueChange={(v) => onParamChange((p: ParamType) => ({ ...p, measurement_type: v }))}>
                <SelectTrigger id={`${campoUid}-2`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MEASUREMENT_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-3`}>Valor Alvo *</Label>
              <Input id={`${campoUid}-3`} type="number" step="0.001" value={newParam.target_value} onChange={(e) => onParamChange((p: ParamType) => ({ ...p, target_value: parseFloat(e.target.value) || 0 }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-4`}>LSL *</Label>
              <Input id={`${campoUid}-4`} type="number" step="0.001" value={newParam.lower_spec_limit} onChange={(e) => onParamChange((p: ParamType) => ({ ...p, lower_spec_limit: parseFloat(e.target.value) || 0 }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-5`}>USL *</Label>
              <Input id={`${campoUid}-5`} type="number" step="0.001" value={newParam.upper_spec_limit} onChange={(e) => onParamChange((p: ParamType) => ({ ...p, upper_spec_limit: parseFloat(e.target.value) || 0 }))} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-6`}>Unidade</Label>
              <Input id={`${campoUid}-6`} value={newParam.unit} onChange={(e) => onParamChange((p: ParamType) => ({ ...p, unit: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-7`}>Tamanho Amostra</Label>
              <Input id={`${campoUid}-7`} type="number" value={newParam.sample_size} onChange={(e) => onParamChange((p: ParamType) => ({ ...p, sample_size: parseInt(e.target.value, 10) || 5 }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-8`}>Frequência (min)</Label>
              <Input id={`${campoUid}-8`} type="number" value={newParam.frequency_minutes} onChange={(e) => onParamChange((p: ParamType) => ({ ...p, frequency_minutes: parseInt(e.target.value, 10) || 60 }))} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <LoadingButton onClick={onSubmit} isLoading={isPending} loadingText="Criando parâmetro" disabled={isPending}>Criar</LoadingButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
