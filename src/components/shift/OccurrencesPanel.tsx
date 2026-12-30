import { useId, useRef, useState } from 'react';
import { format, subDays } from 'date-fns';
import { AlertTriangle, Filter, Plus, CheckCircle2, Camera, Upload, Trash2, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useShiftOccurrences, useShiftHandoverMutations, ShiftOccurrence } from '@/hooks/useShiftHandover';
import { useAuth } from '@/features/auth';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { uploadOwnedFile } from '@/lib/storage';
import { validateFileMagicBytes } from '@/lib/file-validation';
import { compressImage, mapComLimite } from '@/lib/imageCompression';
import { StoredEvidenceImage } from '@/components/common/StoredEvidenceImage';
import { toast } from 'sonner';
import { OccurrenceStatsCards } from './occurrences/OccurrenceStatsCards';
import { OccurrenceItem } from './occurrences/OccurrenceItem';
import { SELECT_SEM_OPCAO } from "@/lib/selectSentinels";

const OCCURRENCE_TYPES: Record<string, { label: string }> = {
  incident: { label: 'Incidente' }, maintenance: { label: 'Manutenção' },
  quality: { label: 'Qualidade' }, safety: { label: 'Segurança' },
  production: { label: 'Produção' }, other: { label: 'Outro' },
};

const SEVERITY_CONFIG: Record<string, { label: string }> = {
  info: { label: 'Info' }, warning: { label: 'Atenção' },
  error: { label: 'Erro' }, critical: { label: 'Crítico' },
};

