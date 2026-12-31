/* eslint-disable react-hooks/incompatible-library -- Padrões intencionais: sync com sistemas externos, memoização manual por performance, integração com libs (dnd-kit, framer-motion, supabase realtime). */
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button, LoadingButton } from "@/components/ui/button";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CalendarIcon, Plus, ArrowRight, ArrowLeft, AlertCircle } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSchedulingData } from '@/features/jobs';
import { jobFormFieldsSchema } from '@/schemas';
import { supabase } from '@/integrations/supabase/client';
import { calculateEstimatedTime } from '@/features/analytics/hooks/useKPIs';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Stepper, type StepperStep } from '@/components/ui/stepper';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/layout/PageHeader';
import { FlowOnboarding } from '@/components/onboarding/FlowOnboarding';
import { MachineSuggestionPanel } from '@/components/scheduling/MachineSuggestionPanel';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useSmartBack } from '@/hooks/use-smart-back';
import { ROUTE_PATHS } from '@/routes/routePaths';
import { useDirtyForm, useDirtyGuard } from '@/contexts/DirtyFormContext';
import { useAuth } from '@/features/auth';
import { priorityLabels } from '@/features/jobs/lib/pending-queue';
import { flowStepLabel } from '@/features/jobs/lib/flow-step-label';
import { useBreadcrumbLabel } from '@/contexts/BreadcrumbContext';
import { trackFlowStep } from '@/lib/navTelemetry';
import { mensagemErroAoCriarJob } from '@/features/jobs/lib/job-criacao-erros';
import { useAnuncioAcessivel } from '@/hooks/useLiveAnnounce';
// Etapa 055: a lista de campos e as regras vem do schema canonico da OS
// (jobFormFieldsSchema); antes esta tela mantinha um recorte proprio, sem os
// limites de tamanho que a leitura ja cobrava.
const jobSchema = jobFormFieldsSchema.extend({
  // A criacao preenche inicio/fim como texto digitado; vazio continua vazio.
  start_time: z.string().max(5).default(''),
  end_time: z.string().max(5).default(''),
});

// zod v4 separa input (antes de `.refine`/`.transform`) de output; o
// react-hook-form precisa dos dois para tipar resolver e handleSubmit.
type JobFormInput = z.input<typeof jobSchema>;
type JobFormValues = z.output<typeof jobSchema>;

const DRAFT_KEY_BASE = 'fg-new-job-draft';

// Chave por usuário: impede que um rascunho de uma conta apareça para a
// próxima pessoa que usar o mesmo navegador (privacidade do cliente/OS).
function draftKeyFor(userId: string | undefined): string {
  return `${DRAFT_KEY_BASE}:${userId ?? 'anon'}`;
}

interface JobDraft {
  values: JobFormInput;
  scheduled_date?: string;
  saved_at: string;
}

function readDraft(key: string): JobDraft | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const draft = JSON.parse(raw) as JobDraft;
    return draft?.values ? draft : null;
  } catch {
    return null;
  }
}

const STEPS: Array<{ id: string; title: string; fields: Array<keyof JobFormValues> }> = [
  {
    id: 'identificacao',
    title: 'Identificação',
    fields: ['order_number', 'client', 'product', 'quantity', 'technique_id'],
  },
  {
    id: 'agendamento',
    title: 'Agendamento e detalhes',
    fields: [],
  },
  {
    id: 'revisao',
    title: 'Revisar e confirmar',
    fields: [],
  },
];

// A.18.55: o Stepper usa `id` numerico 0-based igual ao `step` da pagina.
// O Stepper pinta a bolinha pelo numero de ordem, ignorando `id`.
const PASSOS_DO_CADASTRO: StepperStep[] = STEPS.map((s, i) => ({ id: i + 1, title: s.title }));

