import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/features/auth';
import { useLogistics, DbShippingProvider } from '@/features/inventory';
import { Truck } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { shippingProviderSchema, LOGISTICS_LIMITS, type ShippingProviderValues } from './logistics.schema';

interface ShippingProviderModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  provider?: DbShippingProvider | null;
}

/** F-169: cadastro/edicao de transportadora (a tabela so era lida pela UI). */
export function ShippingProviderModal(props: ShippingProviderModalProps) {
  // O formulario nasce dos dados do registro; quem abre o modal troca a `key`
  // para o estado partir limpo. Sem efeito que reescreve o que o usuario digitou.
  return <ShippingProviderForm key={props.provider?.id ?? 'novo'} {...props} />;
}

function ShippingProviderForm({ open, onOpenChange, provider }: ShippingProviderModalProps) {
  const { saveProvider } = useLogistics();
  // A RLS de shipping_providers exige admin/manager; nao oferecemos o cadastro a quem nao pode.
  const { role } = useAuth();
  const canManage = role === 'admin' || role === 'manager';
  const [inicial] = useState<ShippingProviderValues>(() => ({
    name: provider?.name ?? '',
    contact_info: provider?.contact_info ?? '',
    is_active: provider?.is_active ?? true,
    id_origem: provider?.id_origem ?? '',
  }));
  const form = useForm<ShippingProviderValues>({
    resolver: zodResolver(shippingProviderSchema),
    defaultValues: inicial,
  });
  const campos = useWatch({ control: form.control }) as ShippingProviderValues;
  const { errors } = form.formState;
  // Quem é a transportadora (razão social, CNPJ, contato) não se digita aqui:
  // a fonte é o Singu V2, onde a mesma empresa é cliente/fornecedor/
  // transportadora ao mesmo tempo (`is_carrier`). Digitar o nome à mão criava
  // duas verdades sobre a mesma empresa. Aqui só se escolhe qual é — e o
  // registro local guarda a ligação (`id_origem`), não o cadastro.
  const transportadoras = useQuery({
    queryKey: ['cadastros-espelho', 'transportadoras'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('buscar_cadastro_espelho', {
        p_origem: 'singu_empresas',
        p_termo: null,
        p_limite: 100,
      });
      if (error) throw error;
      return (data ?? []).filter((r) => r.papeis.includes('transportadora'));
    },
    staleTime: 5 * 60_000,
  });

  // Ao escolher a empresa no Singu, o nome sai do espelho — não do teclado.
  const escolherTransportadora = (valor: string) => {
    const id = valor === 'nenhuma' ? '' : valor;
    form.setValue('id_origem', id);
    const escolhida = (transportadoras.data ?? []).find((r) => r.id === id);
    if (escolhida?.nome) form.setValue('name', escolhida.nome, { shouldValidate: form.formState.isSubmitted });
  };

  const gravar = ({ id_origem, ...dados }: ShippingProviderValues) => {
    saveProvider.mutate(
      { id: provider?.id, ...dados, id_origem: id_origem || null },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-primary" />
            {provider ? 'Editar transportadora' : 'Nova transportadora'}
          </DialogTitle>
          <DialogDescription>
            Transportadoras inativas continuam no histórico dos envios, mas não aparecem ao criar um novo.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(gravar)} className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="provider-origem">Transportadora no Singu</Label>
            <Select value={campos.id_origem || 'nenhuma'} onValueChange={escolherTransportadora}>
              <SelectTrigger id="provider-origem" aria-label="Transportadora cadastrada no Singu">
                <SelectValue placeholder="Escolha a empresa" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nenhuma">Não vincular (digitado manualmente)</SelectItem>
                {(transportadoras.data ?? []).map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.nome ?? r.documento ?? r.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {transportadoras.isError
                ? 'Espelho do Singu indisponível agora — o cadastro oficial continua no Singu V2.'
                : 'A empresa é cadastrada no Singu V2; aqui você só escolhe qual é.'}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="provider-name">Nome</Label>
            <Input
              id="provider-name"
              value={campos.name}
              onChange={(e) => form.setValue('name', e.target.value, { shouldValidate: form.formState.isSubmitted })}
              placeholder="Ex: Rodonaves"
              maxLength={LOGISTICS_LIMITS.providerName}
              required
            />
            {errors.name && <p role="alert" className="text-xs text-destructive">{errors.name.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="provider-contact">Contato</Label>
            <Textarea
              id="provider-contact"
              value={campos.contact_info}
              onChange={(e) => form.setValue('contact_info', e.target.value, { shouldValidate: form.formState.isSubmitted })}
              placeholder="Telefone, e-mail, portal de rastreio..."
              maxLength={LOGISTICS_LIMITS.contact}
              rows={3}
            />
            {errors.contact_info && <p role="alert" className="text-xs text-destructive">{errors.contact_info.message}</p>}
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border/50 p-3">
            <Label htmlFor="provider-active" className="cursor-pointer">Ativa</Label>
            <Switch id="provider-active" checked={campos.is_active} onCheckedChange={(v) => form.setValue('is_active', v)} />
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" disabled={saveProvider.isPending || !campos.name.trim() || !canManage}>
              Salvar
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
