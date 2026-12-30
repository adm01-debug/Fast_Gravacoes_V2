import { useStuckJobsDetection, useJobNavigation } from '@/features/jobs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertCircle, ArrowRight, Clock } from 'lucide-react';
import { JobDetailsModal } from '@/components/jobs/JobDetailsModal';
import { useMemo, useState } from 'react';
import { DbJob } from '@/features/jobs';
import { motion } from 'framer-motion';
import { useHighlightAfterClose } from '@/hooks/use-highlight-after-close';

export function StuckJobsPanel() {
  const { stuckJobs, hasStuckJobs } = useStuckJobsDetection();
  const [selectedJob, setSelectedJob] = useState<DbJob | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  // A.18.138: ao fechar o detalhe, a linha investigada volta ao foco.
  useHighlightAfterClose(isModalOpen, selectedJob?.id);

  // Abrir a OS parada e a unica acao do painel: tanto a linha inteira quanto o
  // botao "Investigar" chamam isto.
  const investigar = (job: DbJob) => {
    setSelectedJob(job);
    setIsModalOpen(true);
  };

  // A.18.137: anterior/proximo percorrem as OS listadas no painel.
  const visibleJobs = useMemo(() => stuckJobs.slice(0, 3).map((s) => s.job), [stuckJobs]);
  const jobNavigation = useJobNavigation(visibleJobs, selectedJob, setSelectedJob);

  if (!hasStuckJobs) return null;

  return (
    <Card className="glass-card border-destructive/20 bg-destructive/5">
      <JobDetailsModal
        job={selectedJob}
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        {...jobNavigation}
      />

      <CardHeader className="pb-3 pt-4 px-4">
        <CardTitle className="text-sm text-title flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-destructive/20">
              <AlertCircle className="h-4 w-4 text-destructive" />
            </div>
            <span className="text-destructive font-black uppercase tracking-widest text-[11px]">Risco: Jobs Parados</span>
          </div>
          <div className="flex items-center gap-1.5">
             <Badge variant="outline" className="h-5 px-1.5 text-[11px] font-black bg-destructive/10 text-destructive border-destructive/20 uppercase">Ação Requerida</Badge>
             <Badge variant="destructive" className="h-5 px-1.5 text-[10px] animate-pulse">
               {stuckJobs.length} {stuckJobs.length === 1 ? 'Job' : 'Jobs'}
             </Badge>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4">
        <div className="space-y-2">
          {stuckJobs.slice(0, 3).map((stuck, idx) => (
            <motion.div
              key={stuck.job.id}
              data-focus-id={stuck.job.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.1 }}
              className="flex items-center justify-between p-2.5 rounded-lg bg-background/50 border border-destructive/30 hover:border-destructive/50 transition-colors group cursor-pointer"
              onClick={() => investigar(stuck.job)}
            >
              <div className="flex items-center gap-3">
                <div className="flex flex-col items-center">
                   <Clock className="h-4 w-4 text-destructive" />
                   <span className="text-[10px] font-bold text-destructive">{Math.round(stuck.hoursInProduction)}h</span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground truncate">{stuck.job.order_number}</p>
                  <p className="text-[10px] text-muted-foreground truncate">{stuck.job.client}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="hidden sm:block text-right pr-2 border-r border-border/50">
                  <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">Tempo</p>
                  <p className="text-xs font-mono">{Math.round(stuck.hoursInProduction)}h em prod.</p>
                </div>
                {/* Sem onClick o botao so funcionava porque o clique borbulhava para a
                    linha; pelo teclado e para quem le o codigo era um botao morto.
                    Agora ele abre a OS por conta propria e stopPropagation evita que a
                    linha dispare a mesma abertura duas vezes. */}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 text-[10px] font-black uppercase text-destructive opacity-50 group-hover:opacity-100 group-hover:bg-destructive/10 gap-1"
                  aria-label={`Investigar OS ${stuck.job.order_number}`}
                  onClick={(e) => { e.stopPropagation(); investigar(stuck.job); }}
                >
                  Investigar <ArrowRight className="h-3 w-3" />
                </Button>
              </div>
            </motion.div>
          ))}

          {stuckJobs.length > 3 && (
            <p className="text-[10px] text-center text-muted-foreground pt-1">
              + {stuckJobs.length - 3} jobs adicionais com alerta de atraso
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
