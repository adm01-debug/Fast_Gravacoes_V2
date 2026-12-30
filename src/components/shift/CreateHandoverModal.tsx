import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, X, GripVertical, Link2, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useShiftHandoverMutations, useChecklistTemplates } from '@/hooks/useShiftHandover';
import { useShiftSchedule } from '@/hooks/shift-handover/useShiftSchedule';
import { currentShift } from '@/hooks/shift-handover/shiftSchedule';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useDirtyForm } from '@/contexts/DirtyFormContext';
import { useAuth } from '@/features/auth';
import { toast } from 'sonner';
import { SELECT_SEM_OPCAO } from "@/lib/selectSentinels";

const formSchema = z.object({
  shift_type: z.enum(['morning', 'afternoon', 'night']),
  machine_id: z.string().max(64).optional(),
  // AT.102: nota de passagem ia sem teto para `shift_handovers.general_notes`.
  general_notes: z.string().max(2000, 'Resumo com mais de 2000 caracteres').optional(),
  // A.8.4: aceita so' caminho interno do app -- o mesmo prefixo validado pelo
  // gatilho shift_handovers_valida_links, para o erro aparecer no campo.
  link_para_adicionar: z.string().max(500, 'Caminho muito longo').optional(),
});

type FormData = z.infer<typeof formSchema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  machines: { id: string; name: string; code: string }[];
}

const DEFAULT_CHECKLIST = [
  'Verificar estado geral da máquina',
  'Checar níveis de óleo e lubrificantes',
  'Conferir materiais em uso',
  'Verificar jobs pendentes',
  'Registrar produção do turno',
  'Reportar problemas identificados',
  'Limpar área de trabalho'
];

