/* eslint-disable react-hooks/set-state-in-effect --
   Effects nesse arquivo sincronizam com sistemas externos legítimos
   (URL params, localStorage, timers, subscriptions Supabase realtime,
   matchMedia, event listeners DOM, deep-linking) e não são estado
   derivado. A cascata é intencional para refletir mudanças externas. */
import { useCallback, useState, useEffect } from 'react';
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

interface FormErrors {
  full_name?: string;
  phone?: string;
}

export function EditOperatorModal({ operator, open, onOpenChange }: EditOperatorModalProps) {
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    full_name: '',
    phone: '',
  });
  const [errors, setErrors] = useState<FormErrors>({});

  useEffect(() => {
    if (operator) {
      setFormData({
        full_name: operator.full_name || '',
        phone: operator.phone || '',
      });
      setErrors({});
    }
  }, [operator]);

  // A.18.43: edicao do cadastro do operador perdia o que foi digitado ao sair
  // da tela, sem perguntar.
  const inicial = { full_name: operator?.full_name || '', phone: operator?.phone || '' };
  const sujo = formData.full_name !== inicial.full_name || formData.phone !== inicial.phone;
  const descartar = useCallback(() => {
    setFormData({
      full_name: operator?.full_name || '',
      phone: operator?.phone || '',
    });
    setErrors({});
  }, [operator]);
  useDirtyForm(open && sujo, descartar);

  // As regras ficam em operatorEditSchema, não duplicadas aqui.
  const validateForm = (): boolean => {
    const resultado = operatorEditSchema.safeParse({
      full_name: formData.full_name.trim(),
      phone: formData.phone.replace(/\s/g, ''),
    });
    if (resultado.success) {
      setErrors({});
      return true;
    }
    const newErrors: FormErrors = {};
    for (const problema of resultado.error.issues) {
      const campo = problema.path[0];
      if (campo === 'full_name') newErrors.full_name ??= problema.message;
      if (campo === 'phone') newErrors.phone ??= problema.message;
    }
    setErrors(newErrors);
    return false;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm() || !operator) {
      return;
    }

    setIsLoading(true);

    try {
      const body = {
        operator_id: operator.user_id,
        full_name: formData.full_name,
        phone: formData.phone,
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
    } finally {
      setIsLoading(false);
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit_full_name">Nome Completo *</Label>
            <Input
              id="edit_full_name"
              value={formData.full_name}
              onChange={(e) => {
                setFormData({ ...formData, full_name: e.target.value });
                if (errors.full_name) setErrors({ ...errors, full_name: undefined });
              }}
              placeholder="Nome do operador"
              disabled={isLoading}
              className={errors.full_name ? 'border-destructive' : ''}
            />
            {errors.full_name && (
              <p className="text-sm text-destructive">{errors.full_name}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit_phone">Telefone</Label>
            <Input
              id="edit_phone"
              value={formData.phone}
              onChange={(e) => {
                setFormData({ ...formData, phone: e.target.value });
                if (errors.phone) setErrors({ ...errors, phone: undefined });
              }}
              placeholder="(11) 99999-9999"
              disabled={isLoading}
              className={errors.phone ? 'border-destructive' : ''}
            />
            {errors.phone && (
              <p className="text-sm text-destructive">{errors.phone}</p>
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
