import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertTriangle, Clock, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { SchedulingConflict } from '@/features/jobs';
import { findNextAvailableSlot } from '@/features/jobs/services/scheduling';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

interface ConflictResolutionPanelProps {
  conflicts: SchedulingConflict[];
  onResolved: () => void;
}

interface Reallocation {
  jobId: string;
  orderNumber: string;
  startTime: string;
  endTime: string;
}

/**
 * A.3.12 — o botao "Otimizar via IA" tinha `onClick` vazio: prometia uma acao
 * que nao existia. Agora ele faz a realocacao: percorre os conflitos, mantem a
 * primeira OS de cada maquina e empurra as demais para o primeiro horario livre
 * no mesmo dia (findNextAvailableSlot), sem inventar horario. Quem nao couber
 * fica de fora e o usuario e avisado.
 */
export function ConflictResolutionPanel({ conflicts, onResolved }: ConflictResolutionPanelProps) {
  const [optimizing, setOptimizing] = useState(false);

  if (conflicts.length === 0) return null;

  const handleOptimize = async () => {
    setOptimizing(true);
    try {
      const takenByMachine = new Map<string, { start_time: string; end_time: string }[]>();
      const plan: Reallocation[] = [];

      for (const conflict of conflicts) {
        const occupied = takenByMachine.get(conflict.machineId) ?? [];
        const ordered = [...conflict.jobs].sort((a, b) => a.startTime.localeCompare(b.startTime));

        ordered.forEach((job, index) => {
          if (index === 0) {
            occupied.push({ start_time: job.startTime, end_time: job.endTime });
            return;
          }
          const [sh, sm] = job.startTime.split(':').map(Number);
          const [eh, em] = job.endTime.split(':').map(Number);
          const duration = Math.max(15, (eh * 60 + em) - (sh * 60 + sm));
          const slot = findNextAvailableSlot(occupied, duration);
          if (!slot) return;
          plan.push({ jobId: job.id, orderNumber: job.orderNumber, startTime: slot.start, endTime: slot.end });
          occupied.push({ start_time: slot.start, end_time: slot.end });
        });

        takenByMachine.set(conflict.machineId, occupied);
      }

      if (plan.length === 0) {
        toast.warning('Nenhum horário livre no dia', {
          description: 'Não há espaço na agenda para realocar essas OS. Ajuste manualmente ou mova para outro dia.',
        });
        return;
      }

      const results = await Promise.all(
        plan.map(item =>
          supabase
            .from('jobs')
            .update({ start_time: item.startTime, end_time: item.endTime })
            .eq('id', item.jobId)
            .select('id')
        )
      );
      const failed = results.filter(r => r.error).length;
      const moved = results.length - failed;

      if (failed > 0) {
        logger.error('Falha ao realocar OS conflitantes', { failed, total: results.length }, 'ConflictResolutionPanel');
      }
      if (moved > 0) {
        toast.success(`${moved} OS realocada(s)`, {
          description: plan.map(p => `${p.orderNumber} → ${p.startTime}`).join(' · '),
        });
      }
      if (failed > 0) {
        toast.error(`${failed} OS não puderam ser movidas`, {
          description: 'O banco recusou o novo horário (sobreposição ou permissão).',
        });
      }
      onResolved();
    } catch (err) {
      logger.error('Otimizacao de conflitos falhou', err, 'ConflictResolutionPanel');
      toast.error('Não foi possível otimizar os conflitos');
    } finally {
      setOptimizing(false);
    }
  };

  return (
    <Card className="border-destructive/30 bg-destructive/5 overflow-hidden animate-in fade-in slide-in-from-top-4">
      <CardHeader className="bg-destructive/10 pb-3">
        <CardTitle className="text-destructive flex items-center gap-2 text-base">
          <AlertTriangle className="h-5 w-5" />
          Conflitos de Agendamento Detectados ({conflicts.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 space-y-4">
        {conflicts.map((conflict) => (
          <div
            key={conflict.id}
            className="p-3 rounded-lg border border-destructive/20 bg-card/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="border-destructive/30 text-destructive font-mono text-[10px]">
                  {conflict.machineCode}
                </Badge>
                <span className="font-semibold text-sm">{conflict.machineName}</span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {conflict.jobs.map((job) => (
                  <div key={job.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3 text-destructive/70" />
                    <span className="font-medium text-foreground">{job.startTime} - {job.endTime}</span>
                    <span className="truncate max-w-[100px]">{job.orderNumber}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs border-destructive/30 text-destructive hover:bg-destructive/10"
                onClick={() => onResolved()}
              >
                Resolver Manualmente
              </Button>
              <Button
                variant="default"
                size="sm"
                className="h-8 text-xs bg-destructive hover:bg-destructive/90"
                onClick={handleOptimize}
                disabled={optimizing}
              >
                {optimizing
                  ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  : <Sparkles className="h-3.5 w-3.5 mr-1.5" />}
                {optimizing ? 'Realocando…' : 'Otimizar via IA'}
              </Button>
            </div>
          </div>
        ))}

        <p className="text-[10px] text-muted-foreground text-center italic">
          A otimização mantém a primeira OS de cada máquina e move as demais para o primeiro
          horário livre do dia. Os conflitos comprometem os KPIs de eficiência (OEE) e atrasam a entrega.
        </p>
      </CardContent>
    </Card>
  );
}