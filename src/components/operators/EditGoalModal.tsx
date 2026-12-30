import { useCallback } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useOperatorGoals, GoalType, GOAL_TYPE_LABELS, OperatorGoal } from '@/features/production';
import { Loader2, Pencil } from 'lucide-react';
import { safeParseFloat } from '@/lib/utils';
import { useDirtyForm } from '@/contexts/DirtyFormContext';
import { editGoalSchema, PERIODO_INVALIDO } from './goalForm.schema';

interface EditGoalModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: OperatorGoal | null;
  operatorName?: string;
}

interface GoalFormState {
  goal_type: GoalType;
  target_value: number;
  period_start: string;
  period_end: string;
}

function toFormState(goal: OperatorGoal): GoalFormState {
  return {
    goal_type: goal.goal_type,
    target_value: goal.target_value,
    period_start: goal.period_start,
    period_end: goal.period_end,
  };
}

// A meta vem de uma lista: quem renderiza precisa passar key={goal?.id} para o
// formulario comecar na meta clicada, e nao na anterior.
export function EditGoalModal({ open, onOpenChange, goal, operatorName }: EditGoalModalProps) {
  const { updateGoal, isUpdating } = useOperatorGoals();
  const form = useForm<GoalFormState>({
    resolver: zodResolver(editGoalSchema),
    defaultValues: goal ? toFormState(goal) : undefined,
  });
  const valores = useWatch({ control: form.control }) as GoalFormState;
  const formData = goal ? valores : null;
  const definir = <K extends keyof GoalFormState>(campo: K, valor: GoalFormState[K]) =>
    form.setValue<keyof GoalFormState>(campo, valor, { shouldDirty: true });

  // A.18.43: meta corrigida pela metade era descartada ao sair da tela.
  const descartar = useCallback(() => {
    if (goal) form.reset(toFormState(goal));
  }, [form, goal]);
  useDirtyForm(open && !!goal && form.formState.isDirty, descartar);

  const gravar = (meta: GoalFormState) => {
    if (!goal) return;

    updateGoal(
      { id: goal.id, ...meta },
      { onSuccess: () => onOpenChange(false) }
    );
  };

  const getValueLabel = (type: GoalType): string =>
    type === 'efficiency' || type === 'loss_rate' ? 'Valor (%)' : 'Valor';

  const isPercent = formData?.goal_type === 'efficiency' || formData?.goal_type === 'loss_rate';
  const periodoInvalido =
    !!formData && (!formData.period_start || !formData.period_end || formData.period_end < formData.period_start);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-5 w-5 text-primary" />
            Editar Meta
          </DialogTitle>
          <DialogDescription>
            {operatorName
              ? `Corrija a meta de desempenho de ${operatorName}`
              : 'Corrija a meta de desempenho do operador'}
          </DialogDescription>
        </DialogHeader>

        {!formData ? (
          <p className="py-4 text-sm text-muted-foreground">Nenhuma meta selecionada.</p>
        ) : (
          <form onSubmit={form.handleSubmit(gravar)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-goal-type">Tipo de Meta</Label>
              <Select
                value={formData.goal_type}
                onValueChange={(value: GoalType) => definir('goal_type', value)}
              >
                <SelectTrigger id="edit-goal-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(GOAL_TYPE_LABELS) as GoalType[]).map(type => (
                    <SelectItem key={type} value={type}>
                      {GOAL_TYPE_LABELS[type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-goal-target">{getValueLabel(formData.goal_type)}</Label>
              <Input
                id="edit-goal-target"
                type="number"
                step={isPercent ? '0.1' : '1'}
                min="0"
                max={isPercent ? '100' : undefined}
                value={formData.target_value}
                onChange={(e) => definir('target_value', safeParseFloat(e.target.value, 0))}
              />
              {formData.goal_type === 'loss_rate' && (
                <p className="text-xs text-muted-foreground">Para taxa de perda, quanto menor, melhor</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-goal-start">Início</Label>
                <Input
                  id="edit-goal-start"
                  type="date"
                  value={formData.period_start}
                  onChange={(e) => definir('period_start', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-goal-end">Fim</Label>
                <Input
                  id="edit-goal-end"
                  type="date"
                  value={formData.period_end}
                  onChange={(e) => definir('period_end', e.target.value)}
                />
              </div>
            </div>

            {periodoInvalido && (
              <p className="text-xs text-destructive">{PERIODO_INVALIDO}</p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isUpdating || periodoInvalido}>
                {isUpdating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Salvar Meta
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
