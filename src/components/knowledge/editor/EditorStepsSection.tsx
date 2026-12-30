import { useState } from 'react';
import { Plus, Trash2, ListOrdered, Pencil, Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { TechnicalSheetStep } from '@/hooks/useTechnicalSheets';

interface EditorStepsSectionProps {
  steps: TechnicalSheetStep[];
  sheetId: string;
  onAddStep: (step: { technical_sheet_id: string; step_number: number; title: string; description: string; tips?: string; warnings?: string }) => Promise<unknown>;
  onUpdateStep: (step: { id: string; step_number: number; title: string; description: string; tips: string | null; warnings: string | null }) => Promise<unknown>;
  onDeleteStep: (id: string) => void;
  isAdding: boolean;
  isUpdating: boolean;
}

export function EditorStepsSection({ steps, sheetId, onAddStep, onUpdateStep, onDeleteStep, isAdding, isUpdating }: EditorStepsSectionProps) {
  const [newStep, setNewStep] = useState({ title: '', description: '', tips: '', warnings: '' });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStep, setEditStep] = useState({ title: '', description: '', tips: '', warnings: '' });

  const startEdit = (step: TechnicalSheetStep) => {
    setEditingId(step.id);
    setEditStep({
      title: step.title,
      description: step.description,
      tips: step.tips || '',
      warnings: step.warnings || '',
    });
  };

  const handleUpdate = async (step: TechnicalSheetStep) => {
    if (!editStep.title || !editStep.description) return;
    try {
      // step_number vai inalterado: corrigir o texto não pode reordenar as instruções.
      await onUpdateStep({
        id: step.id,
        step_number: step.step_number,
        title: editStep.title,
        description: editStep.description,
        tips: editStep.tips || null,
        warnings: editStep.warnings || null,
      });
      setEditingId(null);
    } catch {
      // A mutation já mostra o toast de erro; o passo fica em edição para não perder o texto digitado.
    }
  };

  const handleAdd = async () => {
    if (!newStep.title || !newStep.description) return;
    await onAddStep({
      technical_sheet_id: sheetId,
      step_number: steps.length + 1,
      title: newStep.title,
      description: newStep.description,
      tips: newStep.tips || undefined,
      warnings: newStep.warnings || undefined,
    });
    setNewStep({ title: '', description: '', tips: '', warnings: '' });
  };

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <ListOrdered className="h-4 w-4 text-primary" />
        Passos do Processo ({steps.length})
      </h3>

      {steps.map((step) => (
        <div key={step.id} className="p-3 rounded-lg bg-muted/20 border border-border/30 flex items-start gap-2">
          <Badge className="mt-1">{step.step_number}</Badge>
          {editingId === step.id ? (
            <div className="flex-1 space-y-2">
              <Input aria-label="Título do passo" value={editStep.title} onChange={(e) => setEditStep({ ...editStep, title: e.target.value })} />
              <Textarea aria-label="Descrição do passo" value={editStep.description} onChange={(e) => setEditStep({ ...editStep, description: e.target.value })} rows={2} />
              <div className="grid grid-cols-2 gap-2">
                <Input aria-label="Dica do passo" value={editStep.tips} onChange={(e) => setEditStep({ ...editStep, tips: e.target.value })} />
                <Input aria-label="Aviso do passo" value={editStep.warnings} onChange={(e) => setEditStep({ ...editStep, warnings: e.target.value })} />
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => handleUpdate(step)} disabled={isUpdating}>
                  <Check className="h-4 w-4 mr-1" />{isUpdating ? 'Salvando...' : 'Salvar passo'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setEditingId(null)} disabled={isUpdating}>
                  <X className="h-4 w-4 mr-1" />Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex-1">
              <p className="font-medium text-sm">{step.title}</p>
              <p className="text-xs text-muted-foreground mt-1">{step.description}</p>
            </div>
          )}
          {editingId !== step.id && (
            <Button variant="ghost" size="icon" className="max-md:h-11 max-md:w-11" aria-label={`Editar passo ${step.step_number}: ${step.title}`} onClick={() => startEdit(step)}>
              <Pencil className="h-4 w-4" />
            </Button>
          )}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" className="max-md:h-11 max-md:w-11" aria-label={`Remover passo ${step.step_number}: ${step.title}`}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remover passo?</AlertDialogTitle>
                <AlertDialogDescription>O passo "{step.title}" será removido permanentemente.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={() => onDeleteStep(step.id)}>Remover</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      ))}

      <div className="p-4 rounded-lg border border-dashed border-border/50 space-y-3">
        <p className="text-xs text-muted-foreground">Adicionar novo passo:</p>
        <Input placeholder="Título do passo" value={newStep.title} onChange={(e) => setNewStep({ ...newStep, title: e.target.value })} />
        <Textarea placeholder="Descrição detalhada..." value={newStep.description} onChange={(e) => setNewStep({ ...newStep, description: e.target.value })} rows={2} />
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder="Dica (opcional)" value={newStep.tips} onChange={(e) => setNewStep({ ...newStep, tips: e.target.value })} />
          <Input placeholder="Aviso (opcional)" value={newStep.warnings} onChange={(e) => setNewStep({ ...newStep, warnings: e.target.value })} />
        </div>
        <Button size="sm" onClick={handleAdd} disabled={isAdding}>
          <Plus className="h-4 w-4 mr-1" />Adicionar Passo
        </Button>
      </div>
    </div>
  );
}
