import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useDirtyForm } from '@/contexts/DirtyFormContext';
import { machineFormSchema } from '@/features/production/types/machine.schema';
import type { Machine, MachineInput } from '@/features/production/services/machinesService';

type Technique = { id: string; name: string };

// As regras ficam em machineFormSchema (antes estavam duplicadas aqui); este
// só normaliza o que foi digitado antes de aplicá-las.
const dialogSchema = z.object({
  name: z.string().trim().pipe(machineFormSchema.shape.name),
  code: z
    .string()
    .transform((v) => v.trim().toUpperCase())
    .pipe(machineFormSchema.shape.code),
  technique_id: machineFormSchema.shape.technique_id,
  is_active: z.boolean(),
});

type MachineFormValues = z.infer<typeof dialogSchema>;

interface MachineFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Nulo = cadastro novo; preenchido = edição da máquina escolhida. */
  machine: Machine | null;
  techniques: Technique[];
  isSubmitting: boolean;
  onSubmit: (input: MachineInput) => void;
  onDelete?: () => void;
  isDeleting?: boolean;
}

/**
 * A.4.6: formulário de máquina com validação nos mesmos limites que o banco
 * usa (código único e curto, técnica existente). Sem isto o parque só crescia
 * por SQL.
 */
export function MachineFormDialog({
  open,
  onOpenChange,
  machine,
  techniques,
  isSubmitting,
  onSubmit,
  onDelete,
  isDeleting = false,
}: MachineFormDialogProps) {
  const edicao = machine !== null;
  const inicial: MachineFormValues = {
    name: machine?.name ?? '',
    code: machine?.code ?? '',
    technique_id: machine?.technique_id ?? '',
    is_active: machine?.is_active ?? true,
  };
  const form = useForm<MachineFormValues>({ resolver: zodResolver(dialogSchema), defaultValues: inicial });
  const valores = useWatch({ control: form.control }) as MachineFormValues;
  const { errors } = form.formState;
  const definir = <K extends keyof MachineFormValues>(campo: K, valor: MachineFormValues[K]) =>
    form.setValue<keyof MachineFormValues>(campo, valor, { shouldDirty: true });

  // A.18.43: sair da tela com a ficha da maquina meio preenchida descartava o
  // que ja tinha sido digitado, sem aviso. O guard de formulario do sistema
  // passa a valer tambem neste dialogo.
  const descartar = () => form.reset(inicial);
  useDirtyForm(open && form.formState.isDirty, descartar);

  const gravar = (input: MachineFormValues) => onSubmit(input);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{edicao ? 'Editar máquina' : 'Nova máquina'}</DialogTitle>
          <DialogDescription>
            O código identifica a máquina nas OS e no QR Code. A técnica define qual fila de produção ela atende.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(gravar)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="machine-name">Nome</Label>
            <Input
              id="machine-name"
              value={valores.name}
              onChange={(e) => definir('name', e.target.value)}
              placeholder="Ex.: Laser Fibra 3"
              maxLength={80}
              aria-invalid={Boolean(errors.name)}
            />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="machine-code">Código</Label>
            <Input
              id="machine-code"
              value={valores.code}
              onChange={(e) => definir('code', e.target.value.toUpperCase())}
              placeholder="Ex.: LSR-03"
              maxLength={20}
              aria-invalid={Boolean(errors.code)}
            />
            {errors.code && <p className="text-xs text-destructive">{errors.code.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="machine-technique">Técnica</Label>
            <Select value={valores.technique_id} onValueChange={(v) => definir('technique_id', v)}>
              <SelectTrigger id="machine-technique" aria-invalid={Boolean(errors.technique_id)}>
                <SelectValue placeholder="Selecione a técnica" />
              </SelectTrigger>
              <SelectContent>
                {techniques.map((t) => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.technique_id && <p className="text-xs text-destructive">{errors.technique_id.message}</p>}
          </div>

          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <Label htmlFor="machine-active" className="cursor-pointer">Ativa</Label>
              <p className="text-xs text-muted-foreground">Inativa sai da fila de produção e do cálculo de capacidade.</p>
            </div>
            <Switch id="machine-active" checked={valores.is_active} onCheckedChange={(v) => definir('is_active', v)} />
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            {edicao && onDelete ? (
              <Button
                type="button"
                variant="destructive"
                onClick={onDelete}
                disabled={isSubmitting || isDeleting}
              >
                {isDeleting ? 'Removendo...' : 'Remover'}
              </Button>
            ) : <span />}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting || undefined}>
                {isSubmitting ? 'Salvando...' : edicao ? 'Salvar' : 'Cadastrar'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
