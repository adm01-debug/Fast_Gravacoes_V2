import { CheckCircle, BrainCircuit, Activity } from 'lucide-react';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';

export function TPMTabsList({ activeAlerts }: { activeAlerts: number }) {
  return (
    <TabsList className="glass-card p-1 flex-wrap h-auto">
      <TabsTrigger value="calendar" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
        Calendário
      </TabsTrigger>
      <TabsTrigger value="autonomous" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
        <CheckCircle className="h-4 w-4 mr-2" />
        Autônoma
      </TabsTrigger>
      <TabsTrigger value="predictive" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
        <BrainCircuit className="h-4 w-4 mr-2" />
        Preditiva IA
      </TabsTrigger>
      <TabsTrigger value="reliability" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
        <Activity className="h-4 w-4 mr-2" />
        Confiabilidade
      </TabsTrigger>
      <TabsTrigger value="list" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
        Lista
      </TabsTrigger>
      <TabsTrigger value="history" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
        Histórico
      </TabsTrigger>
      <TabsTrigger value="alerts" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
        Alertas
        {activeAlerts > 0 && (
          <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-destructive text-destructive-foreground animate-pulse">
            {activeAlerts}
          </span>
        )}
      </TabsTrigger>
      <TabsTrigger value="autonoma" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
        Autônoma
      </TabsTrigger>
      <TabsTrigger value="reports" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
        Relatórios
      </TabsTrigger>
      <TabsTrigger value="config" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
        Configurações
      </TabsTrigger>
    </TabsList>
  );
}
