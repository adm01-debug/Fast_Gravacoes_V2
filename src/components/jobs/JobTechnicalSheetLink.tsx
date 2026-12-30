import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ClipboardList, Link2, Unlink } from 'lucide-react';
import { useAuth } from '@/features/auth';
import { useTechnicalSheets } from '@/hooks/useTechnicalSheets';
import { useJobTechnicalSheet, useLinkJobTechnicalSheet } from '@/hooks/technical-sheets/useJobTechnicalSheet';
import { SheetProductionParamsView } from '@/components/knowledge/SheetProductionParamsView';
import type { TechnicalSheetWithParams } from '@/hooks/technical-sheets/productionParams';

interface JobTechnicalSheetLinkProps {
  jobId: string;
  techniqueId: string;
}

const STATUS_LABEL: Record<string, string> = {
  draft: 'rascunho',
  published: 'publicada',
  review_needed: 'em revisão',
};

/**
 * Ficha tecnica ligada a OS (RB-081): mostra a ficha com os parametros de
 * producao e deixa coordenador/gerente ligar ou trocar — a policy de UPDATE de
 * `jobs` aceita coordinator ou manager (sem admin). O banco recusa ficha de
 * outra tecnica ou desativada (gatilho validate_job_technical_sheet).
 */
export function JobTechnicalSheetLink({ jobId, techniqueId }: JobTechnicalSheetLinkProps) {
  const { role } = useAuth();
  const podeLigar = role === 'coordinator' || role === 'manager';
  const { data, isLoading, error } = useJobTechnicalSheet(jobId);
  const { sheets, isLoadingSheets } = useTechnicalSheets();
  const ligar = useLinkJobTechnicalSheet();
  const [escolhida, setEscolhida] = useState<string>('');

  const candidatas = (sheets as TechnicalSheetWithParams[]).filter((s) => s.is_active && s.technique_id === techniqueId);
  const sheet = data?.sheet ?? null;

  return (
    <Card className="mt-4 bg-primary/5 border-primary/20 shadow-none">
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-sm font-bold flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-primary" /> Ficha técnica desta OS
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-0 space-y-3">
        {isLoading ? (
          <Skeleton className="h-16 w-full" data-testid="job-sheet-loading" />
        ) : error ? (
          <p role="alert" className="text-xs text-destructive">
            Não foi possível ler a ficha ligada a esta OS.
          </p>
        ) : !data?.sheetId ? (
          <p className="text-xs text-muted-foreground">Nenhuma ficha técnica ligada a esta OS.</p>
        ) : !sheet ? (
          <p className="text-xs text-muted-foreground">
            A OS tem ficha ligada, mas ela ainda não foi publicada para o seu perfil.
          </p>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">{sheet.title}</span>
              <Badge variant="outline">v{sheet.version}</Badge>
              <Badge variant="outline">{STATUS_LABEL[sheet.status] ?? sheet.status}</Badge>
              {!sheet.is_active && <Badge variant="destructive">ficha desativada</Badge>}
            </div>
            <SheetProductionParamsView sheet={sheet} />
          </div>
        )}

        {podeLigar && (
          <div className="flex flex-wrap items-end gap-2 pt-1">
            <div className="min-w-[220px] flex-1">
              <Select value={escolhida} onValueChange={setEscolhida} disabled={isLoadingSheets || candidatas.length === 0}>
                <SelectTrigger aria-label="Escolher ficha técnica">
                  <SelectValue
                    placeholder={
                      candidatas.length === 0 ? 'Nenhuma ficha ativa desta técnica' : 'Escolher ficha técnica'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {candidatas.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.title}
                      {s.gifts_product_id ? ` · produto ${s.gifts_product_id}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              size="sm"
              disabled={!escolhida || escolhida === data?.sheetId || ligar.isPending}
              onClick={() => ligar.mutate({ jobId, sheetId: escolhida }, { onSuccess: () => setEscolhida('') })}
            >
              <Link2 className="h-4 w-4 mr-1" /> {data?.sheetId ? 'Trocar ficha' : 'Ligar ficha'}
            </Button>
            {data?.sheetId && (
              <Button
                size="sm"
                variant="outline"
                disabled={ligar.isPending}
                onClick={() => ligar.mutate({ jobId, sheetId: null })}
              >
                <Unlink className="h-4 w-4 mr-1" /> Desligar
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
