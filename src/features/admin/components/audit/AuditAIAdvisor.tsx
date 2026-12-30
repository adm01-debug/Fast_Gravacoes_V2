import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { BrainCircuit, Search, Fingerprint, ShieldCheck, ShieldAlert, History, Eye } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { motion } from 'framer-motion';
import { useAuditChainVerification, useAuditTrail } from '@/features/admin/hooks/useAuditTrail';
import { derivarInsightsAuditoria, type InsightAuditoria, type TomInsight } from '@/features/admin/lib/insightsAuditoria';


const COR_POR_TOM: Record<TomInsight, string> = {
  alerta: 'text-destructive',
  ok: 'text-success',
  info: 'text-primary',
};

function iconeDoInsight(insight: InsightAuditoria) {
  const classe = `h-4 w-4 ${COR_POR_TOM[insight.tom]}`;

  switch (insight.chave) {
    case 'concentracao':
      return <Search className={classe} />;
    case 'integridade':
      return insight.tom === 'alerta' ? <ShieldAlert className={classe} /> : <ShieldCheck className={classe} />;
    case 'identidade':
      return <Fingerprint className={classe} />;
    case 'campos-criticos':
      return <Eye className={classe} />;
    case 'campo-mais-alterado':
      return <History className={classe} />;
  }
}

/** Janela analisada pelo conselho — independente dos filtros da listagem. */
const LIMITE_ENTRADAS_ANALISADAS = 100;

export function AuditAIAdvisor() {
  const { data: entradas } = useAuditTrail({ limit: LIMITE_ENTRADAS_ANALISADAS });
  const { data: verificacao, isFetching } = useAuditChainVerification(true);
  const insights = derivarInsightsAuditoria(entradas ?? [], verificacao);

  const integridade = insights.find((insight) => insight.chave === 'integridade');
  const selo = !verificacao
    ? 'LOG IMUTÁVEL'
    : verificacao.broken > 0
      ? `CADEIA QUEBRADA (${verificacao.broken})`
      : `CADEIA VERIFICADA (${verificacao.verified})`;

  return (
    <Card className="glass-card border-primary/20 bg-primary/5 overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-bold flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-primary animate-pulse" />
            Audit Intelligence Advisor
          </CardTitle>
          <Badge
            variant="outline"
            className={`text-[10px] uppercase font-bold ${verificacao && verificacao.broken > 0 ? 'border-destructive/40 text-destructive' : 'border-primary/30 text-primary'}`}
          >
            {isFetching ? 'VERIFICANDO...' : selo}
          </Badge>
        </div>
        <CardDescription>Inteligência forense e conformidade regulatória · últimas 100 entradas</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {insights.map((insight, idx) => (
          <motion.div
            key={insight.chave}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: idx * 0.1 }}
            className="flex items-start gap-3 p-3 rounded-lg bg-background/40 border border-border/50 hover:border-primary/30 transition-all duration-300 group"
          >
            <div className="mt-0.5 group-hover:scale-110 transition-transform">
              {iconeDoInsight(insight)}
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold leading-none">{insight.titulo}</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {insight.descricao}
              </p>
            </div>
          </motion.div>
        ))}
        <div className="pt-2">
          <div className="p-3 rounded-xl bg-gradient-to-r from-primary/20 via-primary/10 to-transparent flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className={`h-4 w-4 ${integridade ? COR_POR_TOM[integridade.tom] : 'text-primary'}`} />
              <span className="text-xs font-bold uppercase tracking-tighter">
                {verificacao
                  ? `Cadeia: ${verificacao.verified}/${verificacao.total_records} registros conferidos`
                  : 'Cadeia: aguardando verificação'}
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}