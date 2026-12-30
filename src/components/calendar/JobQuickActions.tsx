import { memo } from 'react';
import { Play, Pause, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { JobStatus } from '@/types/scheduling';
import { getValidTransitions } from '@/features/jobs/services/jobStateMachine';

export interface JobQuickActionsProps {
  jobId: string;
  currentStatus: JobStatus;
  onStatusChange: (jobId: string, newStatus: JobStatus) => void;
  isExpanded?: boolean;
}

export const JobQuickActions = memo(function JobQuickActions({
  jobId,
  currentStatus,
  onStatusChange
}: JobQuickActionsProps) {
  // O catalogo de acoes segue a mesma maquina de estados que o banco
  // aplica. Antes o botao era montado para todo status diferente do atual
  // (inclusive estados sem transicao de saida, como queue), e o clique
  // batia na recusa do banco em vez de simplesmente nao existir.
  const actions: Array<{ status: JobStatus; icon: typeof Play; label: string }> = [
    { status: 'production', icon: Play, label: 'Iniciar' },
    { status: 'paused', icon: Pause, label: 'Pausar' },
    { status: 'finished', icon: Check, label: 'Finalizar' },
  ];

  const permitidas = getValidTransitions(currentStatus);
  const availableActions = actions.filter((a) => permitidas.includes(a.status));

  // Sem acao nao sobra nem o container: o calendario semanal esconde a divisoria.
  if (availableActions.length === 0) return null;

  return (
    <div className="flex gap-1">
      {availableActions.slice(0, 2).map(action => (
        <Button
          key={action.status}
          size="icon"
          variant="ghost"
          className="bg-background/50 backdrop-blur-sm hover:bg-background/80"
          onClick={(e) => {
            e.stopPropagation();
            onStatusChange(jobId, action.status);
          }}
          title={action.label} aria-label={action.label}
        >
          <action.icon className="h-3.5 w-3.5" />
        </Button>
      ))}
    </div>
  );
});