export default function OccurrencesPanel() {
  const campoUid = useId();
  const { user } = useAuth();
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [machineFilter, setMachineFilter] = useState<string>('all');
  const [dateRange, setDateRange] = useState<string>('7');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showResolveModal, setShowResolveModal] = useState<ShiftOccurrence | null>(null);
  const [resolution, setResolution] = useState('');
  const [newOccurrence, setNewOccurrence] = useState({
    occurrence_type: 'incident' as ShiftOccurrence['occurrence_type'],
    severity: 'warning' as ShiftOccurrence['severity'],
    title: '', description: '', machine_id: '', photos: [] as string[],
  });
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: machines } = useQuery({
    queryKey: ['machines-active'],
    queryFn: async () => {
      const { data, error } = await supabase.from('machines').select('id, name, code').eq('is_active', true).order('name');
      if (error) throw error;
      return data;
    }
  });

  // A ocorrência precisa pertencer a uma passagem aberta em que o próprio usuário
  // seja o operador que sai ou que entra: é o que a policy de INSERT exige e o que
  // evita gravar o relato na passagem de outra pessoa.
  const usuarioId = user?.id;
  const { data: openHandover, isLoading: isLoadingHandover, isError: isHandoverError } = useQuery({
    queryKey: ['open-handover-do-usuario', usuarioId],
    enabled: !!usuarioId,
    queryFn: async () => {
      if (!usuarioId) return null;
      const { data, error } = await supabase.from('shift_handovers').select('id').eq('status', 'open')
        .or(`outgoing_operator_id.eq.${usuarioId},incoming_operator_id.eq.${usuarioId}`)
        .order('started_at', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data;
    }
  });
  const handoverId = openHandover?.id ?? null;

  const startDate = format(subDays(new Date(), parseInt(dateRange, 10)), 'yyyy-MM-dd');
  const { data: occurrences, isLoading } = useShiftOccurrences(undefined, {
    machineId: machineFilter !== 'all' ? machineFilter : undefined,
    type: typeFilter !== 'all' ? typeFilter : undefined,
    startDate,
  });
  const { addOccurrence, resolveOccurrence } = useShiftHandoverMutations();

  const filteredOccurrences = occurrences?.filter(occ => severityFilter === 'all' || occ.severity === severityFilter);
  const stats = {
    total: occurrences?.length || 0,
    open: occurrences?.filter(o => !o.resolved_at).length || 0,
    critical: occurrences?.filter(o => o.severity === 'critical' && !o.resolved_at).length || 0,
    resolved: occurrences?.filter(o => o.resolved_at).length || 0,
  };

  // Mesma rotina das evidencias de inspecao (LotInspectionsTab): valida pelos
  // magic bytes, sobe para `production-photos` sob o prefixo do usuario e grava
  // o caminho do objeto, nunca a URL assinada (ela expira).
  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    setIsUploading(true);
    try {
      // A.1.11: as fotos subiam inteiras e em serie. Agora recomprime (etapa 183)
      // e envia com teto de 3 envios simultaneos, preservando a ordem.
      type ResultadoFoto = { nome: string; path?: string; erro?: string };
      const resultados = await mapComLimite(Array.from(files), 3, async (file): Promise<ResultadoFoto> => {
        const validation = await validateFileMagicBytes(file);
        if (!validation.isValid) {
          return { nome: file.name, erro: `Arquivo recusado: ${validation.error}` };
        }
        const paraEnviar = await compressImage(file);
        // Nome do objeto como nas outras telas: so a extensao. O nome cru do
        // arquivo (acento, `/`, `#`) faz o Storage recusar a chave.
        const ext = (paraEnviar.name.split('.').pop() ?? '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        try {
          const upload = await uploadOwnedFile('production-photos', `occurrences/${Date.now()}-${crypto.randomUUID()}.${ext}`, paraEnviar);
          return { nome: file.name, path: upload.path };
        } catch {
          return { nome: file.name, erro: 'Falha no envio' };
        }
      });
      const uploadedPaths = resultados.flatMap((r) => (r.path ? [r.path] : []));
      for (const r of resultados) {
        if (!r.path) toast.error(`Erro ao enviar foto: ${r.nome}`);
      }
      if (uploadedPaths.length > 0) {
        setNewOccurrence(prev => ({ ...prev, photos: [...prev.photos, ...uploadedPaths] }));
        toast.success(`${uploadedPaths.length} foto(s) enviada(s)`);
      }
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = (index: number) => {
    setNewOccurrence(prev => ({ ...prev, photos: prev.photos.filter((_, i) => i !== index) }));
  };

  const handleAddOccurrence = async () => {
    if (!handoverId || !newOccurrence.title.trim() || !newOccurrence.description.trim()) return;
    await addOccurrence.mutateAsync({
      handover_id: handoverId, occurrence_type: newOccurrence.occurrence_type,
      severity: newOccurrence.severity, title: newOccurrence.title.trim(),
      description: newOccurrence.description.trim(), machine_id: newOccurrence.machine_id || null,
      job_id: null, occurred_at: new Date().toISOString(), resolution: null, photos: newOccurrence.photos,
    });
    setShowAddModal(false);
    setNewOccurrence({ occurrence_type: 'incident', severity: 'warning', title: '', description: '', machine_id: '', photos: [] });
  };

  const handleResolve = async () => {
    if (!showResolveModal || !resolution.trim()) return;
    await resolveOccurrence.mutateAsync({ id: showResolveModal.id, resolution: resolution.trim() });
    setShowResolveModal(null);
    setResolution('');
  };

  return (
    <div className="space-y-4">
      <OccurrenceStatsCards stats={stats} />

      {/* Filters and Actions */}
      <Card>
        <CardContent className="pt-4">
          <div className="flex flex-wrap gap-4 items-center justify-between">
            <div className="flex flex-wrap gap-4 items-center">
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-muted-foreground" /><span className="text-sm font-medium">Filtros:</span>
              </div>
              <Select value={dateRange} onValueChange={setDateRange}>
                <SelectTrigger className="w-[140px]"><SelectValue placeholder="Período" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Último dia</SelectItem>
                  <SelectItem value="7">Últimos 7 dias</SelectItem>
                  <SelectItem value="30">Últimos 30 dias</SelectItem>
                  <SelectItem value="90">Últimos 90 dias</SelectItem>
                </SelectContent>
              </Select>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-[150px]"><SelectValue placeholder="Tipo" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os tipos</SelectItem>
                  {Object.entries(OCCURRENCE_TYPES).map(([key, config]) => (<SelectItem key={key} value={key}>{config.label}</SelectItem>))}
                </SelectContent>
              </Select>
              <Select value={severityFilter} onValueChange={setSeverityFilter}>
                <SelectTrigger className="w-[140px]"><SelectValue placeholder="Severidade" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {Object.entries(SEVERITY_CONFIG).map(([key, config]) => (<SelectItem key={key} value={key}>{config.label}</SelectItem>))}
                </SelectContent>
              </Select>
              <Select value={machineFilter} onValueChange={setMachineFilter}>
                <SelectTrigger className="w-[150px]"><SelectValue placeholder="Máquina" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {machines?.map((m) => (<SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
            <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
              <DialogTrigger asChild>
                <Button><Plus className="h-4 w-4 mr-2" />Nova Ocorrência</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Registrar Ocorrência</DialogTitle>
                  <DialogDescription>Registre uma nova ocorrência do turno atual</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor={`${campoUid}-1`}>Tipo</Label>
                      <Select value={newOccurrence.occurrence_type} onValueChange={(v) => setNewOccurrence(prev => ({ ...prev, occurrence_type: v as ShiftOccurrence['occurrence_type'] }))}>
                        <SelectTrigger id={`${campoUid}-1`}><SelectValue /></SelectTrigger>
                        <SelectContent>{Object.entries(OCCURRENCE_TYPES).map(([key, config]) => (<SelectItem key={key} value={key}>{config.label}</SelectItem>))}</SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`${campoUid}-2`}>Severidade</Label>
                      <Select value={newOccurrence.severity} onValueChange={(v) => setNewOccurrence(prev => ({ ...prev, severity: v as ShiftOccurrence['severity'] }))}>
                        <SelectTrigger id={`${campoUid}-2`}><SelectValue /></SelectTrigger>
                        <SelectContent>{Object.entries(SEVERITY_CONFIG).map(([key, config]) => (<SelectItem key={key} value={key}>{config.label}</SelectItem>))}</SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`${campoUid}-3`}>Máquina (opcional)</Label>
                    <Select value={newOccurrence.machine_id || SELECT_SEM_OPCAO} onValueChange={(v) => setNewOccurrence(prev => ({ ...prev, machine_id: v === SELECT_SEM_OPCAO ? '' : v }))}>
                      <SelectTrigger id={`${campoUid}-3`}><SelectValue placeholder="Selecione a máquina" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SELECT_SEM_OPCAO}>Nenhuma</SelectItem>
                        {machines?.map((m) => (<SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`${campoUid}-4`}>Título</Label>
                    <Input id={`${campoUid}-4`} value={newOccurrence.title} onChange={(e) => setNewOccurrence(prev => ({ ...prev, title: e.target.value }))} placeholder="Breve descrição da ocorrência" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`${campoUid}-5`}>Descrição detalhada</Label>
                    <Textarea id={`${campoUid}-5`} value={newOccurrence.description} onChange={(e) => setNewOccurrence(prev => ({ ...prev, description: e.target.value }))} placeholder="Descreva em detalhes o que aconteceu..." rows={4} />
                  </div>
                  {/* Conflito aditivo resolvido: o aviso de passagem de turno vem da
                      #515 e o anexo de fotos, da #559. Os dois lados ficam, e o
                      `disabled` do Registrar soma as duas condições. */}
                  {isLoadingHandover ? (
                    <p className="text-sm text-muted-foreground">Verificando sua passagem de turno aberta...</p>
                  ) : isHandoverError ? (
                    <p className="text-sm text-destructive">Não foi possível verificar sua passagem de turno. Tente novamente.</p>
                  ) : !handoverId ? (
                    <p className="text-sm text-destructive">
                      Você não tem passagem de turno aberta. Abra uma passagem de turno (ou peça para ser incluído na que está aberta) antes de registrar a ocorrência.
                    </p>
                  ) : null}
                  <div className="space-y-3">
                    <Label htmlFor="occurrence-photos" className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      <Camera className="h-3.5 w-3.5" /> Fotos da ocorrência
                    </Label>
                    <input ref={fileInputRef} id="occurrence-photos" type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoUpload} />
                    <Button type="button" variant="outline" size="sm" className="w-full border-dashed" onClick={() => fileInputRef.current?.click()} disabled={isUploading}>
                      {isUploading ? (<><Loader2 className="h-4 w-4 mr-2 animate-spin" />Enviando...</>) : (<><Upload className="h-4 w-4 mr-2" />Anexar fotos</>)}
                    </Button>
                    {newOccurrence.photos.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Nenhuma foto anexada</p>
                    ) : (
                      <div className="grid grid-cols-4 gap-2">
                        {newOccurrence.photos.map((photo, index) => (
                          <div key={photo} className="relative group aspect-square">
                            <StoredEvidenceImage stored={photo} bucket="production-photos" alt={`Foto ${index + 1}`} className="w-full h-full object-cover rounded-md border" />
                            <Button type="button" variant="destructive" size="icon" className="absolute -top-1 -right-1 h-5 w-5" aria-label={`Remover foto ${index + 1}`} onClick={() => handleRemovePhoto(index)}>
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setShowAddModal(false)}>Cancelar</Button>
                    <Button onClick={handleAddOccurrence} disabled={!handoverId || !newOccurrence.title.trim() || !newOccurrence.description.trim() || addOccurrence.isPending || isUploading}>Registrar</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </CardContent>
      </Card>

      {/* Occurrences List */}
      <Card>
        <CardHeader>
          <CardTitle>Ocorrências</CardTitle>
          <CardDescription>Histórico de ocorrências registradas durante as passagens de turno</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">{Array(5).fill(0).map((_, i) => (<Skeleton key={i} className="h-24 w-full" />))}</div>
          ) : filteredOccurrences && filteredOccurrences.length > 0 ? (
            <div className="space-y-3">
              {filteredOccurrences.map((occ) => (
                <OccurrenceItem key={occ.id} occurrence={occ} onResolve={(o) => setShowResolveModal(o)} />
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <AlertTriangle className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <h3 className="font-semibold">Nenhuma ocorrência encontrada</h3>
              <p className="text-sm text-muted-foreground">Ajuste os filtros ou registre uma nova ocorrência</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Resolve Modal */}
      <Dialog open={!!showResolveModal} onOpenChange={() => setShowResolveModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Resolver Ocorrência</DialogTitle>
            <DialogDescription>{showResolveModal?.title}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-6`}>Resolução</Label>
              <Textarea id={`${campoUid}-6`} value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="Descreva como a ocorrência foi resolvida..." rows={4} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowResolveModal(null)}>Cancelar</Button>
              <Button onClick={handleResolve} disabled={!resolution.trim() || resolveOccurrence.isPending}>
                <CheckCircle2 className="h-4 w-4 mr-1" />Resolver
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
