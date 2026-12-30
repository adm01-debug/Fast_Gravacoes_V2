import { useState } from 'react';
import { format } from 'date-fns';
import { GitCompare, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAuth } from '@/features/auth/hooks/useAuth';
import {
  useRestoreTechnicalSheetVersion,
  useTechnicalSheetVersions,
  versionAuthorLabel,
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

  return (
    <ScrollArea className="h-full">
      <div className="p-6">
        <div className="mb-6">
          <h3 className="text-lg font-semibold">Versões da Ficha</h3>
          <p className="text-sm text-muted-foreground">
            Cada salvamento guarda os campos da ficha. Compare com a versão atual e, se precisar, restaure.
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
                  <p className="text-sm font-semibold">Versão {version.version_number}</p>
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
