import { useEffect, useId, useCallback } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLogistics, DbShipment } from '@/features/inventory';
import { Truck } from 'lucide-react';
import { safeParseFloat } from '@/lib/utils';
import { useDirtyForm } from '@/contexts/DirtyFormContext';
import { editShipmentSchema, LOGISTICS_LIMITS, VALOR_MAXIMO, type EditShipmentValues } from './logistics.schema';

interface EditShipmentModalProps {
  shipment: DbShipment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const doEnvio = (envio: DbShipment | null): EditShipmentValues => ({
  provider_id: envio?.provider_id || '',
  tracking_code: envio?.tracking_code || '',
  destination: envio?.destination || '',
  status: (envio?.status ?? 'pending') as EditShipmentValues['status'],
  estimated_delivery: envio?.estimated_delivery ? envio.estimated_delivery.split('T')[0] : '',
  freight_cost: envio?.freight_cost?.toString() || '0',
  insurance_cost: envio?.insurance_cost?.toString() || '0',
  tax_cost: envio?.tax_cost?.toString() || '0',
});

export function EditShipmentModal({ shipment, open, onOpenChange }: EditShipmentModalProps) {
  const campoUid = useId();
  const { t } = useTranslation();
  const { providers, updateShipment } = useLogistics();
  const form = useForm<EditShipmentValues>({
    resolver: zodResolver(editShipmentSchema),
    defaultValues: doEnvio(shipment),
  });
  // Trocar de envio recarrega o formulário, mesmo que os dois tenham o mesmo conteúdo.
  useEffect(() => {
    form.reset(doEnvio(shipment));
  }, [shipment, form]);
  const campos = useWatch({ control: form.control }) as EditShipmentValues;
  const { errors, isDirty } = form.formState;
  const definir = (nome: keyof EditShipmentValues, valor: string) =>
    form.setValue(nome, valor, { shouldDirty: true });

  // A.18.43: correcao de rastreio/frete pela metade era descartada ao sair.
  const descartar = useCallback(() => form.reset(), [form]);
  useDirtyForm(open && !!shipment && isDirty, descartar);

  const gravar = (v: EditShipmentValues) => {
    if (!shipment) return;

    const data: Partial<DbShipment> = {
      provider_id: v.provider_id || null,
      tracking_code: v.tracking_code,
      destination: v.destination,
      freight_cost: safeParseFloat(v.freight_cost, 0),
      insurance_cost: safeParseFloat(v.insurance_cost, 0),
      tax_cost: safeParseFloat(v.tax_cost, 0),
      estimated_delivery: v.estimated_delivery ? new Date(v.estimated_delivery).toISOString() : null,
    };
    if (v.status !== shipment.status) {
      data.status = v.status;
      // Só grava a data de entrega na transição para delivered — corrigir
      // rastreio/frete de um envio já entregue não pode sobrescrever a data
      // real de entrega pela hora da edição.
      if (v.status === 'delivered') data.actual_delivery = new Date().toISOString();
    } else if (shipment.actual_delivery) {
      data.actual_delivery = shipment.actual_delivery;
    }

    updateShipment.mutate({
      id: shipment.id,
      data,
    }, {
      onSuccess: (result) => {
        // Despacho retido pela embalagem: mantém o modal aberto para corrigir
        // o status; nada além do status foi persistido.
        if (!result?.blocked) onOpenChange(false);
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-primary" />
            {t('logistics.editShipment')}
          </DialogTitle>
          <DialogDescription>
            {t('logistics.description')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(gravar)} className="space-y-4 pt-4">
          <div className="p-3 bg-muted/30 rounded-lg border border-border/50 mb-4">
            <p className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-1">
              {t('jobs.orderNumber')}
            </p>
            <p className="font-bold text-sm">
              OS {shipment?.job?.order_number} - {shipment?.job?.client}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-1`}>{t('common.status')}</Label>
              <Select value={campos.status} onValueChange={(v) => definir('status', v)}>
                <SelectTrigger id={`${campoUid}-1`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">{t('logistics.status.pending')}</SelectItem>
                  <SelectItem value="in_transit">{t('logistics.status.in_transit')}</SelectItem>
                  <SelectItem value="delivered">{t('logistics.status.delivered')}</SelectItem>
                  <SelectItem value="returned">{t('logistics.status.returned')}</SelectItem>
                  <SelectItem value="cancelled">{t('logistics.status.cancelled')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-2`}>{t('logistics.provider')}</Label>
              <Select value={campos.provider_id} onValueChange={(v) => definir('provider_id', v)}>
                <SelectTrigger id={`${campoUid}-2`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {/* F-169: mantem a transportadora ja vinculada, mesmo inativa. */}
                  {providers.data?.filter(provider => provider.is_active || provider.id === campos.provider_id).map(provider => (
                    <SelectItem key={provider.id} value={provider.id}>
                      {provider.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="tracking-edit">{t('logistics.trackingCode')}</Label>
            <Input
              id="tracking-edit"
              value={campos.tracking_code}
              onChange={(e) => definir('tracking_code', e.target.value)}
              maxLength={LOGISTICS_LIMITS.tracking}
              placeholder="Ex: LOG-123456"
            />
            {errors.tracking_code && <p role="alert" className="text-xs text-destructive">{errors.tracking_code.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="dest-edit">{t('logistics.destination')}</Label>
            <Input
              id="dest-edit"
              value={campos.destination}
              onChange={(e) => definir('destination', e.target.value)}
              maxLength={LOGISTICS_LIMITS.destination}
            />
            {errors.destination && <p role="alert" className="text-xs text-destructive">{errors.destination.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="delivery-date">{t('logistics.estimatedDelivery')}</Label>
            <Input
              id="delivery-date"
              type="date"
              value={campos.estimated_delivery}
              onChange={(e) => definir('estimated_delivery', e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="freight-edit">{t('logistics.freightCost')}</Label>
            <Input
              id="freight-edit"
              type="number"
              step="0.01"
              value={campos.freight_cost}
              onChange={(e) => definir('freight_cost', e.target.value)}
              min="0" max={VALOR_MAXIMO}
            />
            {errors.freight_cost && <p role="alert" className="text-xs text-destructive">{errors.freight_cost.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="insurance">{t('logistics.insuranceCost')}</Label>
            <Input
              id="insurance"
              type="number"
              step="0.01"
              value={campos.insurance_cost}
              onChange={(e) => definir('insurance_cost', e.target.value)}
              min="0" max={VALOR_MAXIMO}
              placeholder="0.00"
            />
            {errors.insurance_cost && <p role="alert" className="text-xs text-destructive">{errors.insurance_cost.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="tax">{t('logistics.taxCost')}</Label>
            <Input
              id="tax"
              type="number"
              step="0.01"
              value={campos.tax_cost}
              onChange={(e) => definir('tax_cost', e.target.value)}
              min="0" max={VALOR_MAXIMO}
              placeholder="0.00"
            />
            {errors.tax_cost && <p role="alert" className="text-xs text-destructive">{errors.tax_cost.message}</p>}
          </div>

          <div className="flex gap-3 pt-4 border-t border-border mt-6">
            <Button type="button" variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" className="flex-1 gradient-primary" disabled={updateShipment.isPending}>
              {updateShipment.isPending ? t('common.loading') : t('common.save')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
