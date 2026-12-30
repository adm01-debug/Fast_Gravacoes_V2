import { useCallback, useState, useId, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLogistics } from '@/features/inventory';
import { useJobs } from '@/features/jobs';
import { Truck } from 'lucide-react';
import { toast } from 'sonner';
import { safeParseFloat } from '@/lib/utils';
import { useAuth } from '@/features/auth';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useDirtyForm } from '@/contexts/DirtyFormContext';

interface ShipmentDraft {
  jobId: string;
  providerId: string;
  trackingCode: string;
  destination: string;
  freightCost: string;
  insuranceCost: string;
  taxCost: string;
}

const VALORES_INICIAIS_EMBARQUE: ShipmentDraft = {
  jobId: '',
  providerId: '',
  trackingCode: '',
  destination: '',
  freightCost: '0',
  insuranceCost: '0',
  taxCost: '0',
};

interface CreateShipmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateShipmentModal({ open, onOpenChange }: CreateShipmentModalProps) {
  const campoUid = useId();
  const { t } = useTranslation();
  const { providers, createShipment } = useLogistics();
  const { data: jobs } = useJobs();
  // A.18.122: embarque e digitado depois de conferir o pedido na transportadora;
  // fechar a aba no meio perdia destino, rastreio e custos.
  const { user } = useAuth();
  const { draft, saveDraft, clearDraft } = useFormDraft<ShipmentDraft>({
    formId: 'create-shipment',
    userId: user?.id,
  });
  const [selectedJobId, setSelectedJobId] = useState<string>(draft?.values.jobId ?? '');
  const [selectedProviderId, setSelectedProviderId] = useState<string>(draft?.values.providerId ?? '');
  const [trackingCode, setTrackingCode] = useState(draft?.values.trackingCode ?? '');
  const [destination, setDestination] = useState(draft?.values.destination ?? '');
  const [freightCost, setFreightCost] = useState(draft?.values.freightCost ?? '0');
  const [insuranceCost, setInsuranceCost] = useState(draft?.values.insuranceCost ?? '0');
  const [taxCost, setTaxCost] = useState(draft?.values.taxCost ?? '0');
  const rascunhoAvisado = useRef(false);
  const enviado = useRef(false);

  const valoresDoRascunho = useMemo<ShipmentDraft>(
    () => ({ jobId: selectedJobId, providerId: selectedProviderId, trackingCode, destination, freightCost, insuranceCost, taxCost }),
    [selectedJobId, selectedProviderId, trackingCode, destination, freightCost, insuranceCost, taxCost],
  );

  // A.18.123: o aviso de rascunho restaurado oferece "Descartar" — limpa o
  // rascunho e zera os campos, sem obrigar a apagar campo por campo.
  const descartarRascunho = useCallback(() => {
    clearDraft();
    setSelectedJobId('');
    setSelectedProviderId('');
    setTrackingCode('');
    setDestination('');
    setFreightCost('0');
    setInsuranceCost('0');
    setTaxCost('0');
  }, [clearDraft]);

  useEffect(() => {
    if (!open || enviado.current) return;
    if (draft && !rascunhoAvisado.current) {
      rascunhoAvisado.current = true;
      toast.info('Rascunho restaurado: continue de onde parou.', {
        action: { label: 'Descartar', onClick: descartarRascunho },
      });
    }
    const vazio = (Object.keys(VALORES_INICIAIS_EMBARQUE) as Array<keyof ShipmentDraft>).every(
      (campo) => valoresDoRascunho[campo] === VALORES_INICIAIS_EMBARQUE[campo],
    );
    // `draft` vem da gravação anterior: comparar com ele evita reescrever o
    // rascunho a cada render (saveDraft troca `draft`, que é dependência do
    // efeito, e o ciclo de gravação só para quando o último valor já está salvo).
    if (vazio) {
      if (draft) clearDraft();
    } else if (
      !draft ||
      (Object.keys(VALORES_INICIAIS_EMBARQUE) as Array<keyof ShipmentDraft>).some(
        (campo) => draft.values[campo] !== valoresDoRascunho[campo],
      )
    ) {
      saveDraft(valoresDoRascunho);
    }
  }, [open, valoresDoRascunho, draft, saveDraft, clearDraft, descartarRascunho]);

