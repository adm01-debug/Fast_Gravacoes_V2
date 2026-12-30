import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertCircle, BadgeCheck, CheckCircle2, Clock, Copy, Edit, FileDown, QrCode, Star, TrendingUp, Wrench } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import { KnowledgeStatusBadge } from '@/components/knowledge/KnowledgeStatusBadge';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useTechnicalSheetStatus } from '@/hooks/technical-sheets/useTechnicalSheetStatus';
import type { TechnicalSheet, TechnicalSheetStep } from '@/hooks/technical-sheets/technicalSheetsTypes';

interface TechnicalSheetHeaderProps {
  sheet: TechnicalSheet;
  steps: TechnicalSheetStep[];
  isFavorite: boolean;
  onToggleFavorite: () => void;
  checklistMode: boolean;
  onChecklistModeChange: (value: boolean) => void;
  progress: number;
  completedCount: number;
  onShowQR: () => void;
  onExportPDF: () => void;
  onEdit?: () => void;
  onDuplicate?: () => void;
  /** A.12.14: publicar/rebaixar a ficha sem abrir o editor. */
  onStatusChange?: (status: TechnicalSheet['status']) => void;
  isUpdatingStatus?: boolean;
}

export function TechnicalSheetHeader({ sheet, steps, isFavorite, onToggleFavorite, checklistMode, onChecklistModeChange, progress, completedCount, onShowQR, onExportPDF, onEdit, onDuplicate,
  onStatusChange, isUpdatingStatus }: TechnicalSheetHeaderProps) {
  // Só coordenador grava status (policy "Coordinators can manage technical
  // sheets", que exige o papel coordinator — admin não passa).
  const { role } = useAuth();
  const podePublicar = role === 'coordinator';
  const { setStatus } = useTechnicalSheetStatus();
  const isPublicada = sheet.status === 'published';

  return (
            <CardHeader className="pb-4 shrink-0">
          <div className="flex items-start justify-between">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                {sheet.techniques && (
                  <Badge
                    style={{ backgroundColor: `${sheet.techniques.color}20`, color: sheet.techniques.color, borderColor: `${sheet.techniques.color}50` }}
                    className="border"
                  >
                    {sheet.techniques.short_name}
                  </Badge>
                )}
                {sheet.product_categories && (
                  <Badge variant="outline">{sheet.product_categories.name}</Badge>
                )}
                {sheet.materials && (
                  <Badge variant="secondary">{sheet.materials.name}</Badge>
                )}
              </div>
              <div className="flex items-center gap-3">
                <CardTitle className="text-xl truncate">{sheet.title}</CardTitle>
                {onStatusChange ? (
                  <Select
                    value={sheet.status}
                    onValueChange={(v) => onStatusChange(v as TechnicalSheet['status'])}
                    disabled={isUpdatingStatus}
                  >
                    <SelectTrigger className="h-6 w-auto gap-1 px-2 text-[10px] font-bold uppercase border-primary/30 bg-primary/5" aria-label="Situação da ficha">
                      {isUpdatingStatus ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Rascunho</SelectItem>
                      <SelectItem value="review_needed">Revisão necessária</SelectItem>
                      <SelectItem value="published">Publicada</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <KnowledgeStatusBadge status={sheet.status} />
                )}
                <Badge variant="outline" className="text-[10px] font-bold">v{sheet.version || '1'}</Badge>
              </div>
              <div className="flex items-center gap-4 mt-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-muted-foreground uppercase font-semibold">Última atualização:</span>
                  <span className="text-[10px] text-muted-foreground">{format(new Date(sheet.updated_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <TrendingUp className="h-3 w-3 text-success" />
                  <span className="text-[10px] text-muted-foreground font-semibold uppercase">{sheet.view_count || 0} ACESSOS</span>
                </div>
              </div>
              {sheet.description && (
                <p className="text-sm text-muted-foreground mt-2 line-clamp-2">{sheet.description}</p>
              )}
            </div>
            <div className="flex gap-1.5 flex-shrink-0">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onToggleFavorite()}
                className={isFavorite ? "text-warning fill-amber-500" : "text-muted-foreground"}
                title={isFavorite ? "Remover dos favoritos" : "Adicionar aos favoritos"} aria-label={isFavorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}
              >
                <Star className="h-4 w-4" />
              </Button>
              {onDuplicate && (
                <Button variant="ghost" size="icon" onClick={onDuplicate} title="Duplicar ficha" aria-label={"Duplicar ficha"}>
                  <Copy className="h-4 w-4" />
                </Button>
              )}
              <Button variant="ghost" size="icon" onClick={onShowQR} title="QR Code" aria-label={"QR Code"}>
                <QrCode className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={onExportPDF} className="gap-1.5">
                <FileDown className="h-4 w-4" />
                <span className="hidden sm:inline">PDF</span>
              </Button>
              {onEdit && (
                <Button variant="outline" size="sm" onClick={onEdit} className="gap-1.5">
                  <Edit className="h-4 w-4" />
                  <span className="hidden sm:inline">Editar</span>
                </Button>
              )}
              {/* O seletor de situação (onStatusChange) já cobre publicar/rebaixar; este botão
                  é o caminho para quem renderiza o cabeçalho sem esse seletor. */}
              {podePublicar && !onStatusChange && (
                <Button
                  variant={isPublicada ? 'outline' : 'default'}
                  size="sm"
                  onClick={() => setStatus.mutate({ id: sheet.id, status: isPublicada ? 'review_needed' : 'published' })}
                  disabled={setStatus.isPending}
                  className="gap-1.5"
                  title={isPublicada ? 'Marcar a ficha para revisão' : 'Publicar a ficha para a equipe'}
                >
                  {isPublicada ? <AlertCircle className="h-4 w-4" /> : <BadgeCheck className="h-4 w-4" />}
                  <span className="hidden sm:inline">
                    {setStatus.isPending ? 'Salvando...' : isPublicada ? 'Marcar revisão' : 'Publicar'}
                  </span>
                </Button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 mt-4 flex-wrap">
            {sheet.estimated_time_minutes && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                <span>{sheet.estimated_time_minutes} minutos</span>
              </div>
            )}
            {sheet.machines && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Wrench className="h-4 w-4" />
                <span>{sheet.machines.name} ({sheet.machines.code})</span>
              </div>
            )}
            {steps.length > 0 && (
              <Button
                variant={checklistMode ? 'default' : 'outline'}
                size="sm"
                onClick={() => onChecklistModeChange(!checklistMode)}
                className="gap-1.5 ml-auto"
              >
                <CheckCircle2 className="h-4 w-4" />
                {checklistMode ? `${progress}%` : 'Checklist'}
              </Button>
            )}
          </div>

          {checklistMode && steps.length > 0 && (
            <div className="mt-3">
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {completedCount} de {steps.length} passos concluídos
              </p>
            </div>
          )}
        </CardHeader>

  );
}
