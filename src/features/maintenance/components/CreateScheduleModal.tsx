import { useState, useEffect, useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MaintenanceType, MaintenanceSchedule } from '@/features/maintenance/hooks/useTPM';
import { MaintenanceTypesManagerDialog } from './MaintenanceTypesManagerDialog';
import { formatDateOnly, parseDateOnly } from '@/lib/dateUtils';

const scheduleFormSchema = z.object({
  machine_id: z.string().min(1),
  maintenance_type_id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  interval_days: z.number().int().min(1),
  next_due_at: z.string().min(1),
  estimated_duration_minutes: z.number().int().min(5),
});

type ScheduleFormValues = z.infer<typeof scheduleFormSchema>;

const formularioVazio = (machineId?: string): ScheduleFormValues => ({
  machine_id: machineId || '',
  maintenance_type_id: '',
  name: '',
  description: '',
  interval_days: 30,
  next_due_at: formatDateOnly(new Date()),
  estimated_duration_minutes: 60,
});

interface CreateScheduleModalProps {
  machines: { id: string; name: string; code: string }[];
  maintenanceTypes: MaintenanceType[];
  onSubmit: (data: {
    machine_id: string;
    maintenance_type_id: string;
    name: string;
    description?: string;
    interval_days: number;
    next_due_at: string;
    estimated_duration_minutes: number;
  }) => void;
  isSubmitting: boolean;
  initialMachineId?: string;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * Etapa 282: o mesmo modal em modo de edicao. Com um agendamento aqui os
   * campos vem preenchidos e o titulo/botao mudam — reaproveitar e o que o
   * plano pede, em vez de um segundo formulario que sairia do ar com o
   * primeiro.
   */
  schedule?: MaintenanceSchedule | null;
}

export function CreateScheduleModal({
  machines,
  maintenanceTypes,
  onSubmit,
  isSubmitting,
  initialMachineId,
  isOpen: propsOpen,
  onOpenChange: propsOnOpenChange,
  schedule = null,
}: CreateScheduleModalProps) {
  const campoUid = useId();
  const isEditing = schedule !== null;
  const [internalOpen, setInternalOpen] = useState(false);
  const open = propsOpen !== undefined ? propsOpen : internalOpen;
  const setOpen = propsOnOpenChange || setInternalOpen;

  const form = useForm<ScheduleFormValues>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues: formularioVazio(initialMachineId),
  });
  const formData = useWatch({ control: form.control }) as ScheduleFormValues;
  const definir = <K extends keyof ScheduleFormValues>(campo: K, valor: ScheduleFormValues[K]) =>
    form.setValue<keyof ScheduleFormValues>(campo, valor);

  useEffect(() => {
    if (initialMachineId) {
      form.setValue('machine_id', initialMachineId);
    }
  }, [initialMachineId, form]);

  // Em modo de edicao os campos vem do agendamento escolhido na lista.
  useEffect(() => {
    if (!schedule) return;
    form.reset({
      machine_id: schedule.machine_id,
      maintenance_type_id: schedule.maintenance_type_id,
      name: schedule.name,
      description: schedule.description ?? '',
      interval_days: schedule.interval_days,
      next_due_at: formatDateOnly(new Date(schedule.next_due_at)),
      estimated_duration_minutes: schedule.estimated_duration_minutes,
    });
  }, [schedule, form]);

  const gravar = (valores: ScheduleFormValues) => {
    const d = parseDateOnly(valores.next_due_at) ?? new Date();
    d.setHours(23, 59, 59, 999);
    onSubmit({ ...valores, next_due_at: d.toISOString() });
    setOpen(false);
    form.reset(formularioVazio(initialMachineId));
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!propsOpen && (
        <DialogTrigger asChild>
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            Agendar Manutenção
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-title">
            {isEditing ? 'Editar Manutenção Programada' : 'Nova Manutenção Programada'}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Corrija a data, a periodicidade ou a descrição. Adiar para o futuro encerra os alertas de vencimento já gerados para este agendamento.'
              : 'Configure os detalhes para o agendamento de uma nova manutenção preventiva.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(gravar)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-1`}>Máquina *</Label>
            <Select
              value={formData.machine_id}
              onValueChange={(v) => definir('machine_id', v)}
            >
              <SelectTrigger id={`${campoUid}-1`}>
                <SelectValue placeholder="Selecione a máquina" />
              </SelectTrigger>
              <SelectContent>
                {machines.map(machine => (
                  <SelectItem key={machine.id} value={machine.id}>
                    {machine.name} ({machine.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={`${campoUid}-2`}>Tipo de Manutenção *</Label>
              <MaintenanceTypesManagerDialog maintenanceTypes={maintenanceTypes} />
            </div>
            <Select
              value={formData.maintenance_type_id}
              onValueChange={(v) => {
                const type = maintenanceTypes.find(t => t.id === v);
                definir('maintenance_type_id', v);
                definir('interval_days', type?.default_interval_days || 30);
              }}
            >
              <SelectTrigger id={`${campoUid}-2`}>
                <SelectValue placeholder="Selecione o tipo" />
              </SelectTrigger>
              <SelectContent>
                {maintenanceTypes.map(type => (
                  <SelectItem key={type.id} value={type.id}>
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: type.color }}
                      />
                      {type.name}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-3`}>Nome da Manutenção *</Label>
            <Input id={`${campoUid}-3`}
              value={formData.name}
              onChange={(e) => definir('name', e.target.value)}
              placeholder="Ex: Troca de óleo, Calibração mensal..."
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-4`}>Descrição</Label>
            <Textarea id={`${campoUid}-4`}
              value={formData.description}
              onChange={(e) => definir('description', e.target.value)}
              placeholder="Detalhes da manutenção..."
              rows={2}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-5`}>Próxima Data *</Label>
              <Input id={`${campoUid}-5`}
                type="date"
                value={formData.next_due_at}
                onChange={(e) => definir('next_due_at', e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-6`}>Intervalo (dias)</Label>
              <Input id={`${campoUid}-6`}
                type="number"
                value={formData.interval_days}
                onChange={(e) => definir('interval_days', parseInt(e.target.value, 10) || 30)}
                min={1}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-7`}>Duração Estimada (minutos)</Label>
            <Input id={`${campoUid}-7`}
              type="number"
              value={formData.estimated_duration_minutes}
              onChange={(e) => definir('estimated_duration_minutes', parseInt(e.target.value, 10) || 60)}
              min={5}
            />
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !formData.machine_id || !formData.maintenance_type_id || !formData.name}
            >
              {isSubmitting ? 'Salvando...' : isEditing ? 'Salvar' : 'Agendar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
