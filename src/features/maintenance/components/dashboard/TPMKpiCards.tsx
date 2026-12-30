import { Wrench, AlertTriangle, CheckCircle, Clock, CalendarCheck } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { useTPM } from '../../hooks/useTPM';

export function TPMKpiCards({ stats }: { stats: ReturnType<typeof useTPM>['stats'] }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
      <Card className="glass-card hover-lift stagger-1 hover:shadow-glow-primary hover:border-primary/30 transition-all duration-300 group">
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-xl bg-primary/10 group-hover:bg-primary/20 group-hover:shadow-glow-primary transition-all duration-300">
              <CalendarCheck className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Agendadas</p>
              <p className="text-2xl font-bold text-title gradient-text">{stats.totalScheduled}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card hover-lift stagger-2 hover:shadow-[0_0_20px_hsl(210_90%_50%/0.3)] hover:border-blue-500/30 transition-all duration-300 group">
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-xl bg-blue-500/10 group-hover:bg-blue-500/20 group-hover:shadow-[0_0_15px_hsl(210_90%_50%/0.4)] transition-all duration-300">
              <Wrench className="h-6 w-6 text-blue-500" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Vence Hoje</p>
              <p className="text-2xl font-bold text-title text-blue-500">{stats.dueToday}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card hover-lift stagger-3 hover:shadow-[0_0_20px_hsl(38_92%_50%/0.3)] hover:border-warning/30 transition-all duration-300 group">
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-xl bg-warning/10 group-hover:bg-warning/20 group-hover:shadow-[0_0_15px_hsl(38_92%_50%/0.4)] transition-all duration-300">
              <Clock className="h-6 w-6 text-warning" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Próximos 7 dias</p>
              <p className="text-2xl font-bold text-title text-warning">{stats.upcoming7Days}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card hover-lift stagger-4 hover:shadow-glow-primary hover:border-primary/30 transition-all duration-300 group">
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-xl bg-primary/10 group-hover:bg-primary/20 group-hover:shadow-glow-primary transition-all duration-300">
              <AlertTriangle className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Atrasadas</p>
              <p className="text-2xl font-bold text-title text-primary">{stats.overdue}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card hover-lift stagger-5 hover:shadow-glow-success hover:border-success/30 transition-all duration-300 group">
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-xl bg-success/10 group-hover:bg-success/20 group-hover:shadow-glow-success transition-all duration-300">
              <CheckCircle className="h-6 w-6 text-success" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Concluídas/Mês</p>
              <p className="text-2xl font-bold text-title text-success">{stats.completedThisMonth}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
