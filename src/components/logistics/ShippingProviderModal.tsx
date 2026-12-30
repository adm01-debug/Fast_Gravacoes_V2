import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/features/auth';
import { useLogistics, DbShippingProvider } from '@/features/inventory';
import { Truck } from 'lucide-react';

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
  const [name, setName] = useState(provider?.name ?? '');
  const [contactInfo, setContactInfo] = useState(provider?.contact_info ?? '');
  const [isActive, setIsActive] = useState(provider?.is_active ?? true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    saveProvider.mutate(
      { id: provider?.id, name, contact_info: contactInfo, is_active: isActive },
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

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="provider-name">Nome</Label>
            <Input
              id="provider-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Rodonaves"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="provider-contact">Contato</Label>
            <Textarea
              id="provider-contact"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              placeholder="Telefone, e-mail, portal de rastreio..."
              rows={3}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border/50 p-3">
            <Label htmlFor="provider-active" className="cursor-pointer">Ativa</Label>
            <Switch id="provider-active" checked={isActive} onCheckedChange={setIsActive} />
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" disabled={saveProvider.isPending || !name.trim() || !canManage}>
              Salvar
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