/** A.18.131: nome humano do campo invalido, usado no anuncio do erro. */
const FIELD_LABELS: Partial<Record<keyof JobFormValues, string>> = {
  order_number: 'Número da OS',
  client: 'Cliente',
  product: 'Produto',
  quantity: 'Quantidade',
  technique_id: 'Técnica',
  machine_id: 'Máquina',
  start_time: 'Início',
  end_time: 'Fim',
  dispatch_deadline: 'Data-limite de despacho',
  notes: 'Observações',
  gravure_color: 'Cor da gravação',
};

const defaultValues: JobFormInput = {
  order_number: '',
  client: '',
  product: '',
  quantity: '',
  technique_id: '',
  machine_id: '',
  start_time: '',
  end_time: '',
  dispatch_deadline: '',
  notes: '',
  priority: 'medium',
  gravure_color: '',
};

/** A.18.133: linha do resumo da etapa "Revisar e confirmar". */
function ReviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={cn('text-sm', !value && 'text-muted-foreground')}>{value || 'Não informado'}</dd>
    </div>
  );
}

/** A.18.133: etapa "Revisar e confirmar" — resumo somente leitura do que sera criado. */
export function ReviewStep({
  values,
  techniqueName,
  machineName,
  scheduledDate,
  onEdit,
}: {
  values: JobFormInput;
  techniqueName?: string;
  machineName?: string;
  scheduledDate: string;
  onEdit: (step: number) => void;
}) {
  return (
    <div className="space-y-4" data-testid="job-review-step">
      <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ReviewItem label="Número da OS" value={values.order_number} />
        <ReviewItem label="Cliente" value={values.client} />
        <ReviewItem label="Produto" value={values.product} />
        <ReviewItem label="Quantidade" value={values.quantity ? String(values.quantity) : ''} />
        <ReviewItem label="Técnica" value={techniqueName ?? ''} />
        <ReviewItem label="Máquina" value={machineName ?? ''} />
        <ReviewItem label="Data" value={scheduledDate} />
        <ReviewItem
          label="Data-limite de despacho"
          value={values.dispatch_deadline ? values.dispatch_deadline.split('-').reverse().join('/') : ''}
        />
        <ReviewItem
          label="Horário"
          value={
            values.start_time || values.end_time
              ? `${values.start_time || "--:--"} às ${values.end_time || "--:--"}`
              : ''
          }
        />
        <ReviewItem label="Prioridade" value={priorityLabels[values.priority] ?? ''} />
        <ReviewItem label="Cor da gravação" value={values.gravure_color ?? ''} />
        <ReviewItem label="Observações" value={values.notes ?? ''} />
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => onEdit(0)}>
          Editar identificação
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => onEdit(1)}>
          Editar agendamento
        </Button>
      </div>
    </div>
  );
}

