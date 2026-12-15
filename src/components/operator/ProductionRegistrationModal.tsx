import { useState, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import { uploadOwnedFile, removeStoredFile } from '@/lib/storage';
import { StoredEvidenceImage } from '@/components/common/StoredEvidenceImage';
import { useQueryClient } from '@tanstack/react-query';
import { useOfflineSyncContext } from '@/contexts/OfflineSyncContext';
import { QUERY_KEYS } from '@/lib/queryConfig';
import { DbJob, jobsService, JobConflictError } from '@/features/jobs';
import { compressImage, mapComLimite } from '@/lib/imageCompression';
import { canTransition } from '@/features/jobs/services/jobStateMachine';
import { JobStatus } from '@/types/scheduling';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import { showErrorToast } from '@/lib/errorHandling';
import { validateFileMagicBytes } from '@/lib/file-validation';
import { safeParseInt, safeParseFloat } from '@/lib/utils';
import {
  Camera,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Package,
  Trash2,
  Loader2,
  ScanEye
} from 'lucide-react';
import { FirstPieceModal } from '@/components/operator/FirstPieceModal';
import { useRBAC } from '@/features/auth/hooks/useRBAC';
import { usePrimeiraPeca } from '@/features/jobs/hooks/useFirstPieceApproval';

// Campos que operadores podem atualizar (conforme RLS policy)


// Tipo para o payload sanitizado
interface SanitizedPayload {
  status?: string;
  produced_quantity?: number;
  lost_pieces?: number;
  actual_start_time?: string;
  actual_end_time?: string;
  production_photos?: string[] | null;
  notes?: string | null;
}

/**
 * Sanitiza o payload para garantir que apenas campos permitidos sejam enviados.
 * Isso é uma camada adicional de segurança além do RLS no banco de dados.
 */
function sanitizeOperatorPayload(data: {
  status?: string;
  produced_quantity?: number;
  lost_pieces?: number;
  actual_start_time?: string;
  actual_end_time?: string;
  production_photos?: string[] | null;
  notes?: string | null;
  [key: string]: unknown;
}): SanitizedPayload {
  const sanitized: SanitizedPayload = {};

  if (data.status !== undefined) {
    sanitized.status = data.status;
  }
  if (data.produced_quantity !== undefined) {
    sanitized.produced_quantity = data.produced_quantity;
  }
  if (data.lost_pieces !== undefined) {
    sanitized.lost_pieces = data.lost_pieces;
  }
  if (data.actual_start_time !== undefined) {
    sanitized.actual_start_time = data.actual_start_time;
  }
  if (data.actual_end_time !== undefined) {
    sanitized.actual_end_time = data.actual_end_time;
  }
  if (data.production_photos !== undefined) {
    sanitized.production_photos = data.production_photos;
  }
  if (data.notes !== undefined) {
    sanitized.notes = data.notes;
  }

  return sanitized;
}

interface ProductionRegistrationModalProps {
  job: DbJob | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProductionRegistrationModal({
  job,
  open,
  onOpenChange
}: ProductionRegistrationModalProps) {
  const [producedQuantity, setProducedQuantity] = useState<number>(0);
  const [lostPieces, setLostPieces] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [removingPhoto, setRemovingPhoto] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Checklist de Qualidade (Hyper-Excellence)
  const [qualityChecks, setQualityChecks] = useState({
    color: false,
    burrs: false,
    packaging: false,
    dimensions: false
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { isOnline, registerProductionOffline } = useOfflineSyncContext();

  // FAST[17]: o registro de producao fecha a OS, e o banco recusa esse
  // fechamento sem a primeira peca aprovada. A tela mostra o portao antes de o
  // operador preencher tudo e levar um erro do banco no fim.
  const [pecaOpen, setPecaOpen] = useState(false);
  const { aprovada: pecaAprovada, vigente: pecaVigente, isLoading: carregandoPeca } = usePrimeiraPeca(job?.id);
  // Enquanto o papel nao chega, o botao de registrar fica escondido (o gate nao
  // pode liberar antes de saber quem e o usuario).
  const { role, isLoading: carregandoPapel } = useRBAC({ enabled: true });
  const podeRegistrarPeca =
    carregandoPapel || !role ? false : ['operator', 'coordinator', 'manager'].includes(role);

  // Reset form when job changes
  const handleOpenChange = (open: boolean) => {
    if (open && job) {
      setProducedQuantity(job.quantity);
      setLostPieces(job.lost_pieces || 0);
      setNotes(job.notes || '');
      setPhotos([]);
      setQualityChecks({
        color: false,
        burrs: false,
        packaging: false,
        dimensions: false
      });
    }
    onOpenChange(open);
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0 || !job) return;

    setIsUploading(true);

    try {
      // Etapa 183 (PERF-07): a validacao por magic bytes roda no arquivo ORIGINAL
      // (e o conteudo que o operador escolheu); so depois a imagem e redimensionada
      // e recomprimida. E os envios passam a ser simultaneos com teto de 3: eram
      // em serie, um `await` por foto, e com cinco fotos na rede da fabrica o
      // operador esperava cinco vezes.
      const escolhidos = Array.from(files);
      const validados: File[] = [];
      for (const file of escolhidos) {
        const validation = await validateFileMagicBytes(file);
        if (!validation.isValid) {
          toast.error(`Arquivo inválido: ${file.name}. ${validation.error}`);
          continue;
        }
        validados.push(file);
      }

      const enviados = await mapComLimite(validados, 3, async (original) => {
        const paraEnviar = await compressImage(original);
        const fileExt = paraEnviar.name.split('.').pop();
        const fileName = `${job.id}/${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
        try {
          // Grava o caminho do objeto: a URL assinada expirava em 30 dias (etapa 021).
          const upload = await uploadOwnedFile('production-photos', fileName, paraEnviar);
          return upload.path;
        } catch {
          toast.error(`Erro ao enviar foto: ${original.name}`);
          return null;
        }
      });
      const uploadedUrls = enviados.filter((p): p is string => p !== null);

      setPhotos(prev => [...prev, ...uploadedUrls]);
      toast.success(`${uploadedUrls.length} foto(s) enviada(s)`);
    } catch {
      toast.error('Erro ao enviar fotos');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Tirar do array nao apagava nada: a foto continuava no balde privado
  // (production-photos nao tinha policy de DELETE, migration 20261206121500).
  const handleRemovePhoto = async (photo: string) => {
    if (!window.confirm('Excluir permanentemente esta foto do servidor?')) return;
    setRemovingPhoto(photo);
    try {
      await removeStoredFile(photo, 'production-photos');
    } catch {
      toast.error('Erro ao remover foto do servidor');
      return;
    } finally {
      setRemovingPhoto(null);
    }
    setPhotos(prev => prev.filter(p => p !== photo));
  };

  const handleSave = async () => {
    if (!job) return;

    // Validar campos numéricos
    if (producedQuantity < 0 || lostPieces < 0) {
      toast.error('Quantidades não podem ser negativas');
      return;
    }
    if (producedQuantity > job.quantity * 3) {
      toast.error(`Quantidade produzida muito alta (máximo ${(job.quantity * 3).toLocaleString()})`);
      return;
    }
    // Build finalNotes first so the length check covers the full string
    const checklistStr = `[Protocolo Qualidade: ${qualityChecks.color ? 'COR OK, ' : 'COR PENDENTE, '}${qualityChecks.burrs ? 'REBARBA OK, ' : 'REBARBA PENDENTE, '}${qualityChecks.dimensions ? 'DIMENSÕES OK, ' : 'DIMENSÕES PENDENTE, '}${qualityChecks.packaging ? 'EMBALAGEM OK' : 'EMBALAGEM PENDENTE'}]`;
    const finalNotes = notes ? `${notes}\n\n${checklistStr}` : checklistStr;

    if (finalNotes.length > 2000) {
      toast.error('Observações excedem o limite de 2000 caracteres');
      return;
    }

    if (!canTransition(job.status as JobStatus, 'finished')) {
      toast.error(`Job não pode ser finalizado no estado atual: "${job.status}"`);
      return;
    }

    setIsSaving(true);

    // A1382 / A.19.51: sem rede, o registro de producao (quantidade, perda,
    // fotos, checklist e status `finished`) entra na fila offline e e
    // reaplicado quando a conexao volta — antes a tela dependia de uma
    // chamada direta ao Supabase e o operador nao conseguia finalizar a OS
    // na oficina sem sinal.
    if (!isOnline) {
      // FAST[17]: o banco recusa `status = 'finished'` sem a primeira peca
      // aprovada. Offline no ha como registrar a peca nem pedir a aprovacao,
      // entao a OS entra na fila com o que ja foi produzido e permanece em
      // producao; o fechamento acontece online, depois da aprovacao. Antes a
      // fila gravava `status: 'finished'` e o replay era recusado pela trava.
      const resultado = registerProductionOffline(
        job.id,
        producedQuantity,
        lostPieces,
        finalNotes,
        photos.length > 0 ? photos : undefined,
        { finalizar: pecaAprovada },
      ) as unknown as { error: Error | null };
      if (resultado.error) {
        showErrorToast(resultado.error, 'Nao foi possivel salvar a producao offline');
        setIsSaving(false);
        return;
      }
      logger.info('Registro de producao salvo offline', { jobId: job.id }, 'offline');
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS_RECENT });
      toast.success(
        pecaAprovada
          ? 'Producao salva offline. Sera enviada quando a conexao voltar.'
          : 'Producao salva offline, sem finalizar: a primeira peca precisa estar aprovada para fechar a OS.',
      );
      onOpenChange(false);
      setIsSaving(false);
      return;
    }

    const codigoAntigoNaoUsar = () => {
      // Sem rede o hook devolve o resultado ja resolvido; o tipo do retorno e a
      // uniao com o builder do Supabase (caminho online), por isso o cast.
      const resultado = registerProductionOffline(
        job.id,
        producedQuantity,
        lostPieces,
        finalNotes,
        photos.length > 0 ? photos : undefined,
      ) as unknown as { error: Error | null };
      if (resultado.error) {
        showErrorToast(resultado.error, 'Nao foi possivel salvar a producao offline');
        setIsSaving(false);
        return;
      }
      logger.info('Registro de producao salvo offline', { jobId: job.id }, 'offline');
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS_RECENT });
      toast.success('Producao salva offline. Sera enviada quando a conexao voltar.');
      onOpenChange(false);
      setIsSaving(false);
      return;
    }

    try {

      // Montar payload com todos os campos desejados
      const rawPayload = {
        // Etapa 051: status e carimbo de fim ficam com jobsService.updateStatus;
        // a copia local recarimbava o fim sem a regra de retorno de embalagem.
        lost_pieces: lostPieces,
        notes: finalNotes,
        produced_quantity: producedQuantity,
        production_photos: photos.length > 0 ? photos : null,
      };

      // SANITIZAR: garantir que apenas campos permitidos sejam enviados
      const sanitizedPayload = sanitizeOperatorPayload(rawPayload);

      // Etapa 048 (RN-01) + 051: a finalizacao vai pelo servico, que valida a
      // transicao contra o status real do banco e carimba inicio/fim; os campos de
      // producao vao num update comum, sem mexer em status.
      const { status: _statusIgnorado, ...semStatus } = sanitizedPayload;
      // Etapa 237 (RN-03): a marca de versao lida com a OS vai na gravacao. Se
      // outra pessoa (outra aba, o quiosque, o Kanban) concluiu esta OS antes,
      // a gravacao e recusada em vez de sobrescrever a quantidade e a perda
      // dela. `updateStatus` carimba a marca nova, por isso a segunda gravacao
      // usa a marca que ele devolveu, nao a lida no inicio.
      const comStatus = await jobsService.updateStatus(job.id, 'finished', undefined, {
        expectedUpdatedAt: job.updated_at,
      });
      await jobsService.update(job.id, semStatus as Parameters<typeof jobsService.update>[1], {
        expectedUpdatedAt: comStatus.updated_at,
      });

      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS_RECENT });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.SCHEDULING_DATA });
      toast.success('Produção finalizada com sucesso!');
      onOpenChange(false);
    } catch (error) {
      // Etapa 237: em conflito, recarrega as listas antes de avisar — o operador
      // ve o numero que a outra pessoa gravou e decide com ele na tela.
      if (error instanceof JobConflictError) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS_RECENT });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.SCHEDULING_DATA });
      }
      showErrorToast(error instanceof Error ? error : new Error(String(error)), 'Erro ao salvar registro de produção');
    } finally {
      setIsSaving(false);
    }
  };

  if (!job) return null;

  const lossPercentage = job.quantity > 0 ? ((lostPieces / job.quantity) * 100).toFixed(1) : '0';
  const isHighLoss = safeParseFloat(lossPercentage) > 5;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[500px] bg-card border-border max-h-[90vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-500" />
            Registro de Produção
          </DialogTitle>
          <DialogDescription>
            Informe a quantidade produzida, refugos e observações para finalizar este trabalho.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-medium">
              <ScanEye className="h-4 w-4 text-primary" />
              Primeira peça
            </span>
            {carregandoPeca ? (
              <Badge variant="outline">Verificando…</Badge>
            ) : pecaAprovada ? (
              <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30">
                Aprovada
              </Badge>
            ) : pecaVigente ? (
              <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">
                Aguardando aprovação
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30">
                Não registrada
              </Badge>
            )}
          </div>
          {!carregandoPeca && !pecaAprovada && (
            <>
              <p className="mt-1 text-xs text-muted-foreground">
                {pecaVigente
                  ? 'A coordenação precisa aprovar a peça registrada antes de finalizar a produção.'
                  : 'Fotografe a primeira peça e envie para aprovação — sem isso a produção não fecha.'}
              </p>
              {!pecaVigente && podeRegistrarPeca && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-2"
                  onClick={() => setPecaOpen(true)}
                >
                  <ScanEye className="h-4 w-4 mr-2" />
                  Registrar primeira peça
                </Button>
              )}
            </>
          )}
        </div>

        <ScrollArea className="max-h-[70vh] pr-4">
          <div className="space-y-6 py-4">
            {/* Job Info */}
            <div className="p-3 rounded-lg bg-muted/30 border border-border/50">
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium">{job.client}</span>
                <Badge variant="outline">{job.order_number}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">{job.product}</p>
              <div className="flex items-center gap-2 mt-2 text-sm">
                <Package className="h-4 w-4" />
                <span>Quantidade solicitada: <strong>{job.quantity.toLocaleString()}</strong> pçs</span>
              </div>
            </div>

            {/* Produced Quantity */}
            <div className="space-y-2">
              <Label htmlFor="produced">Quantidade Produzida</Label>
              <Input
                id="produced"
                type="number"
                min={0}
                max={job.quantity * 3}
                value={producedQuantity}
                onChange={(e) => setProducedQuantity(safeParseInt(e.target.value, 0))}
                className="bg-background"
              />
            </div>

            {/* Lost Pieces */}
            <div className="space-y-2">
              <Label htmlFor="lost" className="flex items-center gap-2">
                Peças Perdidas (Refugo)
                {isHighLoss && (
                  <Badge variant="destructive" className="text-xs">
                    <AlertTriangle className="h-3 w-3 mr-1" />
                    Alto índice
                  </Badge>
                )}
              </Label>
              <Input
                id="lost"
                type="number"
                min={0}
                max={job.quantity}
                value={lostPieces}
                onChange={(e) => setLostPieces(safeParseInt(e.target.value, 0))}
                className="bg-background"
              />
              <p className="text-xs text-muted-foreground">
                Índice de perda: <span className={isHighLoss ? 'text-destructive font-medium' : ''}>{lossPercentage}%</span>
              </p>
            </div>

            {/* Quality Checklist (Hyper-Excellence) */}
            <div className="space-y-4 p-4 rounded-xl bg-primary/5 border border-primary/20 shadow-inner">
              <Label className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                Protocolo de Qualidade 5.0
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="check-color"
                    checked={qualityChecks.color}
                    onCheckedChange={(checked) => setQualityChecks(prev => ({ ...prev, color: !!checked }))}
                  />
                  <label htmlFor="check-color" className="text-xs font-bold leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                    Conformidade de Cor
                  </label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="check-burrs"
                    checked={qualityChecks.burrs}
                    onCheckedChange={(checked) => setQualityChecks(prev => ({ ...prev, burrs: !!checked }))}
                  />
                  <label htmlFor="check-burrs" className="text-xs font-bold leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                    Ausência de Rebarbas
                  </label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="check-dimensions"
                    checked={qualityChecks.dimensions}
                    onCheckedChange={(checked) => setQualityChecks(prev => ({ ...prev, dimensions: !!checked }))}
                  />
                  <label htmlFor="check-dimensions" className="text-xs font-bold leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                    Dimensões Conferidas
                  </label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="check-packaging"
                    checked={qualityChecks.packaging}
                    onCheckedChange={(checked) => setQualityChecks(prev => ({ ...prev, packaging: !!checked }))}
                  />
                  <label htmlFor="check-packaging" className="text-xs font-bold leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                    Embalagem Padrão
                  </label>
                </div>
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <Label htmlFor="notes">Observações</Label>
              <Textarea
                id="notes"
                placeholder="Adicione observações sobre a produção..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={2000}
                className="bg-background min-h-[80px]"
              />
            </div>

            {/* Photos */}
            <div className="space-y-3">
              <Label className="flex items-center gap-2">
                <Camera className="h-4 w-4" />
                Fotos da Produção
              </Label>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handlePhotoUpload}
              />

              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Enviando...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4 mr-2" />
                    Adicionar Fotos
                  </>
                )}
              </Button>

              {photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {photos.map((photo, index) => (
                    <div key={index} className="relative group aspect-square">
                      <StoredEvidenceImage
                        stored={photo}
                        bucket="production-photos"
                        alt={`Foto ${index + 1}`}
                        className="w-full h-full object-cover rounded-lg border border-border"
                      />
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={() => handleRemovePhoto(photo)}
                        disabled={removingPhoto !== null}
                        aria-label={`Remover foto ${index + 1}`}
                      >
                        {removingPhoto === photo ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </ScrollArea>

        {/* Actions */}
        <div className="flex gap-3 pt-4 border-t border-border">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            className="flex-1 bg-green-600 hover:bg-green-700"
            onClick={handleSave}
            disabled={isSaving || (!carregandoPeca && !pecaAprovada)}
            title={!carregandoPeca && !pecaAprovada ? 'A primeira peça precisa estar aprovada para finalizar' : undefined}
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Salvando...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4 mr-2" />
                Finalizar Produção
              </>
            )}
          </Button>
        </div>
      </DialogContent>

      <FirstPieceModal
        open={pecaOpen}
        onOpenChange={setPecaOpen}
        job={job ? { id: job.id, order_number: job.order_number, product: job.product } : null}
      />
    </Dialog>
  );
}
