import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Play, Pause, CheckCircle, RotateCcw, AlertTriangle, Ban, Palette, PackageSearch, Undo2 } from "lucide-react";
import { DbJob } from "@/features/jobs";
import { canTransition } from "@/features/jobs/services/jobStateMachine";

interface JobQuickActionsProps {
  job: DbJob;
  handleAction: (action: string) => void;
  /** `finished` é terminal: quem não registra quantidade e perdas não oferece o botão. */
  semFinalizar?: boolean;
}

export function JobQuickActions({ job, handleAction, semFinalizar }: JobQuickActionsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {canTransition(job.status, 'production') && (
        <Button
          onClick={() => handleAction('start')}
          className="bg-indicator-success/20 text-indicator-success hover:bg-indicator-success/30 border border-indicator-success/30"
        >
          <Play className="h-4 w-4 mr-2" />
          {job.status === 'ready' || job.status === 'scheduled' ? 'Iniciar Produção' : 'Retomar'}
        </Button>
      )}

      {job.status === 'production' && (
        <>
          <Button
            onClick={() => handleAction('pause')}
            className="bg-indicator-warning/20 text-indicator-warning hover:bg-indicator-warning/30 border border-indicator-warning/30"
          >
            <Pause className="h-4 w-4 mr-2" />
            Pausar
          </Button>
          {!semFinalizar && (
            <Button
              onClick={() => handleAction('finish')}
              className="bg-indicator-success/20 text-indicator-success hover:bg-indicator-success/30 border border-indicator-success/30"
            >
              <CheckCircle className="h-4 w-4 mr-2" />
              Finalizar
            </Button>
          )}
        </>
      )}

      {/* Esperas: a OS que ainda não pode começar sai da fila (não conta tempo
          de fila) e volta para ela quando a arte é aprovada / o material é liberado. */}
      {job.status !== 'waiting_art' && canTransition(job.status, 'waiting_art') && (
        <Button
          onClick={() => handleAction('wait-art')}
          variant="outline"
          className="border-indicator-warning/30 text-indicator-warning hover:bg-indicator-warning/10"
        >
          <Palette className="h-4 w-4 mr-2" />
          Aguardando arte
        </Button>
      )}

      {job.status !== 'waiting_material' && canTransition(job.status, 'waiting_material') && (
        <Button
          onClick={() => handleAction('wait-material')}
          variant="outline"
          className="border-indicator-warning/30 text-indicator-warning hover:bg-indicator-warning/10"
        >
          <PackageSearch className="h-4 w-4 mr-2" />
          Aguardando material
        </Button>
      )}

      {(job.status === 'waiting_art' || job.status === 'waiting_material') && (
        <Button
          onClick={() => handleAction('release')}
          className="bg-indicator-success/20 text-indicator-success hover:bg-indicator-success/30 border border-indicator-success/30"
        >
          <Undo2 className="h-4 w-4 mr-2" />
          {job.status === 'waiting_art' ? 'Arte aprovada: voltar para a fila' : 'Material liberado: voltar para a fila'}
        </Button>
      )}

      {canTransition(job.status, 'rework') && (
        <Button
          onClick={() => handleAction('rework')}
          variant="outline"
          className="border-accent-purple/30 text-accent-purple hover:bg-accent-purple/20"
        >
          <RotateCcw className="h-4 w-4 mr-2" />
          Marcar Retrabalho
        </Button>
      )}

      {job.status === 'delayed' && (
        <Badge className="bg-indicator-danger/20 text-indicator-danger border border-indicator-danger/30 px-3 py-2">
          <AlertTriangle className="h-4 w-4 mr-2" />
          Job Atrasado
        </Badge>
      )}

      {canTransition(job.status, 'cancelled') && (
        <Button
          onClick={() => handleAction('cancel')}
          variant="outline"
          className="border-destructive/30 text-destructive hover:bg-destructive/10"
        >
          <Ban className="h-4 w-4 mr-2" />
          Cancelar OS
        </Button>
      )}
    </div>
  );
}
