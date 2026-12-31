import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useWebVitals, type WebVitalsPeriod } from "@/hooks/useWebVitals";
import { WEB_VITALS, type WebVitalName } from "@/lib/telemetrySummary";

const ROTULOS: Record<WebVitalName, { rotulo: string; formatar: (v: number) => string }> = {
  LCP: { rotulo: "Carregamento (LCP)", formatar: (v) => `${(v / 1000).toFixed(2)}s` },
  INP: { rotulo: "Resposta ao toque (INP)", formatar: (v) => `${v.toFixed(0)}ms` },
  CLS: { rotulo: "Estabilidade da tela (CLS)", formatar: (v) => v.toFixed(3) },
};

/** Etapa 075: médias medidas no navegador e gravadas por `src/lib/webVitals.ts`. */
export function WebVitalsCard(period: WebVitalsPeriod) {
  const { data, isLoading, isError } = useWebVitals(period);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-black uppercase tracking-widest">Velocidade Percebida (Web Vitals)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <p className="text-sm text-muted-foreground" role="status">Carregando medições...</p>
        ) : isError || !data ? (
          <p className="text-sm text-destructive" role="alert">Não foi possível carregar as medições de velocidade.</p>
        ) : data.samples === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma medição de velocidade no período selecionado.</p>
        ) : (
          <>
            {WEB_VITALS.map((v) => {
              const media = data.averages[v];
              return (
                <div key={v} className="flex justify-between items-center border-b pb-2">
                  <span className="text-sm">{ROTULOS[v].rotulo}</span>
                  <span className="font-bold font-mono">{media === null ? "—" : ROTULOS[v].formatar(media)}</span>
                </div>
              );
            })}
            <p className="text-xs text-muted-foreground leading-tight pt-2">
              Média de {data.samples} medições feitas no navegador dos usuários.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
