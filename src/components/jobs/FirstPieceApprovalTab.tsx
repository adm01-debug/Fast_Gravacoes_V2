import { useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { StoredEvidenceImage } from '@/components/common/StoredEvidenceImage';
import { CheckCircle2, Clock, ScanEye, XCircle } from 'lucide-react';
import { useAuth } from '@/features/auth';
import {
  useDecidirPrimeiraPeca,
  usePrimeiraPeca,
  type PrimeiraPeca,
} from '@/features/jobs/hooks/useFirstPieceApproval';

interface FirstPieceApprovalTabProps {
  jobId: string;
}

const APARENCIA: Record<PrimeiraPeca['status'], { rotulo: string; classe: string; icone: React.ReactNode }> = {
  pendente: { rotulo: 'Aguardando aprovação', classe: 'bg-warning/10 text-warning border-warning/30', icone: <Clock className="h-3.5 w-3.5" /> },
  aprovada: { rotulo: 'Aprovada', classe: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30', icone: <CheckCircle2 className="h-3.5 w-3.5" /> },
  reprovada: { rotulo: 'Reprovada', classe: 'bg-destructive/10 text-destructive border-destructive/30', icone: <XCircle className="h-3.5 w-3.5" /> },
};

/**
 * FAST[17]: histórico da primeira peça da OS e o painel de decisão.
 * A aprovação é da coordenação — a policy do banco só deixa coordinator e
 * manager gravarem a decisão, e aqui a mesma regra esconde os botões.
 */
export function FirstPieceApprovalTab({ jobId }: FirstPieceApprovalTabProps) {
  const { role } = useAuth();
  const { registros, vigente, isLoading, error } = usePrimeiraPeca(jobId);
  const decidir = useDecidirPrimeiraPeca();

  const [reprovando, setReprovando] = useState<PrimeiraPeca | null>(null);
  const [motivo, setMotivo] = useState('');

  const podeDecidir = (role === 'coordinator' || role === 'manager') && vigente?.status === 'pendente';

  const fecharReprovacao = () => {
    setReprovando(null);
    setMotivo('');
  };

  const confirmarReprovacao = () => {
    if (!reprovando || !motivo.trim()) return;
    decidir.mutate(
      { id: reprovando.id, aprovada: false, motivo },
      { onSuccess: fecharReprovacao },
    );
  };

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Carregando primeira peça…</p>;
  }
  if (error) {
    return <p className="text-sm text-destructive">Não foi possível carregar a primeira peça desta OS.</p>;
  }
  if (registros.length === 0) {
    return (
      <Card className="glass-card">
        <CardContent className="py-6 flex items-center gap-3 text-sm text-muted-foreground">
          <ScanEye className="h-5 w-5 text-primary" />
          O operador ainda não registrou a primeira peça. Sem a peça aprovada a OS não pode ser concluída.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="glass-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ScanEye className="h-5 w-5 text-primary" />
              Primeira peça
            </CardTitle>
            {vigente && (
              <Badge variant="outline" className={APARENCIA[vigente.status].classe}>
                {APARENCIA[vigente.status].icone}
                <span className="ml-1">{APARENCIA[vigente.status].rotulo}</span>
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            A produção só fecha depois da peça aprovada — é o portão de entrada do lote.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {podeDecidir && vigente && (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={decidir.isPending}
                onClick={() => decidir.mutate({ id: vigente.id, aprovada: true })}
              >
                <CheckCircle2 className="h-4 w-4 mr-2" />
                Aprovar peça
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={decidir.isPending}
                onClick={() => setReprovando(vigente)}
              >
                <XCircle className="h-4 w-4 mr-2" />
                Reprovar
              </Button>
            </div>
          )}

          {registros.map((peca) => {
            const aparencia = APARENCIA[peca.status];
            return (
              <div key={peca.id} className="rounded-lg border border-border/60 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="outline" className={aparencia.classe}>
                    {aparencia.icone}
                    <span className="ml-1">{aparencia.rotulo}</span>
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    Registrada em {format(new Date(peca.registrado_em), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {peca.fotos.map((foto) => (
                    <StoredEvidenceImage
                      key={foto}
                      stored={foto}
                      bucket="production-photos"
                      alt="Foto da primeira peça"
                      className="h-24 w-24 rounded-md object-cover border border-border"
                    />
                  ))}
                </div>
                {peca.observacao && (
                  <p className="text-sm whitespace-pre-line">{peca.observacao}</p>
                )}
                {peca.status === 'reprovada' && peca.motivo_reprovacao && (
                  <p className="text-sm text-destructive">
                    Motivo da reprovação: {peca.motivo_reprovacao}
                  </p>
                )}
                {peca.decidido_em && (
                  <p className="text-xs text-muted-foreground">
                    Decidida em {format(new Date(peca.decidido_em), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                  </p>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Dialog open={!!reprovando} onOpenChange={(aberto) => { if (!aberto) fecharReprovacao(); }}>
        <DialogContent className="sm:max-w-[460px] bg-card border-border">
          <DialogHeader>
            <DialogTitle>Reprovar primeira peça</DialogTitle>
            <DialogDescription>
              Explique o que precisa ser corrigido. O operador registra uma nova peça depois do ajuste.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="motivo-reprovacao">Motivo</Label>
            <Textarea
              id="motivo-reprovacao"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex.: cor fora do padrão do Pantone aprovado"
              maxLength={500}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={fecharReprovacao}>Cancelar</Button>
            <Button
              variant="destructive"
              onClick={confirmarReprovacao}
              disabled={!motivo.trim() || decidir.isPending}
            >
              Reprovar peça
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
