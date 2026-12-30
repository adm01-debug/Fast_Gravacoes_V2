import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useOperatorGoals, GoalType, GOAL_TYPE_LABELS, OperatorGoal } from '@/features/production';
import { Loader2, Pencil } from 'lucide-react';
import { safeParseFloat } from '@/lib/utils';

interface EditGoalModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: OperatorGoal;
}

/**
 * Correcao de meta ja lancada (numero ou periodo errado). O pai monta este
 * modal com `key={goal.id}`, entao o estado inicial sempre vem da meta certa
 * sem efeito de sincronia.
 */
export function EditGoalModal({ open, onOpenChange, goal }: EditGoalModalProps) {
  const { updateGoal, isUpdating } = useOperatorGoals();

  const [goalType, setGoalType] = useState<GoalType>(goal.goal_type);
  const [targetValue, setTargetValue] = useState<number>(goal.target_value);
  const [periodStart, setPeriodStart] = useState(goal.period_start);
  const [periodEnd, setPeriodEnd] = useState(goal.period_end);

  const isPercent = goalType === 'efficiency' || goalType === 'loss_rate';
  const periodoInvalido = !periodStart || !periodEnd || periodEnd < periodStart;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (periodoInvalido) {
      return;
    }

    updateGoal(
      {
        id: goal.id,
        goal_type: goalType,
        target_value: targetValue,
        period_start: periodStart,
        period_end: periodEnd,
      },
      {
        onSuccess: () => onOpenChange(false),
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-5 w-5 text-primary" />
            Editar Meta
          </DialogTitle>
          <DialogDescription>
            Corrija o valor ou o período desta meta de desempenho
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-goal-type">Tipo de Meta</Label>
            <Select value={goalType} onValueChange={(value: GoalType) => setGoalType(value)}>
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
            <Label htmlFor="edit-goal-target">{isPercent ? 'Valor (%)' : 'Valor'}</Label>
            <Input
              id="edit-goal-target"
              type="number"
              step={isPercent ? '0.1' : '1'}
              min="0"
              max={isPercent ? '100' : undefined}
              value={targetValue}
              onChange={(e) => setTargetValue(safeParseFloat(e.target.value, 0))}
            />
            {goalType === 'loss_rate' && (
              <p className="text-xs text-muted-foreground">Para taxa de perda, quanto menor, melhor</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="edit-goal-start">Início</Label>
              <Input
                id="edit-goal-start"
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-goal-end">Fim</Label>
              <Input
                id="edit-goal-end"
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
              />
            </div>
          </div>

          {periodoInvalido && (
            <p className="text-xs text-destructive">O fim do período não pode ser antes do início.</p>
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
      </DialogContent>
    </Dialog>
  );
}
