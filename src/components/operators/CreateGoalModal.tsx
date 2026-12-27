import { useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDirtyForm } from '@/contexts/DirtyFormContext';
import { useOperatorGoals, GoalType, GOAL_TYPE_LABELS, GOAL_TYPE_ICONS, CreateGoalInput } from '@/features/production';
import { Gauge, Package, TriangleAlert, CheckCircle2, Target, Loader2 } from 'lucide-react';
import { useOperators } from '@/features/production';
import { format, startOfMonth, endOfMonth, addMonths } from 'date-fns';
import { safeParseFloat } from '@/lib/utils';
import { createGoalSchema } from './goalForm.schema';

interface CreateGoalModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultOperatorId?: string;
}

// kebab-case de GOAL_TYPE_ICONS -> componente lucide.
const GOAL_ICONS: Record<string, typeof Target> = {
  gauge: Gauge,
  'check-circle': CheckCircle2,
  package: Package,
  'alert-triangle': TriangleAlert,
};

export function CreateGoalModal({ open, onOpenChange, defaultOperatorId }: CreateGoalModalProps) {
  const campoUid = useId();
  const { createGoal, isCreating, getCurrentMonthPeriod } = useOperatorGoals();
  const { data: operators } = useOperators();
  const { start: inicioMes, end: fimMes } = getCurrentMonthPeriod();

  const inicial: CreateGoalInput = {
    operator_id: defaultOperatorId || '',
    goal_type: 'efficiency',
    target_value: 80,
    period_start: inicioMes,
    period_end: fimMes,
  };
  const form = useForm<CreateGoalInput>({
    resolver: zodResolver(createGoalSchema),
    defaultValues: inicial,
  });
  const formData = useWatch({ control: form.control }) as CreateGoalInput;
  const definir = <K extends keyof CreateGoalInput>(campo: K, valor: CreateGoalInput[K]) =>
    form.setValue<keyof CreateGoalInput>(campo, valor, {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });
  const { errors } = form.formState;
  const erroPeriodo = errors.period_start?.message ?? errors.period_end?.message;

  // A.18.43: meta preenchida pela metade era descartada ao sair da tela.
  const descartar = () => form.reset(inicial);
  useDirtyForm(open && form.formState.isDirty, descartar);

  const gravar = (valores: CreateGoalInput) => {
    createGoal(valores, {
      onSuccess: () => {
        onOpenChange(false);
        form.reset(inicial);
      },
    });
  };

  const handlePeriodPreset = (preset: 'current' | 'next' | 'quarter') => {
    const now = new Date();
    let start: Date, end: Date;

    switch (preset) {
      case 'current':
        start = startOfMonth(now);
        end = endOfMonth(now);
        break;
      case 'next':
        start = startOfMonth(addMonths(now, 1));
        end = endOfMonth(addMonths(now, 1));
        break;
      case 'quarter':
        start = startOfMonth(now);
        end = endOfMonth(addMonths(now, 2));
        break;
    }

    definir('period_start', format(start, 'yyyy-MM-dd'));
    definir('period_end', format(end, 'yyyy-MM-dd'));
  };

  const getDefaultValue = (type: GoalType): number => {
    switch (type) {
      case 'efficiency': return 80;
      case 'jobs_completed': return 50;
      case 'pieces_produced': return 1000;
      case 'loss_rate': return 5;
    }
  };

  const getValueLabel = (type: GoalType): string => {
    switch (type) {
      case 'efficiency':
      case 'loss_rate':
        return 'Valor (%)';
      default:
        return 'Valor';
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Target className="h-5 w-5 text-primary" />
            Nova Meta
          </DialogTitle>
          <DialogDescription>
            Defina uma meta de desempenho para o operador
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(gravar)} className="space-y-4">
          {/* Operator Selection */}
          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-1`}>Operador</Label>
            <Select
              value={formData.operator_id}
              onValueChange={(value) => definir('operator_id', value)}
            >
              <SelectTrigger id={`${campoUid}-1`}>
                <SelectValue placeholder="Selecione um operador" />
              </SelectTrigger>
              <SelectContent>
              {operators?.map(op => (
                <SelectItem key={op.user_id} value={op.user_id}>
                  {op.full_name || 'Sem nome'}
                </SelectItem>
              ))}
              </SelectContent>
            </Select>
          </div>

          {/* Goal Type */}
          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-2`}>Tipo de Meta</Label>
            <Select
              value={formData.goal_type}
              onValueChange={(value: GoalType) => {
                definir('goal_type', value);
                definir('target_value', getDefaultValue(value));
              }}
            >
              <SelectTrigger id={`${campoUid}-2`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(GOAL_TYPE_LABELS) as GoalType[]).map(type => {
                  // Mesmo mapa do widget: o operador reconhece o tipo da meta pelo
                  // icone que ja ve no dashboard.
                  const Icone = GOAL_ICONS[GOAL_TYPE_ICONS[type]] ?? Target;
                  return (
                    <SelectItem key={type} value={type}>
                      <span className="flex items-center gap-2">
                        <Icone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        {GOAL_TYPE_LABELS[type]}
                      </span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          {/* Target Value */}
          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-3`}>{getValueLabel(formData.goal_type)}</Label>
            <Input id={`${campoUid}-3`}
              type="number"
              step={formData.goal_type === 'efficiency' || formData.goal_type === 'loss_rate' ? '0.1' : '1'}
              min="0"
              max={formData.goal_type === 'efficiency' || formData.goal_type === 'loss_rate' ? '100' : undefined}
              value={formData.target_value}
              onChange={(e) => definir('target_value', safeParseFloat(e.target.value, 0))}
            />
            {formData.goal_type === 'loss_rate' && (
              <p className="text-xs text-muted-foreground">Para taxa de perda, quanto menor, melhor</p>
            )}
          </div>

          {/* Period Presets */}
          <div className="space-y-2">
            <Label>Período</Label>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => handlePeriodPreset('current')}>
                Mês Atual
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => handlePeriodPreset('next')}>
                Próximo Mês
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => handlePeriodPreset('quarter')}>
                Trimestre
              </Button>
            </div>
          </div>

          {/* Period Dates */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-4`}>Início</Label>
              <Input id={`${campoUid}-4`}
                type="date"
                value={formData.period_start}
                onChange={(e) => definir('period_start', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-5`}>Fim</Label>
              <Input id={`${campoUid}-5`}
                type="date"
                value={formData.period_end}
                onChange={(e) => definir('period_end', e.target.value)}
              />
            </div>
          </div>

          {erroPeriodo && (
            <p role="alert" className="text-xs text-destructive">{erroPeriodo}</p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isCreating || !formData.operator_id}>
              {isCreating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Criar Meta
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
