import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, ShieldAlert, Fingerprint, RefreshCw, Loader2 } from 'lucide-react';
import { useAuditChainVerification } from '@/features/admin/hooks/useAuditTrail';

/**
 * A.6.16/A.6.17/A.6.18: este card mostrava tres "blocos" com hash escrito no
 * codigo (0x3f2a...9b1e), "Sync Speed 12 ms" e "Audit Ready SLA 100%" — numeros
 * inventados sobre integridade, que e justamente a informacao que o auditor
 * confere. Agora ele chama `verify_audit_chain`, que recalcula o hash de cada
 * registro e confere o encadeamento previous_hash -> hash no proprio banco.
 * Sem verificacao feita, o card diz que nao foi conferido.
 */
export function BlockchainIntegrityCard() {
  const { data, isFetching, isError, refetch } = useAuditChainVerification();

  const conferido = data !== undefined;
  const semHash = data ? Math.max(0, data.total_records - data.verified - data.broken) : 0;
  const integral = data ? data.broken === 0 : null;

  return (
    <Card className="glass-card border-primary/20 bg-primary/5">
      <CardHeader>
        <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
          <Fingerprint className="h-4 w-4 text-primary" />
          Integridade da trilha de auditoria
        </CardTitle>
        <CardDescription>Hash de cada registro recalculado e encadeamento conferido no banco</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isError ? (
          <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3">
            <ShieldAlert className="h-4 w-4 text-destructive mt-0.5" />
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Não foi possível verificar a cadeia agora. O resultado anterior não é exibido para não passar
              segurança que não foi conferida.
            </p>
          </div>
        ) : !conferido ? (
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            A cadeia ainda não foi conferida nesta sessão. Clique em verificar para recalcular os hashes.
          </p>
        ) : (
          <>
            <div
              className={
                integral
                  ? 'rounded-xl border border-success/20 bg-success/10 p-3'
                  : 'rounded-xl border border-destructive/30 bg-destructive/10 p-3'
              }
            >
              <div className="flex items-center gap-2 mb-1">
                {integral ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-success" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5 text-destructive" />
                )}
                <span className={integral ? 'text-[10px] font-black text-success uppercase' : 'text-[10px] font-black text-destructive uppercase'}>
                  {integral ? 'Cadeia íntegra' : `${data.broken} registro(s) fora da cadeia`}
                </span>
              </div>
              <p className="text-[10px] text-muted-foreground">
                {data.verified} de {data.total_records} registros conferidos
                {data.first_broken_id ? ` · primeiro problema: ${data.first_broken_id}` : ''}
              </p>
            </div>
            {semHash > 0 && (
              <Badge variant="outline" className="text-[11px]">
                {semHash} registro(s) do lote sem hash — anteriores à trilha encadeada
              </Badge>
            )}
          </>
        )}

        <Button size="sm" variant="outline" className="w-full" onClick={() => refetch()} disabled={isFetching}>
          {isFetching ? (
            <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5 mr-2" />
          )}
          {conferido ? 'Verificar de novo' : 'Verificar cadeia'}
        </Button>
      </CardContent>
    </Card>
  );
}
