import { useState } from 'react';
import { format } from 'date-fns';
import { GitBranch, RotateCcw, AlertCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth';
import { useConfirmation } from '@/contexts/ConfirmationContext';
import {
  SHEET_FIELD_LABELS,
  useRestoreTechnicalSheetVersion,
  useTechnicalSheetVersions,
  type TechnicalSheetVersion,
} from '@/hooks/technical-sheets/useTechnicalSheetVersions';

interface TechnicalSheetVersionsPanelProps {
  sheetId: string | null;
}

function formatDate(value: string | null) {
  if (!value) return '-';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '-' : format(parsed, "dd/MM/yyyy 'às' HH:mm");
}

function changedFieldsLabel(version: TechnicalSheetVersion) {
  if (version.isCurrent) return 'Conteúdo que está na ficha agora.';
  if (version.changedFields.length === 0) return 'Mesmo conteúdo da versão atual.';
  const labels = version.changedFields.map((field) => SHEET_FIELD_LABELS[field]);
  const shown = labels.slice(0, 4).join(', ');
  const rest = labels.length - 4;
  return `${labels.length} ${labels.length === 1 ? 'campo diferente' : 'campos diferentes'} da versão atual: ${shown}${rest > 0 ? ` e mais ${rest}` : ''}.`;
}

export function TechnicalSheetVersionsPanel({ sheetId }: TechnicalSheetVersionsPanelProps) {
  const { role } = useAuth();
  const { confirm } = useConfirmation();
  const { data: versions = [], isLoading, isError, refetch, isRefetching } = useTechnicalSheetVersions(sheetId);
  const restoreVersion = useRestoreTechnicalSheetVersion();
  const [restoringId, setRestoringId] = useState<string | null>(null);

  // Apenas coordenador tem UPDATE em technical_sheets pela policy "Coordinators can
  // manage technical sheets"; para os outros papeis o historico fica somente leitura.
  const canRestore = role === 'coordinator';

  const handleRestore = async (version: TechnicalSheetVersion) => {
    if (!sheetId) return;
    const confirmed = await confirm({
      title: `Restaurar versão ${version.versionNumber}`,
      description:
        'O conteúdo da ficha volta ao desta versão e uma nova versão é registrada no histórico. O estado de homologação (rascunho/publicada) não muda.',
      confirmLabel: 'Restaurar',
    });
    if (!confirmed) return;

    setRestoringId(version.id);
    try {
      await restoreVersion.mutateAsync({ sheetId, version });
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <section aria-labelledby="historico-versoes-ficha" className="mb-8">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 id="historico-versoes-ficha" className="text-lg font-semibold flex items-center gap-2">
            <GitBranch className="h-4 w-4" aria-hidden="true" />
            Versões salvas
          </h3>
          <p className="text-sm text-muted-foreground">
            Cada gravação da ficha guarda uma versão completa. Coordenação pode voltar a ficha para qualquer uma delas.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : isError ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4">
          <p className="text-sm font-medium flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-destructive" aria-hidden="true" />
            Não foi possível carregar as versões desta ficha.
          </p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()} disabled={isRefetching}>
            {isRefetching ? 'Carregando...' : 'Tentar de novo'}
          </Button>
        </div>
      ) : versions.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground border rounded-lg border-dashed">
          <GitBranch className="h-8 w-8 mx-auto mb-2 opacity-20" aria-hidden="true" />
          <p className="text-xs">Nenhuma versão salva ainda. A próxima gravação da ficha cria a primeira.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {versions.map((version) => (
            <li
              key={version.id}
              className="bg-muted/30 p-4 rounded-lg border border-border/50 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold">Versão {version.versionNumber}</span>
                  {version.isCurrent && <Badge variant="secondary">Atual</Badge>}
                  <span className="text-xs text-muted-foreground">{formatDate(version.createdAt)}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Salva por {version.authorName || 'Sistema'}
                </p>
                <p className="text-sm mt-2">{changedFieldsLabel(version)}</p>
              </div>
              {canRestore && !version.isCurrent && (
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 gap-2"
                  onClick={() => handleRestore(version)}
                  disabled={restoreVersion.isPending}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {restoringId === version.id ? 'Restaurando...' : 'Restaurar'}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