export default function NewJobPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { techniques, getMachinesByTechnique, refetchJobs } = useSchedulingData();
  const { user } = useAuth();
  // A.18.87: resultado da criacao tambem vai para a regiao aria-live; o toast
  // sozinho nao garante leitura por leitor de tela.
  const anunciar = useAnuncioAcessivel();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const enviandoRef = useRef(false);
  const [date, setDate] = useState<Date>();
  const [step, setStep] = useState(0);
  // A.18.131: motivo do bloqueio anunciado para leitor de tela.
  const [stepError, setStepError] = useState<string | null>(null);
  // A.18.132: etapas ja validadas podem ser reabertas clicando no indicador.
  const [furthestStep, setFurthestStep] = useState(0);
  const { goBack } = useSmartBack();
  const { confirmIfDirty } = useDirtyGuard();

  // A.18.140: a trilha mostra em que etapa do cadastro a pessoa está.
  useBreadcrumbLabel(flowStepLabel(STEPS, step));

  // A.23.24: cada etapa do cadastro é um degrau de funil — sem este evento
  // não dá para saber onde a pessoa abandona a nova OS.
  useEffect(() => {
    trackFlowStep('nova-ordem', step + 1, STEPS.length, STEPS[step]?.title);
  }, [step]);

  const draftKey = draftKeyFor(user?.id);
  const draft = useMemo(() => readDraft(draftKey), [draftKey]);

  const { control, handleSubmit, watch, setValue, setError, trigger, getValues, reset, getFieldState, formState: { errors, isDirty } } =   useForm<JobFormInput, unknown, JobFormValues>({
    resolver: zodResolver(jobSchema),
    defaultValues: draft?.values ?? defaultValues,
  });

  // Guarda de formulário sujo: Voltar/swipe/atalhos pedem confirmação.
  // Inclui mudanças na data agendada (fora do react-hook-form) e um
  // rascunho restaurado ainda não enviado.
  const draftDate = draft?.scheduled_date ?? '';
  const [restoredDate, setRestoredDate] = useState(draftDate);
  const currentDate = date ? format(date, 'yyyy-MM-dd') : '';
  // A.2.17: "Criar outro igual" reabre o formulário com o mesmo conteúdo e
  // sugere um nº de OS livre — sem isso o operador redigita tudo. O pedido de
  // repetição chega pela navegação (`state.repetir`): o toast do envio normal
  // aparece depois que a página já foi para o Kanban, então guardar o conteúdo
  // em estado local não sobrevivia à navegação.
  const repetirState = (location.state as { repetir?: JobFormInput } | null)?.repetir;
  const [repeatValues, setRepeatValues] = useState<JobFormInput | null>(repetirState ?? null);
  useEffect(() => {
    // Consome a instrução uma única vez: sem isso um F5 reaplicaria -COPIA.
    if (repetirState) window.history.replaceState(null, '');
  }, [repetirState]);
  useEffect(() => {
    if (!repeatValues) return;
    const previous = String(repeatValues.order_number ?? '');
    const suggestion = /-COPIA(\d*)$/.test(previous)
      ? previous.replace(/-COPIA(\d*)$/, (_m, d: string) => `-COPIA${d ? Number(d) + 1 : 2}`)
      : `${previous}-COPIA`;
    reset({ ...repeatValues, order_number: suggestion });
    setStep(0);
    setRepeatValues(null);
    toast.info('Ajuste o nº da OS antes de salvar.', { description: `Sugerido: ${suggestion}` });
  }, [repeatValues, reset]);
  const [draftPending, setDraftPending] = useState(() => Boolean(draft));
  const clearDraft = useCallback(() => {
    setDraftPending(false);
    try { localStorage.removeItem(draftKey); } catch { /* opcional */ }
  }, [draftKey]);
  // A.18.123: o aviso de rascunho restaurado oferece "Descartar" — antes a
  // única saída era limpar campo por campo para começar outra OS.
  const descartarRascunho = useCallback(() => {
    clearDraft();
    reset(defaultValues);
    setDate(undefined);
    setRestoredDate('');
    setStep(0);
  }, [clearDraft, reset]);
  // A.18.129: o diálogo de saída passa a oferecer "Salvar e sair" — a OS é
  // criada antes de a pessoa sair, em vez de só perder o formulário.
  const salvarESairRef = useRef<() => Promise<boolean>>(async () => false);
  const salvarESair = useCallback(() => salvarESairRef.current(), []);
  useDirtyForm(isDirty || currentDate !== restoredDate || draftPending, clearDraft, salvarESair);

  // Restaura rascunho salvo (data fica fora do react-hook-form).
  useEffect(() => {
    if (draft?.scheduled_date) {
      const parsed = new Date(`${draft.scheduled_date}T00:00:00`);
      if (!isNaN(parsed.getTime())) setDate(parsed);
    }
    if (draft) {
      toast.info('Rascunho restaurado — continue de onde parou.', {
        action: { label: 'Descartar', onClick: descartarRascunho },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persiste rascunho a cada alteração — permite retomar depois.
  const persistDraft = useCallback((values: JobFormInput) => {
    // A data mora fora do form — um rascunho "só com data" também vale
    // guardar, senão ela some num reload.
    const hasContent = Boolean(date) || Object.values(values).some(v => typeof v === 'string' && v.trim() !== '' && v !== 'medium');
    if (hasContent) {
      const payload: JobDraft = {
        values,
        scheduled_date: date ? format(date, 'yyyy-MM-dd') : undefined,
        saved_at: new Date().toISOString(),
      };
      try {
        localStorage.setItem(draftKey, JSON.stringify(payload));
      } catch {
        // storage cheio/indisponível — rascunho opcional
      }
    } else {
      clearDraft();
    }
  }, [date, draftKey, clearDraft]);

  useEffect(() => {
    const subscription = watch((values) => persistDraft(values as JobFormInput));
    return () => subscription.unsubscribe();
  }, [watch, persistDraft]);

  // A data vive fora do react-hook-form — o watch não dispara quando só
  // ela muda; repersiste o rascunho com a nova data.
  // Com rascunho restaurado, a primeira execução roda antes do setDate
  // da restauração aplicar — pular evita o persistDraft ler valores
  // vazios e apagar o rascunho que acabou de ser lido.
  const skipFirstDatePersistRef = useRef(Boolean(draft));
  useEffect(() => {
    if (skipFirstDatePersistRef.current) {
      skipFirstDatePersistRef.current = false;
      return;
    }
    persistDraft(getValues());
  }, [date, getValues, persistDraft]);

  const techniqueId = watch('technique_id');
  const availableMachines = techniqueId ? getMachinesByTechnique(techniqueId) : [];

  const goToStep = useCallback((target: number) => {
    setStepError(null);
    setStep(Math.min(Math.max(target, 0), STEPS.length - 1));
  }, []);

  const handleNextStep = async () => {
    const fields = STEPS[step].fields;
    // A.18.131: shouldFocus leva o cursor ao primeiro campo invalido em vez de
    // deixar a pessoa procurar qual ficou em branco.
    const valid = fields.length === 0 || (await trigger(fields, { shouldFocus: true }));
    if (!valid) {
      const primeiro = fields.find((field) => getFieldState(field).error);
      setStepError(
        primeiro
          ? `Não foi possível avançar: revise ${FIELD_LABELS[primeiro] ?? String(primeiro)}.`
          : 'Não foi possível avançar: revise os campos desta etapa.',
      );
      return;
    }
    setStepError(null);
    const next = Math.min(step + 1, STEPS.length - 1);
    setFurthestStep((current) => Math.max(current, next));
    setStep(next);
  };

  const handleCancel = () => {
    confirmIfDirty(goBack);
  };

  const criarJob = async (
    data: JobFormValues,
    { redirecionar }: { redirecionar: boolean },
  ): Promise<boolean> => {
    // setIsSubmitting so desabilita o botao no proximo render. Dois Enter (ou
    // duplo clique) no mesmo tick criavam duas OS com o mesmo pedido; a trava
    // sincrona barra o segundo envio antes que ele chegue ao banco.
    if (enviandoRef.current) return false;
    enviandoRef.current = true;
    setIsSubmitting(true);

    try {
      const selectedTechnique = techniques.find(t => t.id === data.technique_id);
      const estimatedDuration = calculateEstimatedTime({
        quantity: parseInt(data.quantity, 10),
        techniqueSetupTime: selectedTechnique?.setup_time ?? 10,
      });

      // A.18.128: sem `.select()` o banco não devolve a OS criada, e a pessoa
      // não tinha como chegar nela — o destino era a home. Agora volta o id e
      // o sucesso leva direto ao registro criado.
      const { data: criado, error } = await supabase.from('jobs').insert({
        order_number: data.order_number,
        client: data.client,
        product: data.product,
        quantity: parseInt(data.quantity, 10),
        technique_id: data.technique_id,
        machine_id: data.machine_id || null,
        scheduled_date: date ? format(date, 'yyyy-MM-dd') : null,
        start_time: data.start_time || null,
        end_time: data.end_time || null,
        ...(data.dispatch_deadline ? { dispatch_deadline: data.dispatch_deadline } : {}),
        notes: data.notes || null,
        priority: data.priority,
        gravure_color: data.gravure_color || null,
        status: 'queue',
        estimated_duration: estimatedDuration,
      }).select('id').single();

      if (error) throw error;

      try { localStorage.removeItem(draftKey); } catch { /* rascunho opcional */ }
      refetchJobs();
      // A.2.17: "Criar outro igual" reabre o formulário pré-preenchido em vez de
      // jogar o operador na home — lote repetido sem redigitar tudo.
      const repeatValuesInput = getValues();
      anunciar.sucesso('Job criado com sucesso!');
      toast.success('Job criado com sucesso!', {
        action: {
          label: 'Criar outro igual',
          onClick: () => {
            // A.2.17 (continuação): com redirecionamento este toast sobrevive
            // ao unmount da tela, então o conteúdo precisa ir pela navegação —
            // setRepeatValues aqui não teria para onde aplicar.
            setRestoredDate(currentDate);
            setRepeatValues(repeatValuesInput);
            navigate(ROUTE_PATHS.newJob, { state: { repetir: repeatValuesInput } });
          },
        },
      });
      if (redirecionar) navigate(criado?.id ? `/kanban?os=${encodeURIComponent(data.order_number)}` : '/', { replace: true });
      return true;
    } catch (error) {
      const numeroEmUso = (error as { code?: string } | null)?.code === '23505';
      toast.error(
        mensagemErroAoCriarJob(error),
        numeroEmUso
          ? { description: 'Já existe uma OS com este número — ajuste o campo Número da OS.' }
          : undefined,
      );
      anunciar.erro('Nao foi possivel criar o job', mensagemErroAoCriarJob(error));
      if (numeroEmUso) setError('order_number', { type: 'manual', message: 'Nº de OS já em uso' });
      return false;
    } finally {
      enviandoRef.current = false;
      setIsSubmitting(false);
    }
  };

  const onSubmit = async (data: JobFormValues) => {
    await criarJob(data, { redirecionar: true });
  };

  // O diálogo de saída reaproveita o mesmo envio do botão "Criar Job": valida
  // todos os campos e devolve se a OS foi criada. Depois de salvar a navegação
  // pendente acontece, então o redirecionamento normal da criação é pulado.
  salvarESairRef.current = async () => {
    let salvo = false;
    const valid = await trigger();
    if (!valid) {
      anunciar.erro('Formulario nao enviado: revise os campos obrigatorios');
      toast.error('Revise os campos obrigatórios', {
        description: 'Há campos com erro — corrija para salvar e sair.',
      });
      return false;
    }
    await handleSubmit(async (values) => {
      salvo = await criarJob(values, { redirecionar: false });
    })();
    return salvo;
  };

  return (
    <MainLayout>
      <div className="space-y-6 max-w-3xl mx-auto">
        <PageHeader
          title="Novo Agendamento"
          description="Cadastre um novo job de produção"
          showBreadcrumbs={false}
        />

        <FlowOnboarding flow="new-job" />

        {/* Stepper de progresso */}
        {/* A.18.121: leitor de tela não tinha noção de progresso — o stepper
            mostra bolinhas numeradas, mas nada anunciava "está na 1 de 2". */}
        <p className="text-xs uppercase tracking-wider text-muted-foreground" aria-live="polite">
          Etapa {step + 1} de {STEPS.length} — {STEPS[step].title}
        </p>
        {stepError && (
          <p role="alert" className="flex items-center gap-1.5 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
            {stepError}
          </p>
        )}

        {/* A.18.55: o indicador de etapas era um nav montado a mao. Passou a
            usar o Stepper, o mesmo da execucao de manutencao. */}
        <Stepper
          steps={PASSOS_DO_CADASTRO}
          current={step + 1}
          maxReached={furthestStep}
          onStepClick={(ordem) => goToStep(ordem - 1)}
        />

        <form onSubmit={handleSubmit(onSubmit)}>
          <Card className="glass-card">
            <CardHeader>
              <CardTitle className="text-lg">
                {step === 0
                  ? 'Informações do Job'
                  : step === 1
                    ? 'Agendamento e detalhes'
                    : 'Revisar e confirmar'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {step === 0 && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="order_number">Número da OS *</Label>
                      <Controller
                        name="order_number"
                        control={control}
                        render={({ field }) => (
                          <Input {...field} id="order_number" placeholder="Ex: OS-2024-001" className={errors.order_number ? 'border-destructive' : ''} 
                            aria-invalid={!!errors.order_number || undefined}
                            aria-describedby={errors.order_number ? 'order-number-error' : undefined}/>
                        )}
                      />
                      {errors.order_number && <p id="order-number-error" className="text-xs text-destructive">{errors.order_number.message}</p>}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="client">Cliente *</Label>
                      <Controller
                        name="client"
                        control={control}
                        render={({ field }) => (
                          <Input {...field} id="client" placeholder="Nome do cliente" className={errors.client ? 'border-destructive' : ''} 
                            aria-invalid={!!errors.client || undefined}
                            aria-describedby={errors.client ? 'client-error' : undefined}/>
                        )}
                      />
                      {errors.client && <p id="client-error" className="text-xs text-destructive">{errors.client.message}</p>}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="product">Produto *</Label>
                      <Controller
                        name="product"
                        control={control}
                        render={({ field }) => (
                          <Input {...field} id="product" placeholder="Descrição do produto" className={errors.product ? 'border-destructive' : ''} 
                            aria-invalid={!!errors.product || undefined}
                            aria-describedby={errors.product ? 'product-error' : undefined}/>
                        )}
                      />
                      {errors.product && <p id="product-error" className="text-xs text-destructive">{errors.product.message}</p>}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="quantity">Quantidade *</Label>
                      <Controller
                        name="quantity"
                        control={control}
                        render={({ field }) => (
                          <Input {...field} id="quantity" type="number" placeholder="0" min="1" max="1000000" className={errors.quantity ? 'border-destructive' : ''} 
                            aria-invalid={!!errors.quantity || undefined}
                            aria-describedby={errors.quantity ? 'quantity-error' : undefined}/>
                        )}
                      />
                      {errors.quantity && <p id="quantity-error" className="text-xs text-destructive">{errors.quantity.message}</p>}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="technique_id">Técnica *</Label>
                        <Controller
                          name="technique_id"
                          control={control}
                          render={({ field }) => (
                            <Select onValueChange={(v) => { field.onChange(v); setValue('machine_id', ''); }} value={field.value}>
                              <SelectTrigger id="technique_id" className={errors.technique_id ? 'border-destructive' : ''}
                              aria-invalid={!!errors.technique_id || undefined}
                              aria-describedby={errors.technique_id ? 'technique-id-error' : undefined}>
                                <SelectValue placeholder="Selecione a técnica" />
                              </SelectTrigger>
                              <SelectContent>
                                {techniques.map((tech) => (
                                  <SelectItem key={tech.id} value={tech.id}>{tech.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                        {errors.technique_id && <p id="technique-id-error" className="text-xs text-destructive">{errors.technique_id.message}</p>}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="machine_id">Máquina</Label>
                        <Controller
                          name="machine_id"
                          control={control}
                          render={({ field }) => (
                            <Select onValueChange={field.onChange} value={field.value ?? undefined} disabled={!techniqueId}>
                              <SelectTrigger id="machine_id">
                                <SelectValue placeholder={techniqueId ? "Selecione a máquina" : "Selecione uma técnica primeiro"} />
                              </SelectTrigger>
                              <SelectContent>
                                {availableMachines.map((machine) => (
                                  <SelectItem key={machine.id} value={machine.id}>{machine.code} - {machine.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>
                    </div>

                    <MachineSuggestionPanel
                      techniqueId={techniqueId}
                      onSelectMachine={(id) => setValue('machine_id', id)}
                    />
                  </div>
                </>
              )}

              {step === 1 && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="data-agendada">Data Agendada</Label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button id="data-agendada"
                            type="button"
                            variant="outline"
                            className={cn(
                              "w-full justify-start text-left font-normal",
                              !date && "text-muted-foreground"
                            )}
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {date ? format(date, "dd/MM/yyyy", { locale: ptBR }) : "Selecione"}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={date}
                            onSelect={setDate}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="start_time">Hora Início</Label>
                      <Controller
                        name="start_time"
                        control={control}
                        render={({ field }) => (
                          <Input {...field} id="start_time" type="time" />
                        )}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="end_time">Hora Fim</Label>
                      <Controller
                        name="end_time"
                        control={control}
                        render={({ field }) => (
                          <Input {...field} id="end_time" type="time" />
                        )}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="dispatch_deadline">Data-limite de despacho</Label>
                    <Controller
                      name="dispatch_deadline"
                      control={control}
                      render={({ field }) => (
                        <Input
                          {...field}
                          id="dispatch_deadline"
                          type="date"
                          value={field.value ?? ''}
                          aria-invalid={Boolean(errors.dispatch_deadline)}
                          className={cn('md:max-w-xs', errors.dispatch_deadline && 'border-destructive')}
                        />
                      )}
                    />
                    <p className="text-xs text-muted-foreground">Dia em que a OS precisa sair para a expedição. Opcional.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="priority">Prioridade</Label>
                      <Controller
                        name="priority"
                        control={control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}>
                            <SelectTrigger id="priority">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="low">Baixa</SelectItem>
                              <SelectItem value="medium">Média</SelectItem>
                              <SelectItem value="high">Alta</SelectItem>
                              <SelectItem value="urgent">Urgente</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="gravure_color">Cor da Gravação</Label>
                      <Controller
                        name="gravure_color"
                        control={control}
                        render={({ field }) => (
                          <Input {...field} id="gravure_color" placeholder="Ex: Preto, Branco, CMYK" />
                        )}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="notes">Observações</Label>
                    <Controller
                      name="notes"
                      control={control}
                      render={({ field }) => (
                        <Textarea {...field} id="notes" placeholder="Observações adicionais sobre o job..." rows={3} />
                      )}
                    />
                  </div>
                </>
              )}

              {step === 2 && (
                <ReviewStep
                  values={getValues()}
                  techniqueName={techniques.find((t) => t.id === getValues('technique_id'))?.name ?? ''}
                  machineName={availableMachines.find((m) => m.id === getValues('machine_id'))?.name ?? ''}
                  scheduledDate={date ? format(date, 'dd/MM/yyyy', { locale: ptBR }) : ''}
                  onEdit={goToStep}
                />
              )}

              <div className="flex justify-between gap-3 pt-4">
                <div>
                  {step > 0 && (
                    <Button type="button" variant="outline" onClick={() => goToStep(step - 1)}>
                      <ArrowLeft className="h-4 w-4 mr-2" />
                      Anterior
                    </Button>
                  )}
                </div>
                <div className="flex gap-3">
                  <Button type="button" variant="outline" onClick={handleCancel}>
                    Cancelar
                  </Button>
                  {step < STEPS.length - 1 ? (
                    <Button type="button" className="gradient-primary" onClick={handleNextStep}>
                      Próximo
                      <ArrowRight className="h-4 w-4 ml-2" />
                    </Button>
                  ) : (
                    <LoadingButton
                      type="submit"
                      className="gradient-primary"
                      isLoading={isSubmitting}
                      aria-busy={isSubmitting || undefined}
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      {isSubmitting ? 'Criando...' : 'Criar Job'}
                    </LoadingButton>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </form>
      </div>
    </MainLayout>
  );
}
