import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/features/auth';
import { ClipboardCheck, CheckCircle2, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface PreProductionChecklistProps {
  jobId: string;
  onComplete?: () => void;
  onSkip?: () => void;
}

interface ChecklistRow {
  id: string;
  completed_at: string | null;
  material_verified: boolean;
  color_verified: boolean;
  machine_clean: boolean;
  tools_ready: boolean;
  notes: string | null;
}

interface ChecklistState {
  material_verified: boolean;
  color_verified: boolean;
  machine_clean: boolean;
  tools_ready: boolean;
  notes: string;
}

const checklistItems = [
  { key: 'material_verified' as const, label: 'Material correto verificado', description: 'Confirme que o material está de acordo com a ficha técnica' },
  { key: 'color_verified' as const, label: 'Cor/gravura verificada', description: 'Confirme a cor, arte e posicionamento da gravação' },
  { key: 'machine_clean' as const, label: 'Máquina limpa e preparada', description: 'Equipamento higienizado e pronto para produção' },
  { key: 'tools_ready' as const, label: 'Ferramentas e insumos prontos', description: 'Todos os acessórios e insumos necessários à mão' },
];

export function PreProductionChecklist({ jobId, onComplete, onSkip }: PreProductionChecklistProps) {
  const { user, profile } = useAuth();
  const [state, setState] = useState<ChecklistState>({
    material_verified: false,
    color_verified: false,
    machine_clean: false,
    tools_ready: false,
    notes: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  // Rascunho ja gravado desta OS (F057): concluir tem de atualizar a mesma
  // linha, nunca criar uma segunda.
  const [savedRow, setSavedRow] = useState<ChecklistRow | null>(null);

  useEffect(() => {
    let cancelado = false;
    async function check() {
      setIsLoading(true);
      const { data } = await supabase
        .from('pre_production_checklists')
        .select('id, completed_at, material_verified, color_verified, machine_clean, tools_ready, notes')
        .eq('job_id', jobId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (cancelado) return;
      if (data) {
        setSavedRow(data as ChecklistRow);
        // Rascunho interrompido volta com o que ja estava marcado.
        setState({
          material_verified: data.material_verified,
          color_verified: data.color_verified,
          machine_clean: data.machine_clean,
          tools_ready: data.tools_ready,
          notes: data.notes ?? '',
        });
      }
      setIsLoading(false);
    }
    check();
    return () => {
      cancelado = true;
    };
  }, [jobId]);

  const allChecked = checklistItems.every(item => state[item.key]);
  const isConcluido = !!savedRow?.completed_at;

  async function persist(concluir: boolean) {
    if (!user) return null;
    const payload = {
      job_id: jobId,
      checked_by: user.id,
      checked_by_name: profile?.full_name || 'Operador',
      ...state,
      completed_at: concluir ? new Date().toISOString() : null,
    };
    const query = savedRow
      ? supabase.from('pre_production_checklists').update(payload).eq('id', savedRow.id)
      : supabase.from('pre_production_checklists').insert(payload);
    const { data, error } = await query
      .select('id, completed_at, material_verified, color_verified, machine_clean, tools_ready, notes')
      .single();
    if (error) throw error;
    setSavedRow(data as ChecklistRow);
    return data as ChecklistRow;
  }

  // F057 -- "Salvar Parcial" gravava a linha e chamava onComplete do mesmo
  // jeito que "Confirmar Checklist", entao o modal liberava a OS para producao
  // com os quatro itens desmarcados. Agora so a conclusao com tudo marcado
  // chama onComplete; o rascunho apenas guarda o progresso.
  const handleSubmit = async () => {
    if (!user) return;
    if (!allChecked) {
      setIsSubmitting(true);
      try {
        await persist(false);
        toast.success('Progresso salvo. A OS segue aguardando o checklist completo.');
      } catch {
        toast.error('Erro ao salvar o progresso do checklist');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }
    setIsSubmitting(true);
    try {
      await persist(true);
      toast.success('Checklist concluído!');
      onComplete?.();
    } catch {
      toast.error('Erro ao salvar checklist');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return <div className="h-10 animate-pulse rounded-lg bg-muted" aria-hidden="true" />;
  }

  if (isConcluido) {
    return (
      <div className="flex items-center gap-2 p-3 rounded-lg bg-success/10 border border-success/30">
        <CheckCircle2 className="h-4 w-4 text-success" />
        <span className="text-sm text-success">Checklist pré-produção concluído</span>
      </div>
    );
  }

  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-primary" />
          Checklist Pré-Produção
          {!allChecked && savedRow && (
            <Badge variant="outline" className="text-xs border-primary/40 text-primary ml-auto">
              Rascunho salvo
            </Badge>
          )}
          {!allChecked && !savedRow && (
            <Badge variant="outline" className="text-xs border-warning/50 text-warning ml-auto">
              <AlertTriangle className="h-3 w-3 mr-1" />
              Pendente
            </Badge>
          )}
          {allChecked && (
            <Badge className="text-xs bg-success/20 text-success border-success/50 ml-auto">
              <CheckCircle2 className="h-3 w-3 mr-1" />
              Pronto
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {checklistItems.map(item => (
          <label
            key={item.key}
            htmlFor={`checklist-${item.key}`}
            className={cn(
              'flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all',
              state[item.key]
                ? 'bg-success/5 border-success/30'
                : 'bg-background/50 border-border hover:border-primary/30'
            )}
          >
            <Checkbox
              id={`checklist-${item.key}`}
              checked={state[item.key]}
              onCheckedChange={(checked) => setState(prev => ({ ...prev, [item.key]: !!checked }))}
              className="mt-0.5"
              aria-label={item.label}
            />
            <div>
              <p className={cn('text-sm font-medium', state[item.key] && 'text-success')}>
                {item.label}
              </p>
              <p className="text-xs text-muted-foreground">{item.description}</p>
            </div>
          </label>
        ))}

        <Textarea
          placeholder="Observações (opcional)..."
          value={state.notes}
          onChange={(e) => setState(prev => ({ ...prev, notes: e.target.value }))}
          className="h-16 text-sm"
        />

        <div className="flex gap-2">
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="flex-1 gradient-primary"
          >
            <ClipboardCheck className="h-4 w-4 mr-2" />
            {allChecked ? 'Confirmar Checklist e iniciar produção' : 'Salvar Parcial'}
          </Button>
          {onSkip && (
            <Button variant="ghost" onClick={onSkip} className="text-muted-foreground">
              Pular
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
