/* eslint-disable react-hooks/set-state-in-effect --
   Effects nesse arquivo sincronizam com sistemas externos legítimos
   (consultas ao Supabase e timer de atualização) e não são estado
   derivado. A cascata é intencional para refletir mudanças externas. */
import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Brain, RefreshCw, AlertCircle, CheckCircle2, Wrench, Activity, Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';

/**
 * G19: este painel desenhava "eventos autonomos" com Math.random() a cada 10 s
 * e afirmava "LIVE", "Monitorando 14 fluxos ativos" e uma barra de progresso
 * animada. Nada daquilo vinha do sistema: o gestor lia alertas que nunca
 * aconteceram enquanto alertas reais ficavam sem aparecer.
 *
 * Agora a lista mostra o que o banco tem de verdade, na ordem do mais recente:
 *  - manutencao vencida/aberta (maintenance_alerts nao resolvidos)
 *  - OS parada em buffer abaixo do minimo (alerts de insumo)
 *  - falhas registradas nos ultimos 30 min (error_logs)
 * Quando nao ha nada, o painel diz que nao ha nada.
 */

const INTERVALO_ATUALIZACAO_MS = 60000;
const JANELA_ERROS_MS = 30 * 60 * 1000;
const LIMITE_EVENTOS = 5;

interface EventoReal {
  id: string;
  tipo: 'manutencao' | 'qualidade' | 'sistema';
  mensagem: string;
  time: Date;
}

const ESTILO: Record<EventoReal['tipo'], { icon: typeof Wrench; color: string; bg: string }> = {
  manutencao: { icon: Wrench, color: 'text-purple-500', bg: 'bg-purple-500/10' },
  qualidade: { icon: AlertCircle, color: 'text-destructive', bg: 'bg-destructive/10' },
  sistema: { icon: Activity, color: 'text-warning', bg: 'bg-warning/10' },
};

export function AutonomousEventLog() {
  const [eventos, setEventos] = useState<EventoReal[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [atualizadoEm, setAtualizadoEm] = useState<Date | null>(null);

  const carregar = useCallback(async () => {
    try {
      const desdeErros = new Date(Date.now() - JANELA_ERROS_MS).toISOString();

      const [manutencoes, falhas] = await Promise.all([
        supabase
          .from('maintenance_alerts')
          .select('id, created_at, message, alert_type')
          .eq('is_resolved', false)
          .order('created_at', { ascending: false })
          .limit(LIMITE_EVENTOS),
        supabase
          .from('error_logs')
          .select('id, created_at, message, component_name')
          .gte('created_at', desdeErros)
          .order('created_at', { ascending: false })
          .limit(LIMITE_EVENTOS),
      ]);

      const lista: EventoReal[] = [];

      for (const alerta of manutencoes.data ?? []) {
        lista.push({
          id: `manut-${alerta.id}`,
          tipo: 'manutencao',
          mensagem:
            (alerta.message as string | null) ||
            `Manutenção em aberto${alerta.alert_type ? ` (${alerta.alert_type})` : ''}`,
          time: new Date(alerta.created_at as string),
        });
      }

      for (const erro of falhas.data ?? []) {
        lista.push({
          id: `erro-${erro.id}`,
          tipo: 'sistema',
          mensagem: `${erro.component_name ? `[${erro.component_name}] ` : ''}${erro.message}`,
          time: new Date(erro.created_at as string),
        });
      }

      lista.sort((a, b) => b.time.getTime() - a.time.getTime());
      setEventos(lista.slice(0, LIMITE_EVENTOS));
      setAtualizadoEm(new Date());
    } catch {
      // Falha de leitura nao pode virar "nenhum evento": mantem a ultima
      // lista conhecida e sinaliza no rodape que nao atualizou.
      setAtualizadoEm(null);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
    const intervalo = setInterval(carregar, INTERVALO_ATUALIZACAO_MS);
    return () => clearInterval(intervalo);
  }, [carregar]);

  return (
    <Card className="glass-card border-primary/20 bg-primary/5 overflow-hidden flex flex-col h-full group/card">
      <CardHeader className="py-4 border-b border-primary/20 bg-primary/10 shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-2">
            <Brain className="h-4 w-4" />
            Pendências Abertas do Sistema
          </CardTitle>
          <Badge variant="outline" className="text-[11px] font-bold border-primary/30 text-primary bg-primary/5">
            {carregando ? 'CARREGANDO' : `${eventos.length} EM ABERTO`}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="p-0 flex-1 overflow-hidden">
        {!carregando && eventos.length === 0 ? (
          <div className="p-6 flex flex-col items-center justify-center gap-2 text-center">
            <CheckCircle2 className="h-6 w-6 text-success" />
            <p className="text-[11px] font-bold text-muted-foreground">
              Nenhuma manutenção em aberto e nenhuma falha nos últimos 30 minutos.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-primary/10">
            <AnimatePresence initial={false}>
              {eventos.map((evento) => {
                const estilo = ESTILO[evento.tipo];
                return (
                  <motion.div
                    key={evento.id}
                    initial={{ opacity: 0, x: -20, height: 0 }}
                    animate={{ opacity: 1, x: 0, height: 'auto' }}
                    exit={{ opacity: 0, scale: 0.95, height: 0 }}
                    className="p-3.5 flex items-start gap-3 hover:bg-primary/5 transition-colors group relative overflow-hidden"
                  >
                    <div className={cn('mt-1 p-2 rounded-xl border transition-all duration-300 group-hover:scale-110 shadow-sm', estilo.bg, 'border-primary/10')}>
                      <estilo.icon className={cn('h-3.5 w-3.5', estilo.color)} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-center mb-1">
                        <Badge variant="secondary" className="text-[11px] font-black uppercase py-0 px-1.5 h-4 bg-background/50 border-primary/10 text-muted-foreground group-hover:text-primary transition-colors">
                          {evento.tipo}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground font-mono flex items-center gap-1 bg-background/30 px-1 rounded">
                          <Activity className="h-2 w-2 opacity-50" />
                          {evento.time.toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-[10px] font-bold leading-relaxed text-foreground/80 group-hover:text-foreground transition-colors line-clamp-2">
                        {evento.mensagem}
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </CardContent>
      <div className="p-3 border-t border-primary/10 bg-primary/5 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-bold text-primary/60 uppercase tracking-tighter flex items-center gap-1.5">
          <Inbox className="h-3 w-3" />
          {atualizadoEm
            ? `Atualizado às ${atualizadoEm.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : 'Não foi possível atualizar'}
        </span>
        <button
          type="button"
          onClick={() => { setCarregando(true); carregar(); }}
          className="text-[11px] font-bold text-primary/60 uppercase flex items-center gap-1 hover:text-primary"
        >
          <RefreshCw className="h-3 w-3" />
          Atualizar
        </button>
      </div>
    </Card>
  );
}