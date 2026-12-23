import { useState } from 'react';
import { AlertTriangle, CheckCircle2, History } from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { AutonomousChecklistForm } from '@/features/maintenance/components/AutonomousChecklistForm';
import { AutonomousAbnormalitiesPanel } from '@/features/maintenance/components/AutonomousAbnormalitiesPanel';
import { AutonomousChecklistTemplatesManager } from '@/features/maintenance/components/AutonomousChecklistTemplatesManager';
import { CorrigirRegistroAutonomoDialog } from '@/features/maintenance/components/CorrigirRegistroAutonomoDialog';
import { useRegistrosAutonomos, type RegistroAutonomo } from '@/hooks/useManutencaoAutonoma';
import { resumoRespostas } from '@/lib/manutencaoAutonoma';
import { ROUTE_LABELS } from '@/lib/routeLabels';
import { useAuth, useRBAC } from '@/features/auth';
import { usePageTitle } from '@/hooks/usePageTitle';

function dataHora(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/**
 * Manutenção autônoma — a porta de entrada do subsistema criado em
 * 20261207170000_g18_manutencao_autonoma.sql (A.4.62).
 *
 * As duas tabelas e a RPC estão em produção (conferido no snapshot do banco
 * vivo na branch `contexto`) e nenhuma tela as alcançava: o operador não tinha
 * onde registrar a rotina que faz na máquina, e a gestão não tinha onde ver as
 * abnormalidades que essa rotina encontra.
 */
export default function ManutencaoAutonomaPage() {
  // useRBAC nao expoe um "isStaff"; os papeis de gestao sao estes tres.
  const { isCoordinator, isManager, isAdmin } = useRBAC();
  const gestao = isCoordinator || isManager || isAdmin;
  const { user } = useAuth();
  const [emCorrecao, setEmCorrecao] = useState<RegistroAutonomo | null>(null);
  const { data: registros, isLoading } = useRegistrosAutonomos();
  usePageTitle(ROUTE_LABELS['/manutencao-autonoma'], {
    description: 'Checklist de manutenção autônoma do operador e abnormalidades encontradas na rotina das máquinas.',
  });

  // A.18b.61: `react-helmet-async` não tem HelmetProvider no app (quebrava
  // esta tela ao abrir); o título e a meta passam pelo caminho único.
  usePageTitle('Manutenção Autônoma', {
    description:
      'Checklist de manutenção autônoma do operador e abnormalidades encontradas na rotina das máquinas.',
  });

  // Quem a policy de UPDATE deixa salvar: o autor do registro, o gestor e o
  // admin. Para os demais a ação nem aparece.
  const podeCorrigir = (registro: RegistroAutonomo) =>
    registro.operator_id === user?.id || isManager || isAdmin;

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          title="Manutenção Autônoma"
          description="A rotina do operador na máquina — e o que ela encontra fora do padrão."
        />

        <AutonomousChecklistForm />

        {/* O proprio componente se esconde de quem nao e coordenacao, como a policy. */}
        <AutonomousChecklistTemplatesManager />

        {gestao && <AutonomousAbnormalitiesPanel />}

        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" aria-hidden="true" />
              Rotinas registradas
            </CardTitle>
            <CardDescription>
              {gestao
                ? 'Os últimos registros da equipe (a leitura segue a política da tabela).'
                : 'Os seus últimos registros.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : (registros ?? []).length === 0 ? (
              <EmptyState
                icon={<History className="h-8 w-8" aria-hidden="true" />}
                title="Nenhuma rotina registrada ainda"
                description="O primeiro checklist enviado aparece aqui, com o resumo dos itens respondidos."
              />
            ) : (
              <ul className="divide-y">
                {(registros ?? []).map((registro) => {
                  const resumo = resumoRespostas(registro.responses);
                  return (
                    <li key={registro.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="font-medium flex items-center gap-2">
                          {registro.abnormality_found ? (
                            <AlertTriangle className="h-4 w-4 text-destructive" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                          )}
                          {dataHora(registro.completed_at)}
                          {registro.shift && <span className="text-muted-foreground text-sm">· {registro.shift}</span>}
                        </p>
                        {registro.notes?.trim() && (
                          <p className="text-sm text-muted-foreground truncate">{registro.notes}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{resumo.ok} OK</Badge>
                        {resumo.nao_ok > 0 && <Badge variant="destructive">{resumo.nao_ok} não OK</Badge>}
                        <Badge variant={registro.abnormality_found ? 'destructive' : 'outline'}>
                          {registro.abnormality_found ? 'abnormalidade' : 'concluído'}
                        </Badge>
                        {podeCorrigir(registro) && (
                          <Button size="sm" variant="outline" onClick={() => setEmCorrecao(registro)}>
                            Corrigir
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {emCorrecao && (
        <CorrigirRegistroAutonomoDialog
          key={emCorrecao.id}
          registro={emCorrecao}
          aoFechar={() => setEmCorrecao(null)}
        />
      )}
    </MainLayout>
  );
}
