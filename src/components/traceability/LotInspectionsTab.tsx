import { useState, useRef, useId } from 'react';
import { format } from 'date-fns';
import { Plus, CheckCircle, XCircle, AlertTriangle, ClipboardCheck, Camera, Upload, Trash2, Loader2, Pencil, Image as ImageIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { ProductionLot, useTraceabilityMutations, type LotQualityInspection } from '@/features/inventory';
import { uploadOwnedFile } from '@/lib/storage';
import { StoredEvidenceImage } from '@/components/common/StoredEvidenceImage';
import { toast } from 'sonner';
import { validateFileMagicBytes } from '@/lib/file-validation';
import { EmptyState } from '@/components/ui/empty-state';
import { QualityDashboardCards } from './QualityDashboardCards';
import { compressImage, mapComLimite } from '@/lib/imageCompression';

const INSPECTION_RESULTS: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' }> = {
  approved: { label: 'Aprovado', variant: 'default' },
  rejected: { label: 'Rejeitado', variant: 'destructive' },
  conditional: { label: 'Condicional', variant: 'secondary' },
};

const FORM_VAZIO = {
  inspection_type: '',
  result: 'approved',
  inspector_name: '',
  sample_size: 0,
  defects_found: 0,
  notes: '',
  photos: [] as string[]
};

interface LotInspectionsTabProps {
  lot: ProductionLot;
  inspections: LotQualityInspection[] | undefined;
  /** QA.295: quando a leitura das inspecoes falha, nao da para dizer que o lote nao tem inspecao. */
  erroLeitura?: boolean;
  onTentarNovamente?: () => void;
}

