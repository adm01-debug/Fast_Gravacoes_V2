import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Label } from '@/components/ui/label';
import { useDirtyForm } from '@/contexts/DirtyFormContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';
import { useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/lib/queryConfig';
import { Loader2, UserPlus } from 'lucide-react';
import { PasswordStrengthIndicator } from '@/components/auth/PasswordStrengthIndicator';
import { newPasswordSchema } from '@/lib/passwordPolicy';
import {
  CorpoInvalidoError,
  createOperatorSchema as contratoCreateOperator,
  exigirContrato,
} from '@/contracts/edgeFunctions';

const FORMULARIO_OPERADOR_VAZIO = { full_name: '', email: '', password: '', phone: '' };

interface CreateOperatorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\(?[0-9]{2}\)?[\s.-]?[0-9]{4,5}[\s.-]?[0-9]{4}$/;

const createOperatorSchema = z.object({
  full_name: z.string().superRefine((v, ctx) => {
    if (!v.trim()) ctx.addIssue({ code: 'custom', message: 'Nome é obrigatório' });
    else if (v.trim().length < 3) ctx.addIssue({ code: 'custom', message: 'Nome deve ter pelo menos 3 caracteres' });
  }),
  email: z.string().superRefine((v, ctx) => {
    if (!v.trim()) ctx.addIssue({ code: 'custom', message: 'Email é obrigatório' });
    else if (!EMAIL_REGEX.test(v)) ctx.addIssue({ code: 'custom', message: 'Formato de email inválido' });
  }),
  password: z.string().superRefine((v, ctx) => {
    if (!v) {
      ctx.addIssue({ code: 'custom', message: 'Senha é obrigatória' });
      return;
    }
    const parsed = newPasswordSchema().safeParse(v);
    if (!parsed.success) ctx.addIssue({ code: 'custom', message: parsed.error.issues[0].message });
  }),
  phone: z
    .string()
    .refine((v) => !v || PHONE_REGEX.test(v.replace(/\s/g, '')), 'Formato inválido. Use: (11) 99999-9999'),
});

type CreateOperatorValues = z.infer<typeof createOperatorSchema>;

export function CreateOperatorModal({ open, onOpenChange }: CreateOperatorModalProps) {
  const queryClient = useQueryClient();
  const form = useForm<CreateOperatorValues>({
    resolver: zodResolver(createOperatorSchema),
    defaultValues: FORMULARIO_OPERADOR_VAZIO,
  });
  const formData = useWatch({ control: form.control }) as CreateOperatorValues;
  const { errors, isSubmitting: isLoading } = form.formState;
  const definir = (campo: keyof CreateOperatorValues, valor: string) => {
    form.setValue(campo, valor, { shouldDirty: true });
    form.clearErrors(campo);
  };

  // A.18.43: cadastro de operador digitado pela metade sumia ao sair da tela.
  const descartar = () => form.reset(FORMULARIO_OPERADOR_VAZIO);
  useDirtyForm(open && form.formState.isDirty, descartar);

  const criar = async (valores: CreateOperatorValues) => {
    try {
      exigirContrato(contratoCreateOperator, valores);
      await supabase.auth.getSession();

      const response = await supabase.functions.invoke('create-operator', {
        body: valores,
      });

      if (response.error) {
        // A.17.46: functions.invoke() transforma qualquer resposta >= 400 num
        // FunctionsHttpError cujo .message e sempre "Edge Function returned a
        // non-2xx status code" ? o texto util (e-mail ja cadastrado, Auth fora
        // do ar) so existe no corpo. Ler o corpo antes de desistir dele.
        const contexto = (response.error as { context?: { json?: () => Promise<{ error?: string }> } }).context;
        const corpo = contexto?.json ? await contexto.json().catch(() => null) : null;
        throw new Error(corpo?.error ?? response.error.message);
      }

      const apiError = response.data?.error;
      if (apiError) {
        // Erros novos (middleware comum) trazem {code,message}; antigos, string.
        throw new Error(typeof apiError === 'string' ? apiError : apiError.message);
      }

      toast.success('Operador criado com sucesso!');
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.OPERATORS });
      onOpenChange(false);
      form.reset(FORMULARIO_OPERADOR_VAZIO);
    } catch (error) {
      showErrorToast(
        error instanceof Error ? error : new Error(String(error)),
        error instanceof CorpoInvalidoError ? error.message : 'Erro ao criar operador',
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5" />
            Criar Novo Operador
          </DialogTitle>
          <DialogDescription>
            Preencha os dados abaixo para cadastrar um novo operador no sistema.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(criar)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="full_name">Nome Completo *</Label>
            <Input
              id="full_name"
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
            <Label htmlFor="email">Email *</Label>
            <Input
              id="email"
              type="email"
              value={formData.email}
              onChange={(e) => definir('email', e.target.value)}
              placeholder="email@exemplo.com"
              disabled={isLoading}
              className={errors.email ? 'border-destructive' : ''}
            />
            {errors.email && (
              <p className="text-sm text-destructive">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Senha *</Label>
            <PasswordInput
              id="password"
              value={formData.password}
              onChange={(e) => definir('password', e.target.value)}
              placeholder="Mínimo 8 caracteres"
              disabled={isLoading}
              className={errors.password ? 'border-destructive' : ''}
            />
            <PasswordStrengthIndicator password={formData.password} />
            {errors.password && (
              <p className="text-sm text-destructive">{errors.password.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">Telefone</Label>
            <Input
              id="phone"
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
                  Criando...
                </>
              ) : (
                'Criar Operador'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
