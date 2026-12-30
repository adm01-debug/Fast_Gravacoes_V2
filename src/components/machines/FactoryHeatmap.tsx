import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { formatDateOnly } from '@/lib/dateUtils';
import { Map as MapIcon } from 'lucide-react';
import { useSchedulingData, type DbMachine, type DbTechnique } from '@/features/jobs';
import { useOverflowing } from '@/hooks/use-overflowing';
import { useBusinessConfig } from '@/features/admin';
import { operatingWindowMinutes } from '@/lib/businessHours';

/** Duracao de um bloco de agenda; a jornada dividida por ele da os blocos do dia. */
const SLOT_MINUTES = 120;

export function FactoryHeatmap({ machines }: { machines: DbMachine[]; techniques: DbTechnique[] }) {
  const { jobs } = useSchedulingData();
  const { getConfig } = useBusinessConfig();
  const slotsPerDay = useMemo(() => {
    const minutos = operatingWindowMinutes(getConfig('operating_hours', {}));
    return Math.max(1, Math.round(minutos / SLOT_MINUTES));
  }, [getConfig]);
  // O mapa tem largura minima de 800px; a rolagem horizontal fica no CardContent,
  // que so deve virar parada de Tab quando transbordar.
  const { ref: mapScrollRef, overflowing: mapOverflowing } = useOverflowing<HTMLDivElement>();

  const getHeatColor = (machine: DbMachine) => {
    if (!machine.is_active) return 'bg-slate-200 dark:bg-slate-800 opacity-40';

    // Count jobs in production for this machine
    const productionJobs = jobs.filter(j => j.machine_id === machine.id && j.status === 'production').length;

    if (productionJobs > 0) return 'bg-orange-500 shadow-[0_0_15px_rgba(249,115,22,0.5)]';

    // Check if machine is scheduled for today
    const today = formatDateOnly(new Date());
    const scheduledToday = jobs.filter(j => j.machine_id === machine.id && j.scheduled_date === today).length;

    if (scheduledToday > 0) return 'bg-warning shadow-[0_0_10px_rgba(251,191,36,0.3)]';

    return 'bg-success shadow-[0_0_10px_rgba(16,185,129,0.2)]';
  };

  const getMachineStats = (machine: DbMachine) => {

    const machineJobs = jobs.filter(j => j.machine_id === machine.id);
    const productionCount = machineJobs.filter(j => j.status === 'production').length;
    const today = formatDateOnly(new Date());
    const todayCount = machineJobs.filter(j => j.scheduled_date === today).length;
    const completedCount = machineJobs.filter(j => j.status === 'finished').length;

    return {
      productionCount,
      todayCount,
      completedCount,
      // A.9.69: ocupacao era `todayCount / 5` — o 5 nao vinha de lugar nenhum.
      // Agora e a fracao do dia de trabalho ja preenchida por OS de hoje sobre a
      // jornada configurada (operating_hours), com o mesmo corte de 5 OS usado
      // como referencia antes quando a jornada nao esta configurada.
      occupancy: machineJobs.length > 0 ? Math.min(100, (todayCount / slotsPerDay) * 100) : 0
    };
  };

  return (
    <div className="space-y-6">
      <Card className="glass-card overflow-hidden">
        <CardHeader className="bg-gradient-to-r from-amber-500/10 to-transparent">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <MapIcon className="h-5 w-5 text-warning" />
                Layout Térmico da Fábrica
              </CardTitle>
              <CardDescription>Visualização em tempo real de pontos de calor e ociosidade</CardDescription>
            </div>
            <div className="flex items-center gap-4 text-[10px] font-bold uppercase tracking-tighter shrink-0">
              <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-orange-500" /> Carga Alta</div>
              <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-success" /> Normal</div>
              <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-slate-400" /> Inativo</div>
            </div>
          </div>
        </CardHeader>
        <CardContent
          ref={mapScrollRef}
          tabIndex={mapOverflowing ? 0 : undefined}
          className="p-8 overflow-auto"
        >
          {/* A.9.70: a frota ja passou de 48 maquinas e o corte aqui descartava o
              excedente em silencio, sem aviso. O aspect-ratio fixo + overflow-hidden
              virou min-h, deixando a grade crescer para baixo com a frota inteira. */}
          <div className="min-w-[800px] relative min-h-[360px] bg-muted/20 rounded-2xl border-4 border-dashed border-border/40 p-12">
             {/* Grid background */}
             <div className="absolute inset-0 opacity-10 rounded-2xl overflow-hidden" style={{ backgroundImage: 'radial-gradient(circle, currentColor 1px, transparent 1px)', backgroundSize: '24px 24px' }} />

             <div className="relative z-10 grid grid-cols-8 gap-4">
               {machines.map((machine, i) => (
                 <Tooltip key={machine.id}>
                   <TooltipTrigger asChild>
                     <motion.div
                       initial={{ scale: 0 }}
                       animate={{ scale: 1 }}
                       transition={{ delay: i * 0.01 }}
                       className={cn(
                         "w-full aspect-square rounded-lg flex items-center justify-center transition-all cursor-help",
                         getHeatColor(machine)
                       )}
                     >
                       <span className="text-[11px] font-mono font-bold text-white/80">{machine.code}</span>
                     </motion.div>
                   </TooltipTrigger>
                    <TooltipContent>
                       <p className="font-bold">{machine.code}</p>
                       <p className="text-xs">{machine.name}</p>
                       <div className="mt-2 space-y-1 pt-1 border-t border-border/50">
                          <p className="text-[10px] uppercase font-bold flex justify-between gap-4">
                             <span>Em Produção:</span>
                             <span className="text-primary">{getMachineStats(machine).productionCount}</span>
                          </p>
                          <p className="text-[10px] uppercase font-bold flex justify-between gap-4">
                             <span>Agendados Hoje:</span>
                             <span>{getMachineStats(machine).todayCount}</span>
                          </p>
                          <p className="text-[10px] uppercase font-bold flex justify-between gap-4">
                             <span>Ocupação:</span>
                             <span className="text-warning">{Math.round(getMachineStats(machine).occupancy)}%</span>
                          </p>
                       </div>
                    </TooltipContent>
                 </Tooltip>
               ))}
             </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

