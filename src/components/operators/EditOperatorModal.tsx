import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';
import { useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/lib/queryConfig';
import { Loader2, Pencil } from 'lucide-react';
import { useDirtyForm } from '@/contexts/DirtyFormContext';
import { OperatorWithProfile } from '@/features/production';
import { operatorEditSchema } from '@/features/production/types/operator.schema';
import { CorpoInvalidoError, exigirContrato, updateOperatorSchema } from '@/contracts/edgeFunctions';

interface EditOperatorModalProps {
  operator: OperatorWithProfile | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// As regras ficam em operatorEditSchema; aqui só se normaliza antes de aplicá-las,
// porque o que vai para a função é o texto como foi digitado.
const editOperatorFormSchema = z
  .object({ full_name: z.string(), phone: z.string() })
  .superRefine((v, ctx) => {
    const resultado = operatorEditSchema.safeParse({
      full_name: v.full_name.trim(),
      phone: v.phone.replace(/\s/g, ''),
    });
    if (resultado.success) return;
    for (const problema of resultado.error.issues) {
      ctx.addIssue({ code: 'custom', path: [...problema.path], message: problema.message });
    }
  });

type EditOperatorValues = z.infer<typeof editOperatorFormSchema>;

const doOperador = (operator: OperatorWithProfile | null): EditOperatorValues => ({
  full_name: operator?.full_name || '',
  phone: operator?.phone || '',
});

export function EditOperatorModal({ operator, open, onOpenChange }: EditOperatorModalProps) {
  const queryClient = useQueryClient();
  const form = useForm<EditOperatorValues>({
    resolver: zodResolver(editOperatorFormSchema),
    defaultValues: doOperador(operator),
  });
  const formData = useWatch({ control: form.control }) as EditOperatorValues;
  const { errors, isSubmitting: isLoading } = form.formState;
  const definir = (campo: keyof EditOperatorValues, valor: string) => {
    form.setValue(campo, valor, { shouldDirty: true });
    form.clearErrors(campo);
  };

  useEffect(() => {
    if (operator) form.reset(doOperador(operator));
  }, [operator, form]);

  // A.18.43: edicao do cadastro do operador perdia o que foi digitado ao sair
  // da tela, sem perguntar.
  const descartar = () => form.reset(doOperador(operator));
  useDirtyForm(open && form.formState.isDirty, descartar);

  const salvar = async (valores: EditOperatorValues) => {
    if (!operator) return;

    try {
      const body = {
        operator_id: operator.user_id,
        full_name: valores.full_name,
        phone: valores.phone,
      };
      exigirContrato(updateOperatorSchema, body);
      const response = await supabase.functions.invoke('update-operator', { body });

      if (response.error) {
        throw new Error(response.error.message);
      }

      if (response.data?.error) {
        throw new Error(response.data.error);
      }

      toast.success('Operador atualizado com sucesso!');
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.OPERATORS });
      onOpenChange(false);
    } catch (error: unknown) {
      showErrorToast(
        error instanceof Error ? error : new Error(String(error)),
        error instanceof CorpoInvalidoError ? error.message : 'Erro ao atualizar operador',
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-5 w-5" />
            Editar Operador
          </DialogTitle>
          <DialogDescription>
            Atualize as informações do perfil do operador.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(salvar)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit_full_name">Nome Completo *</Label>
            <Input
              id="edit_full_name"
              value={formData.full_name}
              onChange={(e) => definir('full_name', e.target.value)}
              placeholder="Nome do operador"
              disabled={isLoading}
              className={errors.full_name ? 'border-destructive' : ''}
            />
            {errors.full_name && (
              <p className="text-sm text-destructive">{errors.full_name.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit_phone">Telefone</Label>
            <Input
              id="edit_phone"
              value={formData.phone}
              onChange={(e) => definir('phone', e.target.value)}
              placeholder="(11) 99999-9999"
              disabled={isLoading}
              className={errors.phone ? 'border-destructive' : ''}
            />
            {errors.phone && (
              <p className="text-sm text-destructive">{errors.phone.message}</p>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : (
                'Salvar Alterações'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
