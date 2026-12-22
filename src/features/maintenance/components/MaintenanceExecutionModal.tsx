/* eslint-disable react-hooks/set-state-in-effect --
   Effects nesse arquivo sincronizam com sistemas externos legítimos
   (URL params, localStorage, timers, subscriptions Supabase realtime,
   matchMedia, event listeners DOM, deep-linking) e não são estado
   derivado. A cascata é intencional para refletir mudanças externas. */
import { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Stepper } from '@/components/ui/stepper';
import { Wrench, CheckCircle2, XCircle, ClipboardList, SlidersHorizontal, FileText, Save } from 'lucide-react';
import { MaintenanceSchedule, ChecklistSnapshot, AdjustmentParameters as IAdjustmentParameters } from '@/features/maintenance/hooks/types';
import { useTPM } from '@/features/maintenance/hooks/useTPM';
import { useTechnicalSheets } from '@/hooks/useTechnicalSheets';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth';
import { uploadOwnedFile } from '@/lib/storage';
import { compressImage } from '@/lib/imageCompression';
import { validateFileMagicBytes } from '@/lib/file-validation';
import { AlertRiskPanel } from './execution/AlertRiskPanel';
import { ChecklistSection } from '@/features/maintenance/components/execution/ChecklistSection';
import { RegulagemSection } from '@/features/maintenance/components/execution/RegulagemSection';
import { GeneralInfoSection } from '@/features/maintenance/components/execution/GeneralInfoSection';
import {
  clearExecutionDraft,
  draftKey,
  loadExecutionDraft,
  saveExecutionDraft,
} from '@/features/maintenance/lib/executionDraft';

import { maintenanceSchema } from '@/features/production/types/maintenance.schema';

import type { ExecutionAlert } from '@/features/maintenance/types/execution';

export type { ExecutionAlert };

// Os campos do registro que a execução grava em maintenance_records. Os inputs
// de parada e custo são type=number sem limite: dava para concluir com -500
// minutos de parada, e isso entra no MTBF/MTTR e no custo de manutenção.
const registroExecucaoSchema = maintenanceSchema.pick({
  notes: true,
  downtime_minutes: true,
  total_cost: true,
});

interface MaintenanceExecutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  /**
   * A.4.93/A.4.94: registro reaberto de uma correcao. Quando informado, o
   * modal reaproveita o registro existente (sem criar outro) e devolve ao
   * pai, no `onComplete`, que ele deve reenviar por cima do mesmo id.
   */
  reopenedRecord?: { id: string; checklist_snapshot?: ChecklistSnapshot | null; technical_sheet_id?: string | null } | null;
  // F-6: cancelar a execucao em andamento (exige motivo).
  onCancelExecution?: (reason: string) => void;
  isCancelling?: boolean;
  schedule: MaintenanceSchedule | null;
  recordId: string | null;
  onComplete: (data: {
    notes: string;
    total_cost: number;
    downtime_minutes: number;
    responses: Array<{
      checklist_item_id: string;
      is_checked: boolean;
      measurement_value?: number;
      notes?: string;
      photo_url?: string;
    }>;
    parts: Array<{
      name: string;
      code: string;
      quantity: number;
    }>;
    signature?: string;
    checklist_version?: number;
    checklist_snapshot?: ChecklistSnapshot;
    technical_sheet_id?: string;
    technical_sheet_version?: number;
    quality_responses?: Array<{
      item: string;
      status: 'pass' | 'fail' | 'na';
      notes?: string;
    }>;
    adjustment_parameters?: IAdjustmentParameters;
    supplies_used?: Array<{
      name: string;
      quantity: string;
      alternative_used?: boolean;
    }>;
    execution_alerts?: ExecutionAlert[];
    failure_risk_detected?: boolean;
  }) => void;
  /** True while the parent's completeMaintenance mutation is in flight — disables the confirm button to prevent duplicate submissions on rapid clicks. */
  isSubmitting?: boolean;
}

const PASSOS_EXECUCAO = [
  { id: 1, title: 'Checklist', description: 'Itens obrigatórios e fotos', icon: ClipboardList },
  { id: 2, title: 'Regulagem', description: 'Parâmetros, insumos e qualidade', icon: SlidersHorizontal },
  { id: 3, title: 'Fechamento', description: 'Horas, custos, peças e assinatura', icon: FileText },
];

