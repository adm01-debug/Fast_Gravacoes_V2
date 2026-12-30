import { useState } from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAbnormalidadesAutonomas, type AbnormalidadeAutonoma } from '@/hooks/useManutencaoAutonoma';
import { useRBAC } from '@/features/auth';
import { EncerrarAbnormalidadeDialog } from './EncerrarAbnormalidadeDialog';

const JANELAS = [
  { valor: '7', rotulo: 'Últimos 7 dias' },
  { valor: '15', rotulo: 'Últimos 15 dias' },
  { valor: '30', rotulo: 'Últimos 30 dias' },
  { valor: '90', rotulo: 'Últimos 90 dias' },
] as const;

function dataHora(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/**
 * Abnormalidades da manutenção autônoma (A.4.62 / g18).
 *
 * Lê `public.listar_abnormalidades_autonomas(p_dias)`, criada em
 * 20261207170000 e nunca chamada por nenhuma tela — era a única função do
 * subsistema e existia em produção sem porta de entrada. A RPC é
 * SECURITY INVOKER: a RLS da tabela continua valendo, então a gestão vê todas
 * as ocorrências e o operador vê as próprias.
 *
 * O encerramento só aparece para gestor e admin: a policy de UPDATE
 * ("Autor ou gestao atualiza registro autonomo") não inclui o coordenador, que
 * vê o painel mas não pode salvar.
 */
export function AutonomousAbnormalitiesPanel() {
  const [dias, setDias] = useState('7');
  const [emEncerramento, setEmEncerramento] = useState<AbnormalidadeAutonoma | null>(null);
  const { isManager, isAdmin } = useRBAC();
  const podeEncerrar = isManager || isAdmin;
  const { data, isLoading, error } = useAbnormalidadesAutonomas(Number(dias));

  return (
    <Card className="glass-card">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden="true" />
              Abnormalidades da manutenção autônoma
            </CardTitle>
            <CardDescription>
              O que os operadores marcaram como “Não OK” na rotina da máquina. Cada linha é um
              checklist registrado com pelo menos um item fora do padrão.
            </CardDescription>
          </div>

          <Select value={dias} onValueChange={setDias}>
            <SelectTrigger className="w-[180px]" aria-label="Janela de dias">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {JANELAS.map((j) => (
                <SelectItem key={j.valor} value={j.valor}>{j.rotulo}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>

      <CardContent>
        {isLoading && (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <AlertTitle>Não foi possível ler as abnormalidades</AlertTitle>
            <AlertDescription>{error instanceof Error ? error.message : 'Erro desconhecido.'}</AlertDescription>
          </Alert>
        )}

        {!isLoading && !error && (data ?? []).length === 0 && (
          <EmptyState
            icon={<ShieldCheck className="h-8 w-8" aria-hidden="true" />}
            title="Nenhuma abnormalidade na janela"
            description="Nenhum checklist de manutenção autônoma registrou item fora do padrão no período escolhido."
          />
        )}

        {!isLoading && !error && (data ?? []).length > 0 && (
          <>
            <div className="mb-3">
              <Badge variant="destructive">
                {(data ?? []).length} {(data ?? []).length === 1 ? 'ocorrência' : 'ocorrências'}
              </Badge>
            </div>
            <div className="overflow-x-auto">
              <Table caption="Anormalidades da manutencao autonoma">
                <TableHeader>
                  <TableRow>
                    <TableHead>Quando</TableHead>
                    <TableHead>Máquina</TableHead>
                    <TableHead>Observação do operador</TableHead>
                    {podeEncerrar && <TableHead className="text-right">Ação</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data ?? []).map((linha) => (
                    <TableRow key={linha.check_id}>
                      <TableCell className="whitespace-nowrap">{dataHora(linha.completed_at)}</TableCell>
                      <TableCell className="font-medium">{linha.machine_name}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {linha.notes?.trim() ? linha.notes : 'sem observação'}
                      </TableCell>
                      {podeEncerrar && (
                        <TableCell className="text-right">
                          <Button size="sm" variant="outline" onClick={() => setEmEncerramento(linha)}>
                            Encerrar
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>

      {emEncerramento && (
        <EncerrarAbnormalidadeDialog
          key={emEncerramento.check_id}
          abnormalidade={emEncerramento}
          aoFechar={() => setEmEncerramento(null)}
        />
      )}
    </Card>
  );
}
