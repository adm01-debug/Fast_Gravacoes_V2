import { useState } from 'react';
import { format } from 'date-fns';
import { GitCompare, Layers } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAuth } from '@/features/auth/hooks/useAuth';
import {
  useRestoreTechnicalSheetVersion,
  useTechnicalSheetVersions,
  versionAuthorLabel,
  versionRecordLabel,
  versionSheetNumber,
  type TechnicalSheetVersion,
} from '@/hooks/technical-sheets/useTechnicalSheetVersions';
import { TechnicalSheetVersionDiffDialog } from './TechnicalSheetVersionDiffDialog';

interface TechnicalSheetVersionsTabProps {
  sheetId: string;
  currentSheet: Record<string, unknown>;
}

export function TechnicalSheetVersionsTab({ sheetId, currentSheet }: TechnicalSheetVersionsTabProps) {
  // A unica policy de escrita em technical_sheets exige has_role(uid,'coordinator'),
  // que e estrito: `isCoordinator` do useAuth tambem cobre admin e daria botao
  // morto. Mesmo criterio do canEdit em TechnicalKnowledgeBase.tsx.
  const { role } = useAuth();
  const canRestore = role === 'coordinator';
  const { data: versions = [], isLoading, isError, error } = useTechnicalSheetVersions(sheetId);
  const restoreVersion = useRestoreTechnicalSheetVersion();
  const [selected, setSelected] = useState<TechnicalSheetVersion | null>(null);

  // O numero do registro e o selo `v{n}` do cabecalho sao contagens diferentes
  // (ver `versionSheetNumber`). Marca o registro que guarda a versao vigente da
  // ficha para o operador casar o selo com a linha; a lista vem do mais novo
  // para o mais antigo, entao o primeiro que bate e o atual.
  const currentSheetVersion = versionSheetNumber({ data: currentSheet });
  const currentVersionRecordId =
    currentSheetVersion === null
      ? null
      : versions.find((version) => versionSheetNumber(version) === currentSheetVersion)?.id ?? null;

  return (
    <ScrollArea className="h-full">
      <div className="p-6">
        <div className="mb-6">
          <h3 className="text-lg font-semibold">Versões da Ficha</h3>
          <p className="text-sm text-muted-foreground">
            Cada salvamento gera um registro com os campos da ficha. O número do registro conta os salvamentos;
            o selo <strong>v</strong> é a versão da ficha mostrada no cabeçalho, que só muda quando muda um
            parâmetro vigiado — por isso vários registros podem ter o mesmo <strong>v</strong>. Compare com a
            ficha atual e, se precisar, restaure.
          </p>
        </div>

        {isLoading ? (
          <div className="py-4 text-center text-xs text-muted-foreground">Carregando versões...</div>
        ) : isError ? (
          <div className="py-8 text-center text-sm text-destructive">
            Não foi possível carregar as versões{error instanceof Error ? `: ${error.message}` : '.'}
          </div>
        ) : versions.length === 0 ? (
          <div className="py-8 text-center text-muted-foreground">
            <Layers className="mx-auto mb-2 h-8 w-8 opacity-20" />
            <p className="text-xs">
              Nenhuma versão visível para você. Fichas em rascunho só aparecem para coordenador, gestor e
              administrador.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {versions.map((version) => (
              <div
                key={version.id}
                className="flex items-center justify-between gap-4 rounded-lg border border-border/50 bg-muted/30 p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold">{versionRecordLabel(version)}</p>
                    {version.id === currentVersionRecordId && (
                      <Badge variant="secondary" className="text-[10px] font-bold uppercase">
                        Versão vigente
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {versionAuthorLabel(version)} ·{' '}
                    {format(new Date(version.created_at), "dd/MM/yyyy 'às' HH:mm")}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 flex-shrink-0"
                  onClick={() => setSelected(version)}
                >
                  <GitCompare className="h-4 w-4" />
                  Comparar
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <TechnicalSheetVersionDiffDialog
        version={selected}
        currentSheet={currentSheet}
        canRestore={canRestore}
        isRestoring={restoreVersion.isPending}
        onClose={() => setSelected(null)}
        onRestore={(version) => {
          restoreVersion.mutate({ sheetId, version }, { onSuccess: () => setSelected(null) });
        }}
      />
    </ScrollArea>
  );
}
