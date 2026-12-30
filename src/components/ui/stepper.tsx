import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

// Stepper enxuto (sem dependencia nova): usado na execucao de manutencao,
// onde o formulario tem tres blocos e o tecnico preenche em campo, no celular.
export interface StepperStep {
  id: number;
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
}

interface StepperProps {
  steps: StepperStep[];
  current: number;
  onStepClick?: (step: number) => void;
  /** Maior passo ja alcancado — os demais ficam desabilitados. */
  maxReached?: number;
  className?: string;
}

export function Stepper({ steps, current, onStepClick, maxReached, className }: StepperProps) {
  const limite = maxReached ?? current;
  return (
    <ol className={cn('flex items-center gap-2', className)} aria-label="Etapas">
      {steps.map((step, index) => {
        const Icon = step.icon;
        // O numero mostrado vem da posicao na lista: assim o chamador pode usar
        // id 0-based (NewJobPage) ou 1-based (manutencao) sem trocar a bolinha.
        const numero = index + 1;
        const done = step.id < current;
        const active = step.id === current;
        // A etapa atual nunca fica clicavel: nao ha o que navegar. O
        // chamador recebe o id cru, entao o comparativo sai do `numero`.
        const cliqueavel = Boolean(onStepClick) && numero <= limite && step.id !== current;
        return (
          <li key={step.id} className="flex flex-1 items-center gap-2">
            <button
              type="button"
              disabled={!cliqueavel}
              onClick={() => onStepClick?.(step.id)}
              aria-current={active ? 'step' : undefined}
              aria-label={`Etapa ${numero}: ${step.title}`}
              className={cn(
                'flex min-w-0 flex-1 items-center gap-2 rounded-md border p-2 text-left transition-colors',
                active && 'border-primary bg-primary/5',
                done && 'border-success/40',
                !cliqueavel && 'cursor-default opacity-70',
              )}
            >
              <span
                className={cn(
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                  active && 'border-primary bg-primary text-primary-foreground',
                  done && 'border-success bg-success text-success-foreground',
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" /> : numero}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-medium sm:text-sm">{step.title}</span>
                {step.description && (
                  <span className="hidden truncate text-[11px] text-muted-foreground sm:block">
                    {step.description}
                  </span>
                )}
              </span>
              {Icon && <Icon className="ml-auto hidden h-4 w-4 shrink-0 text-muted-foreground sm:block" />}
            </button>
            {index < steps.length - 1 && (
              <span aria-hidden className="hidden h-px w-4 bg-border sm:block" />
            )}
          </li>
        );
      })}
    </ol>
  );
}