  // A.18.43: sair com embarque pela metade pede confirmacao. "Sair sem salvar"
  // limpa o rascunho; cancelar deixa o modal aberto com os dados.
  // `enviadoAgora` entra na conta: depois do sucesso o formulario zera antes de
  // desmontar, e o guarda pediria confirmacao para uma saida ja concluida.
  const [enviadoAgora, setEnviadoAgora] = useState(false);
  const sujo =
    !enviadoAgora &&
    (Object.keys(VALORES_INICIAIS_EMBARQUE) as Array<keyof ShipmentDraft>).some(
      (campo) => valoresDoRascunho[campo] !== VALORES_INICIAIS_EMBARQUE[campo],
    );
  const descartar = useCallback(() => {
    enviado.current = true;
    setEnviadoAgora(true);
    clearDraft();
  }, [clearDraft]);
  useDirtyForm(open && sujo, descartar);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    enviado.current = true;
    // O rascunho so e descartado quando o envio realmente passa: se a
    // mutation falhar, o que foi digitado continua guardado.
    createShipment.mutate({
      job_id: selectedJobId || null,
      provider_id: selectedProviderId || null,
      tracking_code: trackingCode,
      destination: destination,
      freight_cost: safeParseFloat(freightCost, 0),
      insurance_cost: safeParseFloat(insuranceCost, 0),
      tax_cost: safeParseFloat(taxCost, 0),
      status: 'pending'
    }, {
      onSuccess: () => {
        // `onOpenChange` fecha o modal: o pai desmonta. O efeito nao pode
        // reabrir o rascunho nesse caminho.
        enviado.current = true;
        setEnviadoAgora(true);
        clearDraft();
        onOpenChange(false);
      },
      onError: () => {
        // Deu erro ao enviar: o rascunho volta a valer para nao perder o que
        // foi digitado.
        enviado.current = false;
      },
    });
  };

  const availableJobs = jobs?.filter(j => j.status === 'finished' && !j.shipment_id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-[500px]"
        onInteractOutside={(e) => {
          // Fechar clicando fora tambem passa pela confirmacao do DirtyGuard.
          if (sujo) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-primary" />
            {t('logistics.newShipment')}
          </DialogTitle>
          <DialogDescription>
            {t('logistics.description')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6 pt-4">
          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-1`}>{t('jobs.title')}</Label>
            <Select value={selectedJobId} onValueChange={setSelectedJobId}>
              <SelectTrigger id={`${campoUid}-1`}>
                <SelectValue placeholder={t('common.search')} />
              </SelectTrigger>
              <SelectContent>
                {availableJobs?.map(job => (
                  <SelectItem key={job.id} value={job.id}>
                    {job.order_number} - {job.client}
                  </SelectItem>
                ))}
                {availableJobs?.length === 0 && (
                  <SelectItem value="none" disabled>{t('common.none')}</SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-2`}>{t('logistics.provider')}</Label>
            <Select value={selectedProviderId} onValueChange={setSelectedProviderId}>
              <SelectTrigger id={`${campoUid}-2`}>
                <SelectValue placeholder={t('common.search')} />
              </SelectTrigger>
              <SelectContent>
                {/* F-169: a lista completa alimenta a aba de gestao; aqui so as ativas. */}
                {providers.data?.filter(provider => provider.is_active).map(provider => (
                  <SelectItem key={provider.id} value={provider.id}>
                    {provider.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="tracking">{t('logistics.trackingCode')} ({t('common.optional')})</Label>
            <Input
              id="tracking"
              value={trackingCode}
              onChange={(e) => setTrackingCode(e.target.value)}
              placeholder="Ex: LOG-123456"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="dest">{t('logistics.destination')}</Label>
            <Input
              id="dest"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="freight">{t('logistics.freightCost')}</Label>
            <Input
              id="freight"
              type="number"
              step="0.01"
              value={freightCost}
              onChange={(e) => setFreightCost(e.target.value)}
              placeholder="0.00"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="insurance">{t('logistics.insuranceCost')}</Label>
            <Input
              id="insurance"
              type="number"
              step="0.01"
              value={insuranceCost}
              onChange={(e) => setInsuranceCost(e.target.value)}
              placeholder="0.00"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="tax">{t('logistics.taxCost')}</Label>
            <Input
              id="tax"
              type="number"
              step="0.01"
              value={taxCost}
              onChange={(e) => setTaxCost(e.target.value)}
              placeholder="0.00"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" className="flex-1 gradient-primary" disabled={createShipment.isPending}>
              {createShipment.isPending ? t('common.loading') : t('logistics.newShipment')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