export function LotInspectionsTab({ lot, inspections, erroLeitura = false, onTentarNovamente }: LotInspectionsTabProps) {
  const mostrarDashboard = !erroLeitura && !!inspections && inspections.length > 0;
  const campoUid = useId();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<LotQualityInspection | null>(null);
  const [excluindo, setExcluindo] = useState<LotQualityInspection | null>(null);
  const [newInspection, setNewInspection] = useState(FORM_VAZIO);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { addInspection, updateInspection, deleteInspection } = useTraceabilityMutations();

  const fecharForm = () => {
    setShowAdd(false);
    setEditing(null);
    setNewInspection(FORM_VAZIO);
  };

  const abrirEdicao = (insp: LotQualityInspection) => {
    setEditing(insp);
    setShowAdd(false);
    setNewInspection({
      inspection_type: insp.inspection_type,
      result: insp.result,
      inspector_name: insp.inspector_name || '',
      sample_size: insp.sample_size || 0,
      defects_found: insp.defects_found || 0,
      notes: insp.notes || '',
      photos: insp.photos || []
    });
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0 || !lot) return;

    setIsUploading(true);

    try {
      // A.1.11: as fotos subiam inteiras e em serie (um await por arquivo). Agora
      // cada foto e validada pelos magic bytes, recomprimida (etapa 183) e enviada
      // com teto de 3 envios simultaneos, preservando a ordem escolhida.
      type ResultadoFoto = { nome: string; path?: string; erro?: string };
      const resultados = await mapComLimite(Array.from(files), 3, async (file): Promise<ResultadoFoto> => {
        const validation = await validateFileMagicBytes(file);
        if (!validation.isValid) {
          return { nome: file.name, erro: `Arquivo recusado: ${validation.error}` };
        }
        const paraEnviar = await compressImage(file);
        const fileExt = paraEnviar.name.split('.').pop();
        const fileName = `inspections/${lot.id}/${Date.now()}-${crypto.randomUUID()}.${fileExt}`;
        try {
          // Grava o caminho do objeto: a URL assinada expirava em 30 dias (etapa 021).
          const upload = await uploadOwnedFile('production-photos', fileName, paraEnviar);
          return { nome: file.name, path: upload.path };
        } catch (uploadError) {
          return { nome: file.name, erro: uploadError instanceof Error ? uploadError.message : 'Falha no envio' };
        }
      });

      const uploadedUrls = resultados.flatMap((r) => (r.path ? [r.path] : []));
      for (const r of resultados) {
        if (!r.path) toast.error(`Erro ao enviar foto: ${r.nome}`, { description: r.erro });
      }
      if (uploadedUrls.length > 0) {
        setNewInspection(prev => ({
          ...prev,
          photos: [...prev.photos, ...uploadedUrls]
        }));
        toast.success(`${uploadedUrls.length} foto(s) enviada(s)`);
      }
    } catch (error) {
      toast.error('Erro ao enviar fotos', {
        description: error instanceof Error ? error.message : undefined
      });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemovePhoto = (index: number) => {
    setNewInspection(prev => ({
      ...prev,
      photos: prev.photos.filter((_, i) => i !== index)
    }));
  };

  const handleAdd = () => {
    addInspection.mutate({
      lot_id: lot.id,
      inspection_type: newInspection.inspection_type,
      result: newInspection.result,
      inspector_name: newInspection.inspector_name || undefined,
      sample_size: newInspection.sample_size || undefined,
      defects_found: newInspection.defects_found || undefined,
      notes: newInspection.notes || undefined,
      photos: newInspection.photos.length > 0 ? newInspection.photos : undefined
    }, {
      onSuccess: fecharForm
    });
  };

  const handleUpdate = () => {
    if (!editing) return;
    updateInspection.mutate({
      id: editing.id,
      lot_id: lot.id,
      inspection_type: newInspection.inspection_type,
      result: newInspection.result,
      inspector_name: newInspection.inspector_name || null,
      sample_size: newInspection.sample_size || null,
      defects_found: newInspection.defects_found,
      notes: newInspection.notes || null,
      photos: newInspection.photos
    }, {
      onSuccess: fecharForm
    });
  };

  return (
    <div className="space-y-4">
      {/* QA.295: cartoes de qualidade tambem vem da mesma leitura; quando ela
          falha, o aviso do EmptyState abaixo cobre a aba inteira. */}
      {mostrarDashboard && inspections && <QualityDashboardCards inspections={inspections} />}
      <div className="flex justify-between items-center">
        <h2 className="font-medium">Inspeções de Qualidade</h2>
        <Button size="sm" onClick={() => { setEditing(null); setNewInspection(FORM_VAZIO); setShowAdd(true); }}><Plus className="h-4 w-4 mr-1" />Nova Inspeção</Button>
      </div>
      {(showAdd || editing) && (
        <Card>
          <CardContent className="pt-4 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2"><Label htmlFor={`${campoUid}-1`}>Tipo de Inspeção *</Label><Input id={`${campoUid}-1`} value={newInspection.inspection_type} onChange={(e) => setNewInspection(p => ({ ...p, inspection_type: e.target.value }))} placeholder="Ex: Visual, Dimensional" /></div>
              <div className="space-y-2"><Label htmlFor={`${campoUid}-2`}>Resultado *</Label>
                <Select value={newInspection.result} onValueChange={(v) => setNewInspection(p => ({ ...p, result: v }))}><SelectTrigger id={`${campoUid}-2`}><SelectValue /></SelectTrigger><SelectContent>{Object.entries(INSPECTION_RESULTS).map(([key, config]) => (<SelectItem key={key} value={key}>{config.label}</SelectItem>))}</SelectContent></Select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2"><Label htmlFor={`${campoUid}-3`}>Inspetor</Label><Input id={`${campoUid}-3`} value={newInspection.inspector_name} onChange={(e) => setNewInspection(p => ({ ...p, inspector_name: e.target.value }))} /></div>
              <div className="space-y-2"><Label htmlFor={`${campoUid}-4`}>Amostragem</Label><Input id={`${campoUid}-4`} type="number" value={newInspection.sample_size} onChange={(e) => setNewInspection(p => ({ ...p, sample_size: parseInt(e.target.value, 10) || 0 }))} /></div>
              <div className="space-y-2"><Label htmlFor={`${campoUid}-5`}>Defeitos</Label><Input id={`${campoUid}-5`} type="number" value={newInspection.defects_found} onChange={(e) => setNewInspection(p => ({ ...p, defects_found: parseInt(e.target.value, 10) || 0 }))} /></div>
            </div>
            <div className="space-y-2"><Label htmlFor={`${campoUid}-6`}>Notas</Label><Textarea id={`${campoUid}-6`} value={newInspection.notes} onChange={(e) => setNewInspection(p => ({ ...p, notes: e.target.value }))} rows={2} /></div>

            {/* Photos Upload Area */}
            <div className="space-y-3 pt-2">
              <Label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                <Camera className="h-3.5 w-3.5" /> Evidências Fotográficas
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
                size="sm"
                className="w-full border-dashed"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
              >
                {isUploading ? (
                  <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Enviando...</>
                ) : (
                  <><Upload className="h-4 w-4 mr-2" />Anexar Fotos de Inspeção</>
                )}
              </Button>

              {newInspection.photos.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {newInspection.photos.map((photo, index) => (
                    <div key={index} className="relative group aspect-square">
                      <StoredEvidenceImage
                        stored={photo}
                        bucket="production-photos"
                        alt={`Inspeção ${index + 1}`}
                        className="w-full h-full object-cover rounded-md border"
                      />
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        className="absolute -top-1 -right-1 h-5 w-5 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={() => handleRemovePhoto(index)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2"><Button variant="outline" className="flex-1" onClick={fecharForm}>Cancelar</Button>{editing ? (
              <Button className="flex-1" onClick={handleUpdate} disabled={updateInspection.isPending || isUploading}>{updateInspection.isPending ? 'Salvando...' : 'Salvar Inspeção'}</Button>
            ) : (
              <Button className="flex-1" onClick={handleAdd} disabled={addInspection.isPending || isUploading}>Registrar Inspeção</Button>
            )}</div>
          </CardContent>
        </Card>
      )}
      {erroLeitura ? (
        <EmptyState
          variant="error"
          size="sm"
          title="Não foi possível carregar as inspeções"
          description="A leitura falhou, então esta aba vazia não significa que o lote está sem inspeção. Nada foi alterado: tente novamente."
          action={onTentarNovamente ? { label: 'Tentar novamente', onClick: onTentarNovamente } : undefined}
        />
      ) : inspections && inspections.length > 0 ? (
        <div className="space-y-3">
          {inspections.map((insp) => {
            const resultConfig = INSPECTION_RESULTS[insp.result];
            const ResultIcon = insp.result === 'approved' ? CheckCircle : insp.result === 'rejected' ? XCircle : AlertTriangle;
            return (
              <div key={insp.id} className="flex items-start gap-3 p-3 rounded-lg border">
                <ResultIcon className={`h-5 w-5 mt-0.5 ${insp.result === 'approved' ? 'text-green-500' : insp.result === 'rejected' ? 'text-destructive' : 'text-warning'}`} />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm">{insp.inspection_type}</span>
                    <Badge variant={resultConfig?.variant || 'default'}>{resultConfig?.label}</Badge>
                    <div className="ml-auto flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Editar inspeção ${insp.inspection_type}`} onClick={() => abrirEdicao(insp)}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Excluir inspeção ${insp.inspection_type}`} onClick={() => setExcluindo(insp)}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-[10px] text-muted-foreground">
                    <span>📅 {format(new Date(insp.inspected_at), 'dd/MM/yyyy HH:mm')}</span>
                    {insp.inspector_name && <span>👤 {insp.inspector_name}</span>}
                    {(insp.sample_size ?? 0) > 0 && <span>📊 Amostra: {insp.sample_size}</span>}
                    {(insp.defects_found ?? 0) > 0 && <span className="text-destructive font-bold">⚠ {insp.defects_found} defeitos</span>}
                  </div>
                  {insp.notes && <p className="text-sm text-muted-foreground mt-2 bg-muted/30 p-2 rounded italic border-l-2 border-primary/20">{insp.notes}</p>}

                  {/* Inspection Photos Gallery */}
                  {insp.photos && insp.photos.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {insp.photos.map((photo: string, idx: number) => (
                        <Dialog key={idx}>
                          <DialogTrigger asChild>
                            <div className="relative cursor-zoom-in group">
                              <StoredEvidenceImage
                                stored={photo}
                                bucket="production-photos"
                                alt="Evidência"
                                className="h-16 w-16 object-cover rounded-md border border-border/50 transition-transform group-hover:scale-105"
                              />
                              <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center rounded-md transition-opacity">
                                <ImageIcon className="h-4 w-4 text-white" />
                              </div>
                            </div>
                          </DialogTrigger>
                          <DialogContent className="max-w-3xl p-1 bg-transparent border-none">
                            <StoredEvidenceImage stored={photo} bucket="production-photos" alt="Evidência Ampliada" className="w-full h-auto rounded-lg shadow-2xl" />
                          </DialogContent>
                        </Dialog>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : !showAdd && !editing && (
        <div className="text-center py-8 text-muted-foreground"><ClipboardCheck className="h-8 w-8 mx-auto mb-2 opacity-50" /><p>Nenhuma inspeção registrada</p></div>
      )}
      <AlertDialog open={!!excluindo} onOpenChange={(aberto) => { if (!aberto) setExcluindo(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir inspeção</AlertDialogTitle>
            <AlertDialogDescription>
              Excluir a inspeção &quot;{excluindo?.inspection_type}&quot; do lote {lot.lot_number}? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (!excluindo) return;
                deleteInspection.mutate({ id: excluindo.id, lot_id: lot.id });
                setExcluindo(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
