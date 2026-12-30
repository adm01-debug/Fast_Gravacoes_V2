import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Settings,
  Activity,
  History,
  ShieldAlert,
  Zap,
  Info
} from "lucide-react";
import { MachineHistoryTab } from "./MachineHistoryTab";
import { MachineVersionsPanel, type MachineSnapshot } from "./MachineVersionsPanel";
import { MachineReliabilityTab } from "./MachineReliabilityTab";
import { Badge } from "@/components/ui/badge";
import { calculateRealOEE } from "@/features/production";
import { useSchedulingData } from "@/features/jobs";

interface MachineSummary {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  technique_id?: string | null;
}

interface MachineDetailsModalProps {
  machine: MachineSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A.9.20: leva uma versão anterior para o formulário de edição. */
  onRestaurarVersao?: (machine: MachineSummary, snapshot: MachineSnapshot) => void;
}

export function MachineDetailsModal({ machine, open, onOpenChange, onRestaurarVersao }: MachineDetailsModalProps) {
  const { getTechniqueById, isLoadingTechniques } = useSchedulingData();

  if (!machine) return null;

  const technique = machine.technique_id ? getTechniqueById(machine.technique_id) : null;
  // Técnica não resolvida não é "Não vinculada": pode estar carregando ou a
  // consulta ter falhado. Afirmar o vínculo nesse estado é dado inventado.
  const techniqueUnresolved = !!machine.technique_id && !technique;
  const techniqueLabel = technique
    ? technique.name
    : techniqueUnresolved
      ? (isLoadingTechniques ? 'Carregando…' : 'Indisponível')
      : 'Não vinculada';
  const setupLabel = technique
    ? `${technique.setup_time} min`
    : techniqueUnresolved && isLoadingTechniques
      ? 'Carregando…'
      : '—';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-card border-border/50 backdrop-blur-sm">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="text-xl font-bold text-foreground flex items-center gap-2">
              <Settings className="h-5 w-5 text-primary" />
              {machine.code} - {machine.name}
            </DialogTitle>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className={machine.is_active ? 'text-green-400 border-green-500/30' : 'text-red-400 border-red-500/30'}>
                {machine.is_active ? 'Operacional' : 'Inativa'}
              </Badge>
            </div>
          </div>
          <DialogDescription>
            Informações detalhadas, confiabilidade e histórico da máquina.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="details" className="mt-4">
          <TabsList className="grid w-full grid-cols-4 h-auto">
            <TabsTrigger value="details" className="text-xs">
              <Info className="h-3 w-3 mr-1.5" />
              Detalhes
            </TabsTrigger>
            <TabsTrigger value="reliability" className="text-xs">
              <ShieldAlert className="h-3 w-3 mr-1.5" />
              Confiabilidade
            </TabsTrigger>
            <TabsTrigger value="history" className="text-xs">
              <History className="h-3 w-3 mr-1.5" />
              Histórico
            </TabsTrigger>
            <TabsTrigger value="versions" className="text-xs">
              <History className="h-3 w-3 mr-1.5" />
              Versões
            </TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="space-y-6 mt-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-muted/20 border border-border/30">
                <p className="text-[10px] text-muted-foreground uppercase font-bold mb-2">Capacidade e Performance</p>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Zap className="h-3 w-3" /> Setup Médio
                    </span>
                    <span className="text-sm font-medium">
                      {setupLabel}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-muted/20 border border-border/30">
                <p className="text-[10px] text-muted-foreground uppercase font-bold mb-2">Especificações</p>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground text-ellipsis overflow-hidden whitespace-nowrap mr-1">Técnica Principal</span>
                    <div className="flex items-center gap-2">
                      <div
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: technique?.color || '#888' }}
                      />
                      <span className="text-sm font-medium">{techniqueLabel}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <MachineRealOEESection machineId={machine.id} />
          </TabsContent>

          <TabsContent value="reliability">
            <div className="mt-4">
              <MachineReliabilityTab machineId={machine.id} />
            </div>
          </TabsContent>

          <TabsContent value="versions" className="mt-4">
            <MachineVersionsPanel
              machineId={machine.id}
              machineName={machine.name}
              atual={machine as unknown as MachineSnapshot}
              onRestaurar={(snapshot) => onRestaurarVersao?.(machine, snapshot)}
            />
          </TabsContent>

          <TabsContent value="history">
            <MachineHistoryTab machineId={machine.id} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function MachineRealOEESection({ machineId }: { machineId: string }) {
  const { jobs, isLoadingJobs, error } = useSchedulingData();
  const machineJobs = jobs.filter(j => j.machine_id === machineId);
  // calculateRealOEE devolve 100% em tudo quando não há job finalizado (é o
  // contrato dele, consumido por outras telas). Aqui só se mede com base real:
  // sem job 'finished' o painel mostra "--", como o cartão da lista.
  const hasFinishedJob = machineJobs.some(j => j.status === 'finished');
  const metrics = hasFinishedJob ? calculateRealOEE(machineJobs) : null;

  const noDataReason = isLoadingJobs
    ? 'Carregando apontamentos…'
    : error
      ? 'Não foi possível carregar os apontamentos desta máquina.'
      : 'Sem job finalizado nesta máquina — nada a medir.';

  const value = (n: number | undefined) => (metrics ? `${n}%` : '--');

  return (
    <div className="p-4 rounded-xl bg-primary/5 border border-primary/20">
      <h4 className="text-xs font-bold mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-3.5 w-3.5" />
          Saúde em Tempo Real (OEE Real)
        </div>
        <Badge variant="outline" className="text-[10px] font-bold">
          {value(metrics?.oee)}
        </Badge>
      </h4>
      <div className="grid grid-cols-3 gap-4">
        <div className="text-center">
          <p className="text-[11px] text-muted-foreground uppercase mb-1">Disponibilidade</p>
          <p className="text-lg font-bold">{value(metrics?.availability)}</p>
        </div>
        <div className="text-center">
          <p className="text-[11px] text-muted-foreground uppercase mb-1">Performance</p>
          <p className="text-lg font-bold">{value(metrics?.performance)}</p>
        </div>
        <div className="text-center">
          <p className="text-[11px] text-muted-foreground uppercase mb-1">Qualidade</p>
          <p className="text-lg font-bold">{value(metrics?.quality)}</p>
        </div>
      </div>
      <div className="mt-3 pt-3 border-t border-primary/10 flex justify-between text-[10px] text-muted-foreground">
        {metrics ? (
          <>
            <span>Produção: {metrics.goodPieces} pçs</span>
            <span>Perdas: {metrics.lostPieces} pçs</span>
          </>
        ) : (
          <span role="status">{noDataReason}</span>
        )}
      </div>
    </div>
  );
}
