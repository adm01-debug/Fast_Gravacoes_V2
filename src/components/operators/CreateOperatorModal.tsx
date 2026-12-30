import { useCallback, useState } from 'react';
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
import { CorpoInvalidoError, createOperatorSchema, exigirContrato } from '@/contracts/edgeFunctions';

const FORMULARIO_OPERADOR_VAZIO = { full_name: '', email: '', password: '', phone: '' };

interface CreateOperatorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\(?[0-9]{2}\)?[\s.-]?[0-9]{4,5}[\s.-]?[0-9]{4}$/;

interface FormErrors {
  full_name?: string;
  email?: string;
  password?: string;
  phone?: string;
}

export function CreateOperatorModal({ open, onOpenChange }: CreateOperatorModalProps) {
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    password: '',
    phone: '',
  });
  const [errors, setErrors] = useState<FormErrors>({});

  // A.18.43: cadastro de operador digitado pela metade sumia ao sair da tela.
  const sujo = Object.entries(formData).some(
    ([chave, valor]) => valor !== FORMULARIO_OPERADOR_VAZIO[chave as keyof typeof FORMULARIO_OPERADOR_VAZIO]
  );
  const descartar = useCallback(() => {
    setFormData(FORMULARIO_OPERADOR_VAZIO);
    setErrors({});
  }, []);
  useDirtyForm(open && sujo, descartar);

  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    if (!formData.full_name.trim()) {
      newErrors.full_name = 'Nome é obrigatório';
    } else if (formData.full_name.trim().length < 3) {
      newErrors.full_name = 'Nome deve ter pelo menos 3 caracteres';
    }

    if (!formData.email.trim()) {
      newErrors.email = 'Email é obrigatório';
    } else if (!EMAIL_REGEX.test(formData.email)) {
      newErrors.email = 'Formato de email inválido';
    }

    if (!formData.password) {
      newErrors.password = 'Senha é obrigatória';
    } else {
      const parsed = newPasswordSchema().safeParse(formData.password);
      if (!parsed.success) {
        newErrors.password = parsed.error.issues[0].message;
      }
    }

    if (formData.phone && !PHONE_REGEX.test(formData.phone.replace(/\s/g, ''))) {
      newErrors.phone = 'Formato inválido. Use: (11) 99999-9999';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsLoading(true);

    try {
      exigirContrato(createOperatorSchema, formData);
      await supabase.auth.getSession();

      const response = await supabase.functions.invoke('create-operator', {
        body: formData,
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
      setFormData({ full_name: '', email: '', password: '', phone: '' });
    } catch (error) {
      showErrorToast(
        error instanceof Error ? error : new Error(String(error)),
        error instanceof CorpoInvalidoError ? error.message : 'Erro ao criar operador',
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
            <UserPlus className="h-5 w-5" />
            Criar Novo Operador
          </DialogTitle>
          <DialogDescription>
            Preencha os dados abaixo para cadastrar um novo operador no sistema.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="full_name">Nome Completo *</Label>
            <Input
              id="full_name"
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
            <Label htmlFor="email">Email *</Label>
            <Input
              id="email"
              type="email"
              value={formData.email}
              onChange={(e) => {
                setFormData({ ...formData, email: e.target.value });
                if (errors.email) setErrors({ ...errors, email: undefined });
              }}
              placeholder="email@exemplo.com"
              disabled={isLoading}
              className={errors.email ? 'border-destructive' : ''}
            />
            {errors.email && (
              <p className="text-sm text-destructive">{errors.email}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Senha *</Label>
            <PasswordInput
              id="password"
              value={formData.password}
              onChange={(e) => {
                setFormData({ ...formData, password: e.target.value });
                if (errors.password) setErrors({ ...errors, password: undefined });
              }}
              placeholder="Mínimo 8 caracteres"
              disabled={isLoading}
              className={errors.password ? 'border-destructive' : ''}
            />
            <PasswordStrengthIndicator password={formData.password} />
            {errors.password && (
              <p className="text-sm text-destructive">{errors.password}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">Telefone</Label>
            <Input
              id="phone"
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
