import { useCallback, useId, useState } from "react";
import { format } from 'date-fns';
import { Button, LoadingButton } from "@/components/ui/button";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SELECT_SEM_OPCAO } from "@/lib/selectSentinels";
import { useDirtyForm } from '@/contexts/DirtyFormContext';

export interface NewLotState {
  lot_number: string;
  product_name: string;
  quantity: number;
  job_id: string;
  production_date: string;
  expiration_date: string;
  notes: string;
}

/** Inteiro como se digita no Brasil ("1500" ou "1.500"). Vazio vira 0; o resto vira NaN e o schema recusa. */
function lerQuantidade(texto: string): number {
  const limpo = texto.trim();
  if (!limpo) return 0;
  return /^-?(\d+|[1-9]\d{0,2}(\.\d{3})+)$/.test(limpo) ? Number(limpo.replace(/\./g, '')) : NaN;
}

interface CreateLotModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  newLot: NewLotState;
  setNewLot: React.Dispatch<React.SetStateAction<NewLotState>>;
  jobs: Array<{ id: string; order_number: string; client: string }> | undefined;
  onCreateLot: () => void;
  isPending: boolean;
  /** Estado em branco do pai: o guard compara com ele e o "sair sem salvar" volta para ele. */
  valorInicial?: NewLotState;
}

export function CreateLotModal({ open, onOpenChange, newLot, setNewLot, jobs, onCreateLot, isPending, valorInicial }: CreateLotModalProps) {
  const campoUid = useId();
  const [quantidadeDigitada, setQuantidadeDigitada] = useState('');
  // O texto digitado só vale enquanto representa o número do pai, que também muda por fora (rascunho, limpeza).
  const quantidadeNoCampo = Object.is(lerQuantidade(quantidadeDigitada), newLot.quantity)
    ? quantidadeDigitada
    : String(newLot.quantity || '');
  const generateLotNumber = () => {
    const date = format(new Date(), 'yyyyMMdd');
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `LOT-${date}-${random}`;
  };

  // A.18.43: lote digitado pela metade era descartado ao sair da tela.
  const sujo =
    !!valorInicial &&
    (newLot.lot_number !== valorInicial.lot_number ||
      newLot.product_name !== valorInicial.product_name ||
      newLot.quantity !== valorInicial.quantity ||
      newLot.job_id !== valorInicial.job_id ||
      newLot.production_date !== valorInicial.production_date ||
      newLot.expiration_date !== valorInicial.expiration_date ||
      newLot.notes !== valorInicial.notes);
  const descartar = useCallback(() => {
    if (valorInicial) setNewLot({ ...valorInicial });
  }, [valorInicial, setNewLot]);
  useDirtyForm(open && sujo, descartar);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Criar Novo Lote</DialogTitle>
          <DialogDescription>Registre um novo lote de produção</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex gap-2">
            <div className="flex-1 space-y-2">
              <Label htmlFor={`${campoUid}-1`}>Número do Lote *</Label>
              <Input id={`${campoUid}-1`} value={newLot.lot_number} onChange={(e) => setNewLot((prev: NewLotState) => ({ ...prev, lot_number: e.target.value }))} placeholder="LOT-20251220-XXXX" />
            </div>
            <Button type="button" variant="outline" className="mt-8" onClick={() => setNewLot((prev: NewLotState) => ({ ...prev, lot_number: generateLotNumber() }))}>Gerar</Button>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-2`}>Nome do Produto *</Label>
            <Input id={`${campoUid}-2`} value={newLot.product_name} onChange={(e) => setNewLot((prev: NewLotState) => ({ ...prev, product_name: e.target.value }))} placeholder="Nome do produto" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-3`}>Quantidade *</Label>
              <Input id={`${campoUid}-3`} type="text" inputMode="numeric" placeholder="0" value={quantidadeNoCampo} onChange={(e) => { const texto = e.target.value; setQuantidadeDigitada(texto); setNewLot((prev: NewLotState) => ({ ...prev, quantity: lerQuantidade(texto) })); }} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-4`}>Data de Produção</Label>
              <Input id={`${campoUid}-4`} type="date" value={newLot.production_date} onChange={(e) => setNewLot((prev: NewLotState) => ({ ...prev, production_date: e.target.value }))} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-5`}>Job Relacionado (opcional)</Label>
            <Select value={newLot.job_id || SELECT_SEM_OPCAO} onValueChange={(v) => setNewLot((prev: NewLotState) => ({ ...prev, job_id: v === SELECT_SEM_OPCAO ? '' : v }))}>
              <SelectTrigger id={`${campoUid}-5`}><SelectValue placeholder="Selecione um job" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={SELECT_SEM_OPCAO}>Nenhum</SelectItem>
                {jobs?.map(job => (<SelectItem key={job.id} value={job.id}>{job.order_number} - {job.client}</SelectItem>))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-6`}>Data de Validade (opcional)</Label>
            <Input id={`${campoUid}-6`} type="date" value={newLot.expiration_date} onChange={(e) => setNewLot((prev: NewLotState) => ({ ...prev, expiration_date: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-7`}>Observações</Label>
            <Textarea id={`${campoUid}-7`} value={newLot.notes} onChange={(e) => setNewLot((prev: NewLotState) => ({ ...prev, notes: e.target.value }))} placeholder="Observações sobre o lote..." rows={2} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <LoadingButton onClick={onCreateLot} isLoading={isPending}>Criar Lote</LoadingButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
