import { useMemo, useState, useId } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar, Clock, Sparkles, Settings2, ListTodo, AlertCircle, Check, X, TrendingUp, TrendingDown, Info, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { Card } from '@/components/ui/card';
import { clickableProps } from '@/lib/a11y';
import { MACHINE_BLOCKING_STATUSES } from '@/constants';
import { jobsService } from '@/features/jobs/services/jobsService';

// Jornada de agendamento usada pelo modal. Era 7h-20h cravado em varios pontos
// e divergia do calculo de ocupacao, que usava 13h em outro lugar.
const WORK_WINDOW_START = 7 * 60;
const WORK_WINDOW_END = 20 * 60;
const WORK_WINDOW_MINUTES = WORK_WINDOW_END - WORK_WINDOW_START;

interface Job {
  id: string;
  order_number: string;
  client: string;
  product: string;
  quantity: number;
  estimated_duration: number;
  technique_id: string;
  status: string;
  scheduled_date: string | null;
  start_time: string | null;
  end_time: string | null;
  machine_id: string | null;
}

const timeToMinutes = (time: string | null): number => {
  if (!time) return 0;
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

const minutesToTime = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

// O fim gravado na OS manda: check_job_overlap compara start_time/end_time salvos,
// nao a duracao estimada. A estimativa so entra quando a OS ainda nao tem fim gravado.
const jobEndMinutes = (job: { start_time: string | null; end_time?: string | null; estimated_duration: number }): number =>
  job.end_time ? timeToMinutes(job.end_time) : timeToMinutes(job.start_time) + job.estimated_duration;

interface Machine {
  id: string;
  name: string;
  code: string;
  technique_id: string;
  is_active: boolean;
}

interface AlertScheduleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedJob: Job | null;
  jobs: Job[];
  machines: Machine[];
  onScheduled: () => void;
}