export default function CreateHandoverModal({ open, onOpenChange, machines }: Props) {
  const { createHandover } = useShiftHandoverMutations();
  const { data: templates } = useChecklistTemplates();
  // A.8.72: rotulos e turno corrente vem do turno configurado pelo gestor.
  const { schedule, labels: shiftLabels } = useShiftSchedule();
  const [checklistItems, setChecklistItems] = useState<string[]>(DEFAULT_CHECKLIST);
  const [newItem, setNewItem] = useState('');

  const { user } = useAuth();
  // A.18.122: a passagem de turno e' longa; se a aba fechar, o rascunho volta.
  const { draft, saveDraft, clearDraft, storageKey } = useFormDraft<FormData>({ formId: 'shift-handover', userId: user?.id });

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: draft?.values ?? {
      shift_type: currentShift(schedule),
      machine_id: '',
      general_notes: '',
      link_para_adicionar: ''
    }
  });

  const [contextLinks, setContextLinks] = useState<string[]>([]);

  const DRAFT_LOCAL_KEY = `${storageKey}:local`;

  // A.18.43: passagem de turno preenchida pela metade era descartada ao sair.
  const checklistPadrao =
    checklistItems.length === DEFAULT_CHECKLIST.length &&
    checklistItems.every((item, i) => item === DEFAULT_CHECKLIST[i]);
  const sujo = form.formState.isDirty || contextLinks.length > 0 || !checklistPadrao;
  const descartar = useCallback(() => {
    form.reset({
      shift_type: currentShift(schedule),
      machine_id: '',
      general_notes: '',
      link_para_adicionar: '',
    });
    setChecklistItems(DEFAULT_CHECKLIST);
    setContextLinks([]);
    clearDraft();
    try {
      localStorage.removeItem(DRAFT_LOCAL_KEY);
    } catch {
      /* storage indisponivel */
    }
  }, [form, clearDraft, DRAFT_LOCAL_KEY, schedule]);
  useDirtyForm(open && sujo, descartar);

  // A.18.122: checklist e links tambem sao longos de digitar — vao no rascunho.
  const [localDraft] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(DRAFT_LOCAL_KEY) ?? 'null') as
        | { checklist_items: string[]; context_links: string[] }
        | null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (!localDraft) return;
    if (localDraft.checklist_items?.length) setChecklistItems(localDraft.checklist_items);
    if (localDraft.context_links?.length) setContextLinks(localDraft.context_links);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(
        DRAFT_LOCAL_KEY,
        JSON.stringify({ checklist_items: checklistItems, context_links: contextLinks }),
      );
    } catch {
      /* storage indisponivel */
    }
  }, [checklistItems, contextLinks, DRAFT_LOCAL_KEY]);

  useEffect(() => {
    // A.18.123: o aviso de rascunho restaurado oferece "Descartar".
    if (draft) {
      toast.info('Rascunho restaurado — continue de onde parou.', {
        action: { label: 'Descartar', onClick: descartar },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persiste os campos a cada alteracao — permite retomar depois.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/incompatible-library -- assinatura de watch() do RHF, nao e' biblioteca externa no sentido da regra
    const subscription = form.watch((values) => {
      const preenchido =
        Boolean(values.machine_id) || Boolean(values.general_notes?.trim());
      if (preenchido || contextLinks.length > 0) saveDraft(values as FormData, () => false);
      else clearDraft();
    });
    return () => subscription.unsubscribe();
  }, [form, saveDraft, clearDraft, contextLinks.length]);
  const PREFIXOS_LINK = ['/jobs', '/cadastro/jobs', '/packaging', '/machines', '/kanban', '/shift-handover', '/operators'];

  const adicionarLink = (bruto: string): boolean => {
    const caminho = bruto.trim();
    if (!caminho) return false;
    const interno = caminho.startsWith('/') && PREFIXOS_LINK.some(p => caminho === p || caminho.startsWith(p + '/'));
    if (!interno) {
      form.setError('link_para_adicionar', { message: 'Cole o endereço interno da tela (começa com /jobs, /packaging, /machines...)' });
      return false;
    }
    if (!contextLinks.includes(caminho)) setContextLinks(prev => [...prev, caminho]);
    form.setValue('link_para_adicionar', '');
    form.clearErrors('link_para_adicionar');
    return true;
  };

  const handleAddItem = () => {
    if (newItem.trim()) {
      setChecklistItems([...checklistItems, newItem.trim()]);
      setNewItem('');
    }
  };

  const handleRemoveItem = (index: number) => {
    setChecklistItems(checklistItems.filter((_, i) => i !== index));
  };

  const handleApplyTemplate = (templateId: string) => {
    const template = templates?.find(t => t.id === templateId);
    if (template) {
      const items = template.items.map(i => i.description);
      setChecklistItems(items);
    }
  };

  const onSubmit = async (data: FormData) => {
    await createHandover.mutateAsync({
      shift_type: data.shift_type,
      machine_id: data.machine_id || null,
      general_notes: data.general_notes,
      checklist_items: checklistItems,
      context_links: contextLinks
    });

    onOpenChange(false);
    form.reset();
    clearDraft();
    try {
      localStorage.removeItem(DRAFT_LOCAL_KEY);
    } catch {
      /* storage indisponivel */
    }
    setChecklistItems(DEFAULT_CHECKLIST);
    setContextLinks([]);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Iniciar Passagem de Turno</DialogTitle>
          <DialogDescription>
            Preencha as informações para iniciar a passagem de turno
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="shift_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Turno</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione o turno" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {Object.entries(shiftLabels).map(([value, label]) => (
                          <SelectItem key={value} value={value}>{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="machine_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Máquina (opcional)</FormLabel>
                    <Select
                      onValueChange={(v) => field.onChange(v === SELECT_SEM_OPCAO ? '' : v)}
                      value={field.value || SELECT_SEM_OPCAO}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione a máquina" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={SELECT_SEM_OPCAO}>Nenhuma (geral)</SelectItem>
                        {machines.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name} ({m.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="general_notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Observações gerais</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Adicione observações importantes para a passagem..."
                      rows={3}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* A.8.4 — links de contexto da passagem */}
            <div className="space-y-3">
              <FormField
                control={form.control}
                name="link_para_adicionar"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Links de contexto (opcional)</FormLabel>
                    <div className="flex gap-2">
                      <FormControl>
                        <Input
                          placeholder="Cole o endereço da OS, da embalagem ou da máquina"
                          {...field}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              adicionarLink(field.value ?? '');
                            }
                          }}
                        />
                      </FormControl>
                      <Button type="button" variant="outline" onClick={() => adicionarLink(field.value ?? '')}>
                        <Link2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      O operador que entrar no turno abre o link com um clique, sem procurar o número da OS.
                    </p>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {contextLinks.length > 0 && (
                <ul className="space-y-1">
                  {contextLinks.map(link => (
                    <li key={link} className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm">
                      <Link2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate flex-1">{link}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Remover link"
                        onClick={() => setContextLinks(prev => prev.filter(l => l !== link))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Checklist Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <FormLabel>Checklist de Passagem</FormLabel>
                {templates && templates.length > 0 && (
                  <Select onValueChange={handleApplyTemplate}>
                    <SelectTrigger className="w-[200px]">
                      <SelectValue placeholder="Usar template" />
                    </SelectTrigger>
                    <SelectContent>
                      {templates.map((t) => (
                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div className="border rounded-lg p-4 space-y-2 max-h-[200px] overflow-y-auto">
                {checklistItems.map((item, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-2 p-2 bg-muted/50 rounded-md group"
                  >
                    <GripVertical className="h-4 w-4 text-muted-foreground" />
                    <span className="flex-1 text-sm">{item}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => handleRemoveItem(index)}
                     aria-label="Excluir">
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <Input
                  placeholder="Adicionar item ao checklist..."
                  value={newItem}
                  onChange={(e) => setNewItem(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddItem();
                    }
                  }}
                />
                <Button type="button" variant="outline" onClick={handleAddItem}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => { descartar(); onOpenChange(false); }}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createHandover.isPending}>
                {createHandover.isPending ? 'Iniciando...' : 'Iniciar Passagem'}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