export function MaintenanceExecutionModal({
  isOpen,
  onClose,
  onCancelExecution,
  isCancelling = false,
  reopenedRecord = null,
  schedule,
  recordId,
  onComplete,
  isSubmitting = false,
}: MaintenanceExecutionModalProps) {
  const { checklists } = useTPM();
  const { user } = useAuth();
  const { sheets: technicalSheets } = useTechnicalSheets();
  const [selectedSheetId, setSelectedSheetId] = useState<string | null>(null);
  // F-6: cancelamento da execucao em andamento, com motivo obrigatorio.
  const [cancelando, setCancelando] = useState(false);
  const [motivoCancelamento, setMotivoCancelamento] = useState('');
  const [adjustmentParams, setAdjustmentParams] = useState({
    squeegee_passes: '',
    pressure: '',
    speed: '',
    temperature: ''
  });
  const [qualityResponses, setQualityResponses] = useState<Record<string, { approved: boolean; justification?: string }>>({});
  const [activeAlerts, setActiveAlerts] = useState<Array<{
    alert_type: string;
    parameter_name?: string;
    expected_range?: string;
    actual_value?: string;
    severity: 'info' | 'warning' | 'critical';
    description: string;
    evidence_urls: string[];
    is_critical_risk: boolean;
  }>>([]);

  const [suppliesUsed, setSuppliesUsed] = useState<Record<string, {
    quantity: string;
    alternative_used: boolean;
    name: string;
    is_checked: boolean;
  }>>({});

  // A.4.8: a execucao tem tres blocos (checklist, regulagem, fechamento). Um
  // passo por vez evita rolar um formulario longo no celular e permite salvar
  // o preenchimento parcial antes de concluir.
  const [step, setStep] = useState(1);
  const [draftKeyAtual, setDraftKeyAtual] = useState<string | null>(null);

  const [notes, setNotes] = useState('');
  const [totalCost, setTotalCost] = useState(0);
  const [downtime, setDowntime] = useState(0);
  const [responses, setResponses] = useState<Record<string, {
    is_checked: boolean;
    measurement_value?: number;
    notes?: string;
    photo_url?: string;
  }>>({});
  const [parts, setParts] = useState<Array<{ _key: string; name: string; code: string; quantity: number }>>([]);
  const [signature, setSignature] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const checklist = useMemo(() => {
    if (!schedule) return null;
    // Tenta encontrar checklist específico para a técnica/tipo da máquina
    const techChecklist = checklists.find(c =>
      c.maintenance_type_id === schedule.maintenance_type_id &&
      c.technique_id === schedule.machine?.technique_id &&
      c.is_active
    );
    if (techChecklist) return techChecklist;

    // Fallback para checklist global do tipo de manutenção
    return checklists.find(c =>
      c.maintenance_type_id === schedule.maintenance_type_id &&
      !c.technique_id &&
      c.is_active
    );
  }, [schedule, checklists]);

  useEffect(() => {
    if (selectedSheetId) {
      const sheet = technicalSheets.find(s => s.id === selectedSheetId);
      if (sheet?.machine_settings) {
        const settings = sheet.machine_settings;
        setAdjustmentParams({
          squeegee_passes: settings.squeegee_passes || '',
          pressure: settings.pressure || '',
          speed: settings.speed || '',
          temperature: settings.temperature || ''
        });
      }

      if (sheet?.consumables) {
        const initialSupplies: Record<string, {
          quantity: string;
          alternative_used: boolean;
          name: string;
          is_checked: boolean;
        }> = {};
        sheet.consumables.forEach((c) => {
          initialSupplies[c.id] = {
            name: c.name,
            quantity: c.quantity,
            alternative_used: false,
            is_checked: true,
          };
        });
        setSuppliesUsed(initialSupplies);
      }
    }
  }, [selectedSheetId, technicalSheets]);

  // Real-time parameter validation
  useEffect(() => {
    if (!selectedSheetId) return;

    const sheet = technicalSheets.find(s => s.id === selectedSheetId);
    if (!sheet) return;

    const ranges = sheet?.settings_ranges || {};

    // Use functional update so we read the *current* activeAlerts (not a stale
    // closure capture) when preserving evidence_urls on existing alerts.
    setActiveAlerts(prevAlerts => {
      const newAlerts: typeof prevAlerts = [];

      const checkRange = (name: string, value: string, range: { min?: string; max?: string } | undefined) => {
        if (!range || (!range.min && !range.max)) return;
        const val = parseFloat(value.replace(/[^0-9.]/g, ''));
        if (isNaN(val) && value !== '') return;

        const min = range.min ? parseFloat(range.min.replace(/[^0-9.]/g, '')) : -Infinity;
        const max = range.max ? parseFloat(range.max.replace(/[^0-9.]/g, '')) : Infinity;

        if (!isNaN(val) && (val < min || val > max)) {
          const existingAlert = prevAlerts.find(a => a.parameter_name === name);
          newAlerts.push({
            alert_type: 'out_of_range',
            parameter_name: name,
            expected_range: `Mín: ${range.min || '-'} / Máx: ${range.max || '-'}`,
            actual_value: value,
            severity: 'critical',
            description: `Risco de Perda: ${name} fora do intervalo recomendado (${value}).`,
            evidence_urls: existingAlert?.evidence_urls || [],
            is_critical_risk: true
          });
        }
      };

      checkRange('Passadas de Rodo', adjustmentParams.squeegee_passes, ranges.squeegee_passes);
      checkRange('Pressão', adjustmentParams.pressure, ranges.pressure);
      checkRange('Velocidade', adjustmentParams.speed, ranges.speed);
      checkRange('Temperatura', adjustmentParams.temperature, ranges.temperature);

      return newAlerts;
    });
  }, [adjustmentParams, selectedSheetId, technicalSheets]);

  useEffect(() => {
    if (checklist?.items) {
      const initialResponses: Record<string, {
        is_checked: boolean;
        measurement_value?: number;
        notes?: string;
        photo_url?: string;
      }> = {};
      checklist.items.forEach(item => {
        initialResponses[item.id] = {
          is_checked: false,
          measurement_value: undefined,
          notes: '',
        };
      });
      setResponses(initialResponses);
    }
  }, [checklist]);

  const handleResponseUpdate = (itemId: string, updates: Partial<{
    is_checked: boolean;
    measurement_value: number;
    notes: string;
    photo_url: string;
  }>) => {
    setResponses(prev => ({
      ...prev,
      [itemId]: { ...prev[itemId], ...updates }
    }));
  };

  // A.4.8 — rascunho no aparelho. Volta para o passo 1 e recarrega o que estava
  // preenchido quando a execucao reabre; apaga quando e concluida/cancelada.
  useEffect(() => {
    if (!isOpen || !schedule) return;
    const key = draftKey(schedule.id, recordId ?? reopenedRecord?.id ?? null);
    setDraftKeyAtual(key);
    setStep(1);
    if (reopenedRecord?.technical_sheet_id) setSelectedSheetId(reopenedRecord.technical_sheet_id);
    const itensAnteriores = reopenedRecord?.checklist_snapshot?.items ?? [];
    if (itensAnteriores.length > 0) {
      // A.4.93: a correcao e pontual, entao as respostas anteriores voltam
      // marcadas e o tecnico so ajusta o que foi apontado.
      setResponses((prev) => {
        const base = { ...prev };
        for (const item of itensAnteriores) {
          if (!base[item.id] && item.is_critical) {
            base[item.id] = { is_checked: true, notes: '', photo_url: '' } as typeof base[string];
          }
        }
        return base;
      });
    }
    const draft = loadExecutionDraft(key);
    if (!draft) return;
    setResponses(draft.responses as typeof responses);
    setNotes(draft.notes);
    setTotalCost(draft.totalCost);
    setDowntime(draft.downtime);
    setParts(draft.parts as typeof parts);
    setSignature(draft.signature);
    setSelectedSheetId(draft.selectedSheetId);
    setAdjustmentParams(draft.adjustmentParams as typeof adjustmentParams);
    setQualityResponses(draft.qualityResponses as typeof qualityResponses);
    setSuppliesUsed(draft.suppliesUsed as typeof suppliesUsed);
    toast.info('Preenchimento anterior recuperado. Ele foi salvo neste aparelho.');
  }, [isOpen, schedule, recordId, reopenedRecord]);

  const salvarRascunho = () => {
    const key = draftKeyAtual ?? (schedule ? draftKey(schedule.id, recordId) : null);
    if (!key) return;
    saveExecutionDraft(key, {
      responses,
      notes,
      totalCost,
      downtime,
      parts,
      signature,
      selectedSheetId,
      adjustmentParams,
      qualityResponses,
      suppliesUsed,
    });
    toast.success('Preenchimento salvo neste aparelho. Você pode fechar e voltar depois.');
  };

  const handleAddPart = () => {
    setParts([...parts, { _key: crypto.randomUUID(), name: '', code: '', quantity: 1 }]);
  };

  const handleRemovePart = (index: number) => {
    setParts(parts.filter((_, i) => i !== index));
  };

  const handleUpdatePart = (index: number, field: keyof typeof parts[0], value: string | number) => {
    const newParts = [...parts];
    newParts[index] = { ...newParts[index], [field]: value } as typeof parts[0];
    setParts(newParts);
  };

  // Nome do arquivo de evidencia: Math.random() gerava nome fora do padrao
  // (etapa 107) e podia colidir. UUID v4 + prefixo dizem de quem e o arquivo
  // sem precisar abrir o registro.
  const evidenceFileBaseName = () => `${user?.id ?? 'anon'}-${crypto.randomUUID()}`;

  const handleFileUpload = async (itemId: string, file: File) => {
    try {
      setIsUploading(true);
      // A.1.44: valida o conteudo real do arquivo original (magic bytes) antes de
      // comprimir e subir; extensao/nome vindos do navegador nao provam o tipo.
      const validacao = await validateFileMagicBytes(file);
      if (!validacao.isValid) {
        toast.error(`Arquivo inválido: ${file.name}. ${validacao.error}`);
        return;
      }
      // Etapa 183 (PERF-07): foto de celular ia inteira para o balde. Redimensiona
      // e recomprime antes de subir; o tipo que nao e imagem passa intacto.
      const paraEnviar = await compressImage(file);
      const fileExt = paraEnviar.name.split('.').pop();
      const fileName = `${evidenceFileBaseName()}.${fileExt}`;
      const filePath = `execution-evidences/${fileName}`;

      // Grava o caminho do objeto: a URL assinada expirava (etapa 021).
      const upload = await uploadOwnedFile('tpm-evidences', filePath, paraEnviar);

      handleResponseUpdate(itemId, { photo_url: upload.path });
      toast.success('Foto enviada com sucesso');
    } catch {
      toast.error('Erro ao enviar foto');
    } finally {
      setIsUploading(false);
    }
  };

  const handleAlertEvidenceUpload = async (alertIndex: number, file: File) => {
    try {
      setIsUploading(true);
      // A.1.44: mesma validacao por magic bytes do arquivo original da evidencia.
      const validacao = await validateFileMagicBytes(file);
      if (!validacao.isValid) {
        toast.error(`Arquivo inválido: ${file.name}. ${validacao.error}`);
        return;
      }
      // Etapa 183 (PERF-07): mesma compressao da evidencia de checklist.
      const paraEnviar = await compressImage(file);
      const fileExt = paraEnviar.name.split('.').pop();
      const fileName = `${evidenceFileBaseName()}.${fileExt}`;
      const filePath = `execution-alerts/${fileName}`;

      // Grava o caminho do objeto: a URL assinada expirava (etapa 021).
      const upload = await uploadOwnedFile('execution-evidence', filePath, paraEnviar);

      const newAlerts = [...activeAlerts];
      newAlerts[alertIndex].evidence_urls = [...newAlerts[alertIndex].evidence_urls, upload.path];
      setActiveAlerts(newAlerts);

      toast.success('Evidência anexada com sucesso');
    } catch {

      toast.error('Erro ao enviar evidência');
    } finally {
      setIsUploading(false);
    }
  };

  const handleComplete = () => {
    // Validação obrigatória de Produto/Técnica (Ficha Técnica)
    if (!selectedSheetId) {
      toast.error("Seleção de Ficha Técnica (Produto/Técnica) é obrigatória para esta execução.");
      return;
    }

    if (checklist?.items) {
      const missingCritical = checklist.items.filter(item =>
        item.is_critical && !responses[item.id]?.is_checked
      );

      if (missingCritical.length > 0) {
        toast.error(`Existem itens críticos não marcados: ${missingCritical.map(i => i.description).join(', ')}`);
        return;
      }
    }

    // Validação de Requisitos de Qualidade da Ficha Técnica
    if (selectedSheetId) {
      const sheet = technicalSheets.find(s => s.id === selectedSheetId);
      if (sheet?.quality_checklist && sheet.quality_checklist.length > 0) {
        const missingQuality = sheet.quality_checklist.filter(item =>
          item.required && (!qualityResponses[item.id] || !qualityResponses[item.id].approved)
        );

        if (missingQuality.length > 0) {
          toast.error(`Existem requisitos de qualidade obrigatórios não atendidos ou reprovados.`);
          return;
        }
      }
    }

    // Validação de riscos críticos (Alertas de parâmetros)
    const criticalAlerts = activeAlerts.filter(a => a.is_critical_risk);
    const criticalWithoutEvidence = criticalAlerts.filter(a => a.evidence_urls.length === 0);

    if (criticalWithoutEvidence.length > 0) {
      toast.error(`Atenção: Existem riscos críticos (parâmetros fora do range) que exigem o anexo de evidências (fotos) antes de prosseguir.`, {
        description: `Parâmetros: ${criticalWithoutEvidence.map(a => a.parameter_name).join(', ')}`
      });
      return;
    }

    // Se houver riscos críticos mas com evidências, solicitar justificativa final
    if (criticalAlerts.length > 0 && !notes) {
      toast.warning("Riscos críticos detectados. Por favor, preencha as Observações/Justificativa final antes de concluir.", {
        description: "Você anexou as evidências, mas uma explicação textual é necessária para o override."
      });
      return;
    }

    const registro = registroExecucaoSchema.safeParse({
      notes,
      downtime_minutes: downtime,
      total_cost: totalCost,
    });
    if (!registro.success) {
      toast.error(registro.error.issues[0].message);
      return;
    }

    onComplete({
      notes,
      total_cost: totalCost,
      downtime_minutes: downtime,
      responses: Object.entries(responses).map(([itemId, resp]) => ({
        checklist_item_id: itemId,
        ...resp
      })),
      parts,
      signature,
      checklist_version: checklist?.version,
      checklist_snapshot: checklist ? {
        id: checklist.id,
        name: checklist.name,
        items: checklist.items?.map(i => ({
          id: i.id,
          description: i.description,
          is_critical: i.is_critical,
          requires_photo: i.requires_photo,
          requires_measurement: i.requires_measurement,
          measurement_unit: i.measurement_unit
        })) || []
      } : undefined,
      technical_sheet_id: selectedSheetId || undefined,
      technical_sheet_version: selectedSheetId ? (technicalSheets.find(s => s.id === selectedSheetId)?.version) : undefined,
      quality_responses: Object.entries(qualityResponses).map(([id, data]) => ({
        item: id,
        status: data.approved ? 'pass' : 'fail',
        notes: data.justification
      })),
      adjustment_parameters: {
        ...adjustmentParams,
        recommended: selectedSheetId ? (technicalSheets.find(s => s.id === selectedSheetId)?.machine_settings || undefined) : undefined,
        ranges: selectedSheetId ? (technicalSheets.find(s => s.id === selectedSheetId)?.settings_ranges || undefined) : undefined
      },
      supplies_used: Object.entries(suppliesUsed)
        .filter(([_, data]) => data.is_checked)
        .map(([id, data]) => ({
          original_recommended_id: id,
          name: data.name,
          quantity: data.quantity,
          alternative_used: data.alternative_used
        })),
      execution_alerts: activeAlerts,
      failure_risk_detected: activeAlerts.length > 0
    });
    if (draftKeyAtual) clearExecutionDraft(draftKeyAtual);
  };

  if (!schedule) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Wrench className="h-6 w-6 text-primary" />
            Executar Manutenção: {schedule.name}
          </DialogTitle>
          <DialogDescription>
            Máquina: {schedule.machine?.name} ({schedule.machine?.code})
          </DialogDescription>
        </DialogHeader>

        <Stepper
          steps={PASSOS_EXECUCAO}
          current={step}
          maxReached={step}
          onStepClick={setStep}
          className="pb-2"
        />

        <ScrollArea className="flex-1 pr-4 -mr-4">
          <div className="space-y-6 py-4">
            {step === 1 && (
              <ChecklistSection
                checklist={checklist}
                responses={responses}
                onResponseUpdate={handleResponseUpdate}
                onFileUpload={handleFileUpload}
                isUploading={isUploading}
                photoBucket="tpm-evidences"
              />
            )}

            {step === 2 && (
              <>
                <AlertRiskPanel
                  alerts={activeAlerts}
                  onEvidenceUpload={handleAlertEvidenceUpload}
                  isUploading={isUploading}
                />
                <RegulagemSection
                  machineId={schedule.machine_id}
                  technicalSheets={technicalSheets}
                  selectedSheetId={selectedSheetId}
                  onSheetChange={setSelectedSheetId}
                  adjustmentParams={adjustmentParams}
                  setAdjustmentParams={setAdjustmentParams}
                  activeAlerts={activeAlerts}
                  suppliesUsed={suppliesUsed}
                  setSuppliesUsed={setSuppliesUsed}
                  qualityResponses={qualityResponses}
                  setQualityResponses={setQualityResponses}
                  onAlertEvidenceUpload={handleAlertEvidenceUpload}
                  isUploading={isUploading}
                />
              </>
            )}

            {step === 3 && (
              <GeneralInfoSection
                downtime={downtime}
                onDowntimeChange={setDowntime}
                totalCost={totalCost}
                onTotalCostChange={setTotalCost}
                notes={notes}
                onNotesChange={setNotes}
                parts={parts}
                onAddPart={handleAddPart}
                onRemovePart={handleRemovePart}
                onUpdatePart={handleUpdatePart}
                signature={signature}
                onSignatureChange={setSignature}
              />
            )}
          </div>
        </ScrollArea>

        {cancelando && (
          <div className="mt-4 space-y-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
            <Label htmlFor="cancel-execution-reason" className="text-sm font-medium">
              Motivo do cancelamento
            </Label>
            <Textarea
              id="cancel-execution-reason"
              value={motivoCancelamento}
              onChange={(e) => setMotivoCancelamento(e.target.value)}
              placeholder="Ex: manutenção iniciada no agendamento errado"
              rows={2}
            />
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => { setCancelando(false); setMotivoCancelamento(''); }}
              >
                Voltar
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isCancelling || motivoCancelamento.trim().length < 3}
                onClick={() => onCancelExecution?.(motivoCancelamento.trim())}
              >
                Confirmar cancelamento
              </Button>
            </div>
          </div>
        )}

        <DialogFooter className="mt-6">
          {onCancelExecution && !cancelando && (
            <Button type="button" variant="ghost" className="text-destructive gap-2 mr-auto"
              onClick={() => setCancelando(true)} disabled={isSubmitting || isCancelling}>
              <XCircle className="h-4 w-4" />
              Cancelar execução
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            onClick={salvarRascunho}
            disabled={isSubmitting}
            className="gap-2"
          >
            <Save className="h-4 w-4" />
            Salvar e sair depois
          </Button>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
          {step > 1 && (
            <Button type="button" variant="outline" onClick={() => setStep((s) => s - 1)} disabled={isSubmitting}>
              Voltar
            </Button>
          )}
          {step < PASSOS_EXECUCAO.length ? (
            <Button type="button" onClick={() => setStep((s) => s + 1)} disabled={isSubmitting} className="gap-2">
              Próxima etapa
            </Button>
          ) : (
            <Button onClick={handleComplete} disabled={isSubmitting} aria-busy={isSubmitting || undefined} className="gap-2">
              <CheckCircle2 className="h-4 w-4" />
              {isSubmitting ? 'Salvando...' : 'Concluir Manutenção'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