export function AlertScheduleModal({ open, onOpenChange, selectedJob, jobs, machines, onScheduled }: AlertScheduleModalProps) {
  const campoUid = useId();
  const [scheduleDate, setScheduleDate] = useState('');
  const [startTime, setStartTime] = useState('08:00');
  const [selectedMachineId, setSelectedMachineId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showOptimizationModal, setShowOptimizationModal] = useState(false);

  const availableMachines = useMemo(() => {
    if (!selectedJob) return [];
    return machines.filter(m => m.technique_id === selectedJob.technique_id && m.is_active);
  }, [selectedJob, machines]);

  const machineOccupancy = useMemo(() => {
    if (!scheduleDate) return {};
    const WORK_DAY_MINUTES = WORK_WINDOW_MINUTES;
    const occupancy: Record<string, { occupiedMinutes: number; jobCount: number; plannedOnlyCount: number; percentage: number }> = {};
    availableMachines.forEach(machine => {
      const machineJobs = jobs.filter(job => job.machine_id === machine.id && job.scheduled_date === scheduleDate && MACHINE_BLOCKING_STATUSES.includes(job.status));
      // Só o que tem hora de início reserva tempo na máquina; OS sem início entram
      // como carga planejada e não podem inflar o percentual de ocupação.
      const reservedJobs = machineJobs.filter(job => job.start_time);
      const occupiedMinutes = reservedJobs.reduce((total, job) => total + job.estimated_duration, 0);
      occupancy[machine.id] = { occupiedMinutes, jobCount: reservedJobs.length, plannedOnlyCount: machineJobs.length - reservedJobs.length, percentage: Math.min(100, Math.round((occupiedMinutes / WORK_DAY_MINUTES) * 100)) };
    });
    return occupancy;
  }, [availableMachines, jobs, scheduleDate]);

  const suggestion = useMemo(() => {
    if (!selectedJob || !scheduleDate || availableMachines.length === 0) return null;
    const WORK_START = WORK_WINDOW_START, WORK_END = WORK_WINDOW_END, duration = selectedJob.estimated_duration;
    let bestMachine: string | null = null, bestTime: string | null = null, lowestOccupancy = Infinity;
    for (const machine of availableMachines) {
      const machineJobs = jobs.filter(job => job.machine_id === machine.id && job.scheduled_date === scheduleDate && job.start_time && MACHINE_BLOCKING_STATUSES.includes(job.status))
        .map(job => { const start = timeToMinutes(job.start_time); return { start, end: jobEndMinutes(job) }; }).sort((a, b) => a.start - b.start);
      let currentTime = WORK_START, foundSlot: number | null = null;
      for (const slot of machineJobs) { if (currentTime + duration <= slot.start) { foundSlot = currentTime; break; } currentTime = Math.max(currentTime, slot.end); }
      if (foundSlot === null && currentTime + duration <= WORK_END) foundSlot = currentTime;
      if (foundSlot !== null) { const occ = machineOccupancy[machine.id]?.percentage || 0; if (occ < lowestOccupancy) { lowestOccupancy = occ; bestMachine = machine.id; bestTime = `${String(Math.floor(foundSlot / 60)).padStart(2, '0')}:${String(foundSlot % 60).padStart(2, '0')}`; } }
    }
    if (bestMachine && bestTime) {
      const machine = availableMachines.find(m => m.id === bestMachine);
      const slotStart = timeToMinutes(bestTime);
      return { machineId: bestMachine, machineName: machine?.name || '', time: bestTime, occupancy: lowestOccupancy, slotStart, slotEnd: Math.min(WORK_WINDOW_END, slotStart + (selectedJob.estimated_duration || 0)) };
    }
    return null;
  }, [selectedJob, scheduleDate, availableMachines, jobs, machineOccupancy]);

  const machineScheduledJobs = useMemo(() => {
    if (!selectedMachineId || !scheduleDate) return [];
    return jobs.filter(job => job.machine_id === selectedMachineId && job.scheduled_date === scheduleDate && job.start_time && MACHINE_BLOCKING_STATUSES.includes(job.status))
      .map(job => { const startMinutes = timeToMinutes(job.start_time); const endMinutes = jobEndMinutes(job); return { ...job, endTime: minutesToTime(endMinutes), endMinutes, startMinutes }; })
      .sort((a, b) => a.startMinutes - b.startMinutes);
  }, [selectedMachineId, scheduleDate, jobs]);

  const freeSlots = useMemo(() => {
    if (!selectedMachineId || !scheduleDate) return [];
    const WORK_START = WORK_WINDOW_START, WORK_END = WORK_WINDOW_END, MIN = 15;
    const slots: { start: string; end: string; duration: number }[] = [];
    let currentTime = WORK_START;
    for (const job of machineScheduledJobs) { if (job.startMinutes > currentTime) { const gap = job.startMinutes - currentTime; if (gap >= MIN) slots.push({ start: minutesToTime(currentTime), end: minutesToTime(job.startMinutes), duration: gap }); } currentTime = Math.max(currentTime, job.endMinutes); }
    if (currentTime < WORK_END) { const rem = WORK_END - currentTime; if (rem >= MIN) slots.push({ start: minutesToTime(currentTime), end: minutesToTime(WORK_WINDOW_END), duration: rem }); }
    return slots.sort((a, b) => b.duration - a.duration);
  }, [selectedMachineId, scheduleDate, machineScheduledJobs]);

  const conflicts = useMemo(() => {
    if (!selectedJob || !scheduleDate || !startTime) return [];
    const selStart = parseInt(startTime.split(':')[0], 10) * 60 + parseInt(startTime.split(':')[1], 10);
    const selEnd = selStart + selectedJob.estimated_duration;
    return jobs.filter(job => {
      if (job.id === selectedJob.id || job.scheduled_date !== scheduleDate || !MACHINE_BLOCKING_STATUSES.includes(job.status)) return false;
      if (selectedMachineId && job.machine_id !== selectedMachineId) return false;
      if (!selectedMachineId && job.technique_id !== selectedJob.technique_id) return false;
      if (!job.start_time) return false;
      const jStart = timeToMinutes(job.start_time);
      const jEnd = jobEndMinutes(job);
      return selStart < jEnd && selEnd > jStart;
    });
  }, [selectedJob, scheduleDate, startTime, jobs, selectedMachineId]);

  const applySuggestion = () => { if (suggestion) { setSelectedMachineId(suggestion.machineId); setStartTime(suggestion.time); toast.success('Sugestão aplicada!'); } };

  const handleSubmit = async () => {
    if (!selectedJob || !scheduleDate) { toast.error('Selecione uma data'); return; }
    const endMinutes = timeToMinutes(startTime) + selectedJob.estimated_duration;
    if (endMinutes >= 24 * 60) {
      toast.error('A OS passaria da meia-noite; escolha um inicio mais cedo ou divida a producao');
      return;
    }
    setIsSubmitting(true);
    try {
      const endTime = minutesToTime(endMinutes);
      // Etapa 048 (RN-01): o status vai pelo servico, que valida a transicao
      // contra o status real do banco antes de gravar.
      await jobsService.updateStatus(selectedJob.id, 'scheduled');
      await jobsService.update(selectedJob.id, { scheduled_date: scheduleDate, start_time: startTime, end_time: endTime, machine_id: selectedMachineId || null });
      toast.success('Job agendado com sucesso!');
      onOpenChange(false);
      onScheduled();
    } catch (err) {
      // Etapa 049/050: a leitura da data e o status vao pelo servico, entao um
      // erro de leitura (ex. RLS/RLS offline) nao e `{ error }` do Supabase e sim
      // uma excecao; a tela continua mostrando a mensagem crua do banco.
      const dbMessage = (err as { error?: { message?: string } } | null)?.error?.message;
      const message = dbMessage || (err as { message?: string } | null)?.message;
      toast.error(message || 'Erro ao agendar job');
    } finally { setIsSubmitting(false); }
  };

  const handleOpenOptimization = () => {
    if (suggestion) {
      setShowOptimizationModal(true);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Calendar className="w-5 h-5 text-primary" />Agendar Job</DialogTitle>
            <DialogDescription className="sr-only">Formulário de agendamento de trabalho</DialogDescription>
          </DialogHeader>
          {selectedJob && (
            <div className="space-y-4">
              <div className="p-3 bg-secondary/50 rounded-lg">
                <p className="font-medium">{selectedJob.order_number}</p>
                <p className="text-sm text-muted-foreground">{selectedJob.client} - {selectedJob.product}</p>
                <p className="text-xs text-muted-foreground mt-1">{selectedJob.quantity} peças • {selectedJob.estimated_duration} min estimados</p>
              </div>
              {suggestion && (
                <div {...clickableProps(handleOpenOptimization, { label: 'Analisar otimização' })} className="p-3 bg-primary/10 border border-primary/30 rounded-lg cursor-pointer hover:bg-primary/20 transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" /><span className="text-sm font-medium text-primary">Sugestão Inteligente</span></div>
                    {/* O cartao inteiro ja abre a analise (clickableProps na div acima), mas o
                        botao tem de fazer o que o rotulo promete por conta propria: sem onClick
                        ele dependia do clique borbulhar e, dentro de um role="button", nao era
                        acao de verdade. stopPropagation evita o pai disparar de novo. */}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-6 text-xs group-hover:bg-primary group-hover:text-primary-foreground"
                      onClick={(e) => { e.stopPropagation(); handleOpenOptimization(); }}
                    >
                      Analisar Otimização
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1"><span className="font-medium text-foreground">{suggestion.machineName}</span>{' às '}<span className="font-medium text-foreground">{suggestion.time}</span>{' • '}{suggestion.occupancy}% ocupação</p>
                </div>
              )}
              <div className="grid gap-4">
                <div className="space-y-2"><Label htmlFor={`${campoUid}-1`}>Data</Label><Input id={`${campoUid}-1`} type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} min={format(new Date(), 'yyyy-MM-dd')} /></div>
                <div className="space-y-2"><Label htmlFor={`${campoUid}-2`}>Horário de Início</Label><Input id={`${campoUid}-2`} type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} min="07:00" max="20:00" /></div>
                <div className="space-y-2">
                  <Label htmlFor="alert-machine">Máquina</Label>
                  <div className="flex gap-2">
                    <Select value={selectedMachineId} onValueChange={setSelectedMachineId}>
                      <SelectTrigger id="alert-machine" className="flex-1"><SelectValue placeholder="Selecione uma máquina (opcional)" /></SelectTrigger>
                      <SelectContent>
                        {availableMachines.length === 0 ? (<div className="p-2 text-sm text-muted-foreground text-center">Nenhuma máquina disponível</div>) : (
                          availableMachines.map(machine => {
                            const occ = machineOccupancy[machine.id] || { percentage: 0 };
                            const occColor = occ.percentage >= 80 ? 'bg-destructive' : occ.percentage >= 50 ? 'bg-status-delayed' : 'bg-status-ready';
                            return (<SelectItem key={machine.id} value={machine.id}><div className="flex items-center justify-between gap-3 w-full"><div className="flex items-center gap-2"><Settings2 className="w-3 h-3 text-muted-foreground" /><span>{machine.code} - {machine.name}</span></div><div className="flex items-center gap-2"><div className="w-16 h-2 bg-secondary rounded-full overflow-hidden"><div className={cn("h-full rounded-full transition-all", occColor)} style={{ width: `${occ.percentage}%` }} /></div><span className="text-xs text-muted-foreground min-w-[3ch]" title={occ.plannedOnlyCount > 0 ? `${occ.plannedOnlyCount} OS sem horario de inicio (carga planejada, nao reservada)` : undefined}>{occ.percentage}%</span>{occ.plannedOnlyCount > 0 && <span className="text-[10px] text-muted-foreground" aria-label={`${occ.plannedOnlyCount} OS sem horario`}>+{occ.plannedOnlyCount}</span>}</div></div></SelectItem>);
                          })
                        )}
                      </SelectContent>
                    </Select>
                    {selectedMachineId && <Button type="button" variant="outline" size="icon" aria-label="Limpar máquina selecionada" onClick={() => setSelectedMachineId('')} className="shrink-0"><X className="w-4 h-4" /></Button>}
                  </div>
                </div>
                {selectedMachineId && (
                  <div className="space-y-2">
                    <span className="flex items-center gap-2 text-sm font-medium leading-none"><ListTodo className="w-4 h-4 text-muted-foreground" />Jobs Agendados - {machines.find(m => m.id === selectedMachineId)?.code}</span>
                    {machineScheduledJobs.length === 0 ? (
                      <div className="p-3 bg-status-ready/10 border border-status-ready/30 rounded-lg text-center"><p className="text-sm text-status-ready font-medium">Máquina livre nesta data</p></div>
                    ) : (
                      <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                        {machineScheduledJobs.map(job => {
                          const selStart = startTime ? parseInt(startTime.split(':')[0], 10) * 60 + parseInt(startTime.split(':')[1], 10) : 0;
                          const selEnd = selStart + (selectedJob?.estimated_duration || 0);
                          const isConflicting = startTime && selStart < job.endMinutes && selEnd > job.startMinutes;
                          return (<div key={job.id} className={cn("flex items-center gap-2 p-2 rounded-md text-xs transition-colors", isConflicting ? "bg-destructive/15 border border-destructive/40" : "bg-secondary/50 border border-border/20")}>
                            <Clock className={cn("w-3.5 h-3.5 shrink-0", isConflicting ? "text-destructive" : "text-muted-foreground")} />
                            <span className={cn("font-mono font-medium", isConflicting ? "text-destructive" : "text-foreground")}>{job.start_time || '--:--'} - {job.endTime}</span>
                            <span className="text-muted-foreground">•</span><span className="font-medium truncate">{job.order_number}</span><span className="text-muted-foreground truncate flex-1">{job.client}</span><span className="text-muted-foreground shrink-0">{job.estimated_duration}min</span>
                          </div>);
                        })}
                      </div>
                    )}
                    {freeSlots.length > 0 && (
                      <div className="mt-2 p-2 bg-status-ready/10 border border-status-ready/30 rounded-md">
                        <p className="text-xs text-status-ready font-medium mb-1.5 flex items-center gap-1"><Clock className="w-3 h-3" />Horários Livres:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {freeSlots.map((slot, idx) => {
                            const fits = slot.duration >= (selectedJob?.estimated_duration || 0);
                            const isSel = startTime === slot.start;
                            return (<button key={idx} type="button" onClick={() => setStartTime(slot.start)} className={cn("px-2 py-1 text-xs font-mono rounded border transition-colors flex items-center gap-1.5", isSel ? fits ? "bg-status-ready text-status-ready-foreground border-status-ready" : "bg-destructive text-destructive-foreground border-destructive" : fits ? "bg-status-ready/20 text-foreground border-status-ready/40 hover:bg-status-ready/30" : "bg-destructive/10 text-muted-foreground border-destructive/30 hover:bg-destructive/20")}>
                              {fits ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}{slot.start} - {slot.end} ({slot.duration}min)
                            </button>);
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
              {conflicts.length > 0 && (
                <div className="p-3 bg-destructive/10 border border-destructive/30 rounded-lg">
                  <div className="flex items-center gap-2 text-destructive mb-2"><AlertCircle className="w-4 h-4" /><span className="font-medium text-sm">{conflicts.length} conflito{conflicts.length > 1 ? 's' : ''}</span></div>
                  <div className="space-y-2">{conflicts.map(c => (<div key={c.id} className="text-xs text-muted-foreground"><span className="font-medium text-foreground">{c.order_number}</span>{' - '}{c.client}{c.start_time && (<span className="text-destructive/80">{' '}({c.start_time} - {minutesToTime(jobEndMinutes(c))})</span>)}</div>))}</div>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={isSubmitting} aria-busy={isSubmitting || undefined} variant={conflicts.length > 0 ? "destructive" : "default"}>{isSubmitting ? 'Agendando...' : conflicts.length > 0 ? 'Agendar Mesmo Assim' : 'Agendar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showOptimizationModal} onOpenChange={setShowOptimizationModal}>
        <DialogContent className="max-w-2xl bg-card border-primary/20 backdrop-blur-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-yellow-400" />
              Encaixe Sugerido na Agenda: OS {selectedJob?.order_number}
            </DialogTitle>
            <DialogDescription>
              Comparativo de impacto entre o sequenciamento atual e a sugestão otimizada.
            </DialogDescription>
          </DialogHeader>

          {suggestion && (
            <div className="space-y-6 my-4">
              <div className="grid grid-cols-2 gap-4">
                <Card className="bg-muted/30 border-none p-4 relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-2 opacity-10">
                    <TrendingDown className="h-10 w-10 text-orange-400" />
                  </div>
                  <h3 className="text-[10px] font-bold text-muted-foreground uppercase mb-3 text-center">Status Atual</h3>
                  <div className="flex flex-col items-center justify-center space-y-2 py-4">
                    <p className="text-3xl font-bold">{suggestion.occupancy}%</p>
                    <p className="text-[10px] text-muted-foreground uppercase">Ocupação da Máquina</p>
                  </div>
                </Card>

                <Card className="bg-primary/5 border-primary/20 p-4 relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-2 opacity-10">
                    <TrendingUp className="h-10 w-10 text-primary" />
                  </div>
                  {/* A.3.22: o cartao exibia "OEE Projetado" = ocupacao - 12, conta que
                      nao tem relacao com OEE (ocupacao e tempo tomado; OEE e
                      disponibilidade x performance x qualidade). Sem medicao real de
                      OEE para a maquina, o numero honesto e a capacidade que sobra. */}
                  <h3 className="text-[10px] font-bold text-primary uppercase mb-3 text-center">Capacidade Livre</h3>
                  <div className="flex flex-col items-center justify-center space-y-2 py-4">
                    <p className="text-3xl font-bold text-primary">{Math.max(0, 100 - suggestion.occupancy)}%</p>
                    <p className="text-[10px] text-primary/70 uppercase">Após alocar esta OS</p>
                  </div>
                </Card>
              </div>

              {/* A.3.22: "Economia Setup ~15m", "Lead Time -10%" e "Confiabilidade Alta"
                  eram numeros cravados, sem nenhuma medicao por tras. O que o modal
                  realmente calcula e o encaixe na agenda: janela sugerida, folga
                  antes do proximo servico e ocupacao que sobra na maquina. */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-lg bg-yellow-500/5 border border-yellow-500/10 text-center">
                  <p className="text-[11px] text-yellow-500/70 uppercase font-bold mb-1">Janela Sugerida</p>
                  <p className="text-xl font-bold text-yellow-500">
                    {suggestion.time}–{minutesToTime(suggestion.slotEnd)}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-blue-500/5 border border-blue-500/10 text-center">
                  <p className="text-[11px] text-blue-500/70 uppercase font-bold mb-1">Início da Jornada</p>
                  <p className="text-xl font-bold text-blue-500">
                    +{Math.max(0, suggestion.slotStart - WORK_WINDOW_START)}m
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-green-500/5 border border-green-500/10 text-center">
                  <p className="text-[11px] text-green-500/70 uppercase font-bold mb-1">Ocupação da Máquina</p>
                  <p className="text-xl font-bold text-green-500">{suggestion.occupancy}%</p>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-primary/5 border border-primary/20">
                <h3 className="text-xs font-bold mb-2 flex items-center gap-2">
                  <Info className="h-3.5 w-3.5" />
                  Por que este encaixe
                </h3>
                <ul className="text-[11px] space-y-2 text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <div className="w-1 h-1 rounded-full bg-primary mt-1.5" />
                    A máquina {suggestion.machineName} é a menos ocupada entre as que executam esta técnica hoje ({suggestion.occupancy}% do dia).
                  </li>
                  <li className="flex items-start gap-2">
                    <div className="w-1 h-1 rounded-full bg-primary mt-1.5" />
                    Às {suggestion.time} a máquina está livre pelo tempo estimado da OS; o horário foi calculado sobre os agendamentos reais do dia, não por estimativa.
                  </li>
                  {suggestion.occupancy > 80 && (
                    <li className="flex items-start gap-2 text-orange-400 font-medium">
                      <AlertCircle className="h-3 w-3 mt-0.5" />
                      Carga elevada: A otimização de sequência é essencial para evitar horas extras.
                    </li>
                  )}
                </ul>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="ghost" size="sm" onClick={() => setShowOptimizationModal(false)}>Voltar</Button>
            <Button
              size="sm"
              className="gap-2 bg-primary hover:bg-primary/90"
              onClick={() => {
                applySuggestion();
                setShowOptimizationModal(false);
              }}
            >
              Aplicar Sugestão
              <Check className="h-4 w-4" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
