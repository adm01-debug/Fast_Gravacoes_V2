import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { defectTriageResolver } from '../types/defectPhotoRef';
import {
  DEFECT_TYPE_LABELS,
  SEVERITY_LABELS,
  DECISION_LABELS,
  type DefectTriageForm,
  type DefectTriageFormInput,
  type PackagingDefectType,
  type PackagingDefectSeverity,
  type PackagingDefectDecision,
} from '../types/packaging.schema';
import { useEffect, useMemo, useState, useId, useRef } from 'react';
import { packagingService } from '../services/packagingService';
import { useAuth } from '@/features/auth';
import { useFormDraft } from '@/hooks/useFormDraft';
import { toast } from 'sonner';

export interface DefectTriagePayload extends DefectTriageForm {
  requestId: string;
}

interface Props {
  taskId: string;
  defectReasons?: string[];
  onSubmit: (values: DefectTriagePayload) => Promise<void> | void;
  submitting?: boolean;
}

const TODOS_OS_MOTIVOS = Object.entries(DEFECT_TYPE_LABELS);

export function DefectTriageForm({ taskId, defectReasons, onSubmit, submitting }: Props) {
  const campoUid = useId();
  // Motivos oferecidos vêm de packaging_settings.defect_reasons; sem a linha de
  // configuracao (ou com lista vazia) oferece todos os tipos conhecidos.
  const motivos = useMemo(() => {
    if (!defectReasons?.length) return TODOS_OS_MOTIVOS;
    const filtrados = TODOS_OS_MOTIVOS.filter(([chave]) => defectReasons.includes(chave));
    return filtrados.length > 0 ? filtrados : TODOS_OS_MOTIVOS;
  }, [defectReasons]);
  const [uploading, setUploading] = useState(false);
  // A.18.122: a triagem de defeito tem quantidade, motivo, severidade,
  // decisao e observacao — a foto e tirada na bancada e a aba fechada no meio
  // perdia tudo. Rascunho por tarefa: cada OS tem o seu.
  const { user } = useAuth();
  const { draft: rascunho, saveDraft: salvarRascunho, clearDraft: limparRascunho } =
    useFormDraft<DefectTriageForm>({ formId: `defect-triage-${taskId}`, userId: user?.id });
  const rascunhoAvisado = useRef(false);
  const enviando = useRef(false);
  const form = useForm<DefectTriageFormInput, unknown, DefectTriageForm>({
    // Resolver local: o esquema compartilhado reprova o caminho do storage
    // devolvido pelo upload (packaging.schema.ts:66) com "Invalid URL".
    resolver: defectTriageResolver,
    defaultValues: rascunho?.values ?? {
      quantity: 1,
      defect_type: 'other',
      severity: 'minor',
      photo_url: '',
      notes: '',
      loss_reason: '',
    },
  });

  useEffect(() => {
    if (!rascunho || rascunhoAvisado.current) return;
    rascunhoAvisado.current = true;
    toast.info('Rascunho da triagem restaurado: continue de onde parou.');
  }, [rascunho]);

  // A lista do banco pode chegar depois do primeiro render: se o motivo escolhido
  // nao estiver mais nela, volta para o primeiro da lista.
  useEffect(() => {
    const atual = form.getValues('defect_type');
    if (!motivos.some(([chave]) => chave === atual)) {
      form.setValue('defect_type', motivos[0][0] as PackagingDefectType);
    }
  }, [motivos, form]);

  const handleFile = async (file: File | null) => {
    if (!file) return;
    try {
      setUploading(true);
      const url = await packagingService.uploadDefectPhoto(taskId, file);
      form.setValue('photo_url', url);
      toast.success('Foto enviada');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao enviar foto');
    } finally {
      setUploading(false);
    }
  };

  const handleFormSubmit = async (values: DefectTriageForm) => {
    enviando.current = true;
    // request_id: chave de idempotência única por submissão. O React Query reusa as
    // mesmas variables no retry automático; a RPC (F-010) retorna sem efeito se a
    // mesma chave já foi processada, evitando defeito/quantidade duplicados.
    await onSubmit({ ...values, requestId: crypto.randomUUID() });
    // A triagem e formulario de envio unico: o rascunho morre ao registrar.
    limparRascunho();
    enviando.current = false;
  };

  // Grava a cada alteracao (inclusive a foto, que entra por setValue) e apaga
  // quando o formulario volta aos valores de fabrica.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/incompatible-library -- RHF watch() nao memoizavel por design
    const subscription = form.watch((values) => {
      if (enviando.current) return;
      const util = Boolean(values.photo_url) || String(values.notes ?? '').trim() !== ''
        || String(values.loss_reason ?? '').trim() !== '' || Number(values.quantity) !== 1;
      if (util) salvarRascunho(values as DefectTriageForm);
      else limparRascunho();
    });
    return () => subscription.unsubscribe();
  }, [form, salvarRascunho, limparRascunho]);

  return (
    <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="quantity">Quantidade</Label>
          <Input id="quantity" type="number" min={1} {...form.register('quantity')} />
          {form.formState.errors.quantity && (
            <p className="text-xs text-destructive mt-1">{form.formState.errors.quantity.message}</p>
          )}
        </div>
        <div>
          <Label htmlFor={`${campoUid}-1`}>Tipo de defeito</Label>
          <Select
            value={form.watch('defect_type')}
            onValueChange={(v) => form.setValue('defect_type', v as PackagingDefectType)}
          >
            <SelectTrigger id={`${campoUid}-1`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {motivos.map(([k, label]) => (
                <SelectItem key={k} value={k}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor={`${campoUid}-2`}>Severidade</Label>
          <Select
            value={form.watch('severity')}
            onValueChange={(v) => form.setValue('severity', v as PackagingDefectSeverity)}
          >
            <SelectTrigger id={`${campoUid}-2`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(SEVERITY_LABELS).map(([k, label]) => (
                <SelectItem key={k} value={k}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor={`${campoUid}-3`}>Decisão</Label>
          <Select
            value={form.watch('decision') ?? ''}
            onValueChange={(v) => form.setValue('decision', v as PackagingDefectDecision)}
          >
            <SelectTrigger id={`${campoUid}-3`}><SelectValue placeholder="Selecione uma decisão" /></SelectTrigger>
            <SelectContent>
              {Object.entries(DECISION_LABELS).map(([k, label]) => (
                <SelectItem key={k} value={k}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {form.formState.errors.decision && (
            <p className="text-xs text-destructive mt-1">{form.formState.errors.decision.message}</p>
          )}
        </div>
      </div>
      {form.watch('decision') === 'rework' && (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
          Ao registrar, um novo pedido de <strong>retrabalho</strong> será criado automaticamente
          na fila de produção com a mesma técnica e cliente, na quantidade defeituosa informada.
        </div>
      )}
      <div>
        {(() => {
          const photoRequired = form.watch('severity') === 'critical' || form.watch('decision') === 'rework';
          return (
            <>
              <Label htmlFor="defect-photo">
                Foto {photoRequired ? <span className="text-destructive">*</span> : '(opcional)'}
              </Label>
              <Input
                id="defect-photo"
                type="file"
                accept="image/*"
                disabled={uploading}
                onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
              />
              {photoRequired && !form.watch('photo_url') && (
                <p className="text-xs text-amber-400 mt-1">
                  Anexe uma foto para {form.watch('severity') === 'critical' ? 'defeitos críticos' : 'pedidos de retrabalho'}.
                </p>
              )}
              {form.watch('photo_url') && (
                <p className="text-xs text-muted-foreground mt-1">Foto anexada.</p>
              )}
              {form.formState.errors.photo_url && (
                <p className="text-xs text-destructive mt-1">{form.formState.errors.photo_url.message}</p>
              )}
            </>
          );
        })()}
      </div>
      <div>
        <Label htmlFor="notes">Observações</Label>
        <Textarea id="notes" rows={3} {...form.register('notes')} />
        {form.formState.errors.notes && (
          <p className="text-xs text-destructive mt-1">{form.formState.errors.notes.message}</p>
        )}
      </div>
      <div>
        <Label htmlFor="loss_reason">Motivo da perda</Label>
        <Textarea
          id="loss_reason"
          rows={2}
          placeholder="Obrigatório quando a rejeição superar 5% da quantidade recebida"
          {...form.register('loss_reason')}
        />
        {form.formState.errors.loss_reason && (
          <p className="text-xs text-destructive mt-1">{form.formState.errors.loss_reason.message}</p>
        )}
      </div>
      {form.watch('severity') === 'critical' && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
          Defeito crítico: a tarefa será colocada em <strong>espera</strong> e o coordenador deve ser notificado.
        </div>
      )}
      <Button type="submit" disabled={submitting || uploading} className="w-full">
        {submitting ? 'Registrando…' : 'Registrar defeito'}
      </Button>
    </form>
  );
}
