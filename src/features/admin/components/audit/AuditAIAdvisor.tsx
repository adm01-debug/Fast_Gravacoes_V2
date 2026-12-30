import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { BrainCircuit, Search, Fingerprint, ShieldCheck, History, Eye, AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuditChainVerification, useAuditTrail } from '@/features/admin/hooks/useAuditTrail';
import type { AuditLogEntry } from '@/lib/schemas/auditLog';

// #125 (dossie A.11): o painel mostrava quatro "insights de IA" fixos no codigo
// (inclusive um usuario ficticio, "Coordenador_01") e "Chain Health: 100% Secure"
// literal. Quem abria a trilha lia aquilo como analise forense real.
// Agora cada linha e calculada dos dados: a integridade vem de
// verify_audit_chain (hash chain no banco) e os padroes vem dos eventos da
// propria trilha. Sem dado, diz que nao ha dado.

const JANELA_MINUTOS = 5;
const LIMITE_EVENTOS = 500;

interface Insight {
  type: string;
  title: string;
  description: string;
  icon: React.ReactNode;
}

/** Agrupa por ator e devolve quem concentrou mais eventos numa janela curta. */
function atorMaisAtivo(entradas: AuditLogEntry[]): { nome: string; total: number } | null {
  const porAtor = new Map<string, number[]>();
  for (const e of entradas) {
    if (!e.actor_id) continue;
    const nome = e.actor_email || e.actor_id;
    const lista = porAtor.get(nome) ?? [];
    lista.push(new Date(e.created_at).getTime());
    porAtor.set(nome, lista);
  }

  let melhor: { nome: string; total: number } | null = null;
  for (const [nome, tempos] of porAtor) {
    tempos.sort((a, b) => a - b);
    // Maior janela deslizante de JANELA_MINUTOS: dois ponteiros, O(n).
    let inicio = 0;
    let pico = 0;
    for (let fim = 0; fim < tempos.length; fim++) {
      while (tempos[fim] - tempos[inicio] > JANELA_MINUTOS * 60_000) inicio++;
      pico = Math.max(pico, fim - inicio + 1);
    }
    if (!melhor || pico > melhor.total) melhor = { nome, total: pico };
  }
  // Um unico evento nao e padrao nenhum: exigir pelo menos 3 na janela.
  return melhor && melhor.total >= 3 ? melhor : null;
}

export function AuditAIAdvisor() {
  const chain = useAuditChainVerification(true);
  // Mesmo limite de eventos que a propria trilha carrega; filtrar nada aqui.
  const recentes = useAuditTrail({ limit: LIMITE_EVENTOS });

  const insights = useMemo<Insight[]>(() => {
    const lista: Insight[] = [];
    const entradas = recentes.data ?? [];

    // 1) Integridade da cadeia de hashes -- dado real do banco.
    if (chain.data) {
      const { total_records, verified, broken } = chain.data;
      if (broken > 0) {
        lista.push({
          type: 'integrity',
          title: 'Cadeia de integridade rompida',
          description:
            `${broken} de ${total_records} registros verificados falharam na conferência de hash. ` +
            'Isso significa que um evento foi alterado ou removido fora do fluxo normal e precisa de investigação.',
          icon: <AlertTriangle className="h-4 w-4 text-destructive" />,
        });
      } else {
        lista.push({
          type: 'integrity',
          title: 'Cadeia de integridade íntegra',
          description:
            `${verified} de ${total_records} registros conferidos: nenhum hash quebrado. ` +
            'Nenhum evento da trilha foi alterado desde que foi gravado.',
          icon: <ShieldCheck className="h-4 w-4 text-success" />,
        });
      }
    }

    // 2) Concentracao de eventos por usuario numa janela curta.
    const ator = atorMaisAtivo(entradas);
    if (ator) {
      lista.push({
        type: 'security',
        title: 'Concentração de eventos',
        description:
          `"${ator.nome}" gerou ${ator.total} eventos em menos de ${JANELA_MINUTOS} minutos. ` +
          'Volume assim costuma indicar edição em lote — vale confirmar se foi intencional.',
        icon: <Search className="h-4 w-4 text-warning" />,
      });
    }

    // 3) Campos mais alterados na janela carregada.
    const campos = new Map<string, number>();
    for (const e of entradas) {
      for (const campo of e.changed_fields ?? []) {
        campos.set(campo, (campos.get(campo) ?? 0) + 1);
      }
    }
    const topCampo = [...campos.entries()].sort((a, b) => b[1] - a[1])[0];
    if (topCampo) {
      lista.push({
        type: 'forensics',
        title: 'Campo mais alterado',
        description:
          `"${topCampo[0]}" foi alterado ${topCampo[1]} ${topCampo[1] === 1 ? 'vez' : 'vezes'} ` +
          `nos últimos ${entradas.length} eventos carregados.`,
        icon: <Eye className="h-4 w-4 text-purple-500" />,
      });
    }

    // 4) Volume e rastro de autoria.
    if (entradas.length > 0) {
      const semAtor = entradas.filter(e => !e.actor_id).length;
      lista.push({
        type: 'compliance',
        title: 'Rastro de autoria',
        description:
          semAtor === 0
            ? `Todos os ${entradas.length} eventos recentes têm autor identificado, como exige a trilha de auditoria.`
            : `${semAtor} de ${entradas.length} eventos recentes estão sem autor identificado.`,
        icon: <Fingerprint className={semAtor === 0 ? 'h-4 w-4 text-blue-500' : 'h-4 w-4 text-warning'} />,
      });
    }

    return lista;
  }, [chain.data, recentes.data]);

  const carregando = chain.isLoading || recentes.isLoading;
  const falhou = chain.isError || recentes.isError;

  // Percentual real; nunca um "100% Secure" fixo.
  const percentualIntegro = chain.data && chain.data.total_records > 0
    ? Math.round((chain.data.verified / chain.data.total_records) * 100)
    : null;

  return (
    <Card className="glass-card border-primary/20 bg-primary/5 overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-bold flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-primary" />
            Audit Intelligence Advisor
          </CardTitle>
          <Badge variant="outline" className="text-[10px] uppercase font-bold border-primary/30 text-primary">Immutable Log</Badge>
        </div>
        <CardDescription>Integridade e padrões calculados a partir da trilha</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {carregando && (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        )}

        {!carregando && falhou && (
          <p className="text-sm text-destructive">
            Não foi possível calcular a análise: a trilha ou a verificação de integridade não respondeu.
          </p>
        )}

        {!carregando && !falhou && insights.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhum evento na trilha ainda — não há padrão para analisar.
          </p>
        )}

        {!carregando && !falhou && insights.map((insight, idx) => (
          <div
            key={insight.type}
            className="flex items-start gap-3 p-3 rounded-lg bg-background/40 border border-border/50 hover:border-primary/30 transition-all duration-300 group"
            style={{ transitionDelay: `${idx * 40}ms` }}
          >
            <div className="mt-0.5 group-hover:scale-110 transition-transform">
              {insight.icon}
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold leading-none">{insight.title}</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {insight.description}
              </p>
            </div>
          </div>
        ))}

        <div className="pt-2">
          <div className="p-3 rounded-xl bg-gradient-to-r from-primary/20 via-primary/10 to-transparent flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-primary" />
              <span className="text-xs font-bold uppercase tracking-tighter">
                {percentualIntegro === null
                  ? 'Chain Health: sem dados'
                  : `Chain Health: ${percentualIntegro}% íntegro`}
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
