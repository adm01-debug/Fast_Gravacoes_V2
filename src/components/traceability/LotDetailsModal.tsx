import { format } from 'date-fns';
import { parseDateOnly } from '@/lib/dateUtils';
import { Package, ArrowRightLeft, Trash2, RotateCcw, Pencil, Save, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { Layers, ClipboardCheck } from 'lucide-react';
import { ProductionLot, useLotComponents, useLotMovements, useLotInspections, useTraceabilityMutations } from '@/features/inventory';
import { QualityDashboardCards } from './QualityDashboardCards';
import { LotComponentsTab } from './LotComponentsTab';
import { LotMovementsTab } from './LotMovementsTab';
import { LotInspectionsTab } from './LotInspectionsTab';
import { ElectronicSignatureDialog, type SignatureConfirmParams } from './ElectronicSignatureDialog';
import { toast } from 'sonner';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ProductionPhotos } from '@/components/production/ProductionPhotos';
import { useJobs } from '@/features/jobs';

interface LotDetailsModalProps {
  lot: ProductionLot;
  open: boolean;
  onClose: () => void;
}

const STATUS_OPTIONS: Record<string, { label: string; targets: string[] }> = {
  active: { label: 'Ativo', targets: ['consumed', 'quarantine', 'blocked'] },
  quarantine: { label: 'Quarentena', targets: ['active', 'blocked'] },
  blocked: { label: 'Bloqueado', targets: ['quarantine', 'active'] },
  consumed: { label: 'Consumido', targets: [] },
  expired: { label: 'Expirado', targets: ['blocked'] },
};

export default function LotDetailsModal({ lot, open, onClose }: LotDetailsModalProps) {
  const { data: components } = useLotComponents(lot.id);
  const { data: movements } = useLotMovements(lot.id);
  const { data: inspections, isError: inspectionsFailed, refetch: refetchInspections } = useLotInspections(lot.id);
  const { updateLot, signLotStatus, deleteLot, restoreLot } = useTraceabilityMutations();
  const { data: jobs } = useJobs();

  const job = jobs?.find(j => j.id === lot.job_id);
  const allPhotos = [
    ...(job?.production_photos || []),
    ...(inspections?.flatMap(i => i.photos || []) || [])
  ];

  const progressPct = lot.quantity > 0 ? (lot.produced_quantity / lot.quantity * 100) : 0;
  const statusConfig = STATUS_OPTIONS[lot.status];
  const canTransition = statusConfig?.targets?.length > 0;

  // A.6.28: `produced_quantity` era somente leitura — o operador registrava a
  // producao da OS, mas o lote ficava sempre em 0 e o progresso do rastreio
  // mentia. O campo e editavel aqui, com o mesmo teto da OS (nao produz alem
  // do planejado) e sem aceitar negativo.
  const [producedInput, setProducedInput] = useState<string>(String(lot.produced_quantity ?? 0));

  // A.6.5 — os dados do lote eram imutaveis: um erro de digitacao no numero do
  // lote, no produto ou na quantidade ficava para sempre no rastreio.
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editForm, setEditForm] = useState({
    lot_number: lot.lot_number,
    product_name: lot.product_name,
    quantity: String(lot.quantity ?? 0),
    production_date: lot.production_date ?? '',
    expiration_date: lot.expiration_date ?? '',
    notes: lot.notes ?? '',
  });

  const salvarEdicao = () => {
    const lotNumber = editForm.lot_number.trim();
    const productName = editForm.product_name.trim();
    const qty = Number(editForm.quantity);
    if (!lotNumber) {
      toast.error('O número do lote é obrigatório');
      return;
    }
    if (!productName) {
      toast.error('O produto é obrigatório');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error('A quantidade do lote deve ser maior que zero');
      return;
    }
    if (qty < (lot.produced_quantity ?? 0)) {
      toast.error(`Já foram produzidas ${lot.produced_quantity} un — a quantidade do lote não pode ser menor`);
      return;
    }
    if (editForm.expiration_date && editForm.production_date && editForm.expiration_date < editForm.production_date) {
      toast.error('A validade não pode ser anterior à data de produção');
      return;
    }
    updateLot.mutate(
      {
        id: lot.id,
        lot_number: lotNumber,
        product_name: productName,
        quantity: qty,
        production_date: editForm.production_date || undefined,
        expiration_date: editForm.expiration_date || null,
        notes: editForm.notes.trim() || null,
      },
      { onSuccess: () => { setIsEditing(false); toast.success('Dados do lote atualizados'); } },
    );
  };
  const producedNum = Math.max(0, Math.min(lot.quantity, Number(producedInput) || 0));
  const produzidoMudou = producedNum !== lot.produced_quantity;

  const salvarProduzido = () => {
    if (!Number.isFinite(Number(producedInput))) {
      toast.error('Informe a quantidade produzida em números');
      return;
    }
    if (Number(producedInput) > lot.quantity) {
      toast.error(`O lote tem ${lot.quantity} unidades — a produção não pode passar disso`);
      return;
    }
    updateLot.mutate({ id: lot.id, produced_quantity: producedNum }, {
      onSuccess: () => toast.success(`Produção do lote atualizada para ${producedNum} un`),
    });
  };

  // Status que aguarda assinatura: o seletor so abre o dialogo, nada e gravado
  // sem senha e motivo.
  const [statusToSign, setStatusToSign] = useState<string | null>(null);
  const statusToSignLabel = statusToSign ? STATUS_OPTIONS[statusToSign]?.label || statusToSign : '';

  const assinarStatus = async (newStatus: string, params: SignatureConfirmParams) => {
    const result = await signLotStatus.mutateAsync({ lotId: lot.id, newStatus, ...params });
    if (!result.applied) {
      return { ...result, message: `O lote deixou de ser elegível para "${statusToSignLabel}". Feche e reabra os detalhes para conferir o status atual.` };
    }
    toast.success(`Status alterado para ${statusToSignLabel}`);
    // `lot` e uma foto de quando o modal abriu: fechar evita selo desatualizado.
    onClose();
    return result;
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto" aria-describedby="lot-details-description">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Package className="h-5 w-5" />Lote: {lot.lot_number}</DialogTitle>
          <DialogDescription id="lot-details-description">{lot.product_name} — {lot.produced_quantity}/{lot.quantity} unidades</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsEditing((v) => !v)}
            aria-expanded={isEditing}
          >
            {isEditing ? <X className="h-3.5 w-3.5 mr-1" /> : <Pencil className="h-3.5 w-3.5 mr-1" />}
            {isEditing ? 'Cancelar edição' : 'Editar lote'}
          </Button>
          {lot.deleted_at ? (
            <Button size="sm" variant="outline" onClick={() => restoreLot.mutate(lot.id)} disabled={restoreLot.isPending}>
              <RotateCcw className="h-3.5 w-3.5 mr-1" />Restaurar lote
            </Button>
          ) : (
            <Button size="sm" variant="destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-3.5 w-3.5 mr-1" />Excluir lote
            </Button>
          )}
          {lot.updated_by && (
            <span className="text-xs text-muted-foreground">Última edição registrada em {format(new Date(lot.updated_at), 'dd/MM/yyyy HH:mm')}</span>
          )}
        </div>

        {isEditing && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-md border p-3">
            <div className="space-y-1">
              <Label htmlFor="lot-number">Número do lote</Label>
              <Input
                id="lot-number"
                value={editForm.lot_number}
                onChange={(e) => setEditForm((f) => ({ ...f, lot_number: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="lot-product">Produto</Label>
              <Input
                id="lot-product"
                value={editForm.product_name}
                onChange={(e) => setEditForm((f) => ({ ...f, product_name: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="lot-quantity">Quantidade do lote</Label>
              <Input
                id="lot-quantity"
                type="number"
                min={1}
                value={editForm.quantity}
                onChange={(e) => setEditForm((f) => ({ ...f, quantity: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="lot-production-date">Data de produção</Label>
              <Input
                id="lot-production-date"
                type="date"
                value={editForm.production_date}
                onChange={(e) => setEditForm((f) => ({ ...f, production_date: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="lot-expiration-date">Validade</Label>
              <Input
                id="lot-expiration-date"
                type="date"
                value={editForm.expiration_date}
                onChange={(e) => setEditForm((f) => ({ ...f, expiration_date: e.target.value }))}
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <Label htmlFor="lot-notes">Observações</Label>
              <Textarea
                id="lot-notes"
                rows={2}
                value={editForm.notes}
                onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </div>
            <div className="md:col-span-2 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setIsEditing(false)}>Cancelar</Button>
              <Button size="sm" onClick={salvarEdicao} disabled={updateLot.isPending}>
                <Save className="h-3.5 w-3.5 mr-1" />Salvar alterações
              </Button>
            </div>
          </div>
        )}

        <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir o lote {lot.lot_number}?</AlertDialogTitle>
              <AlertDialogDescription>
                O lote deixa de aparecer nas telas, mas movimentações, inspeções e a genealogia
                continuam guardadas para o rastreio. Dá para restaurar depois.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  deleteLot.mutate(lot.id, { onSuccess: () => { setConfirmDelete(false); onClose(); } });
                }}
                disabled={deleteLot.isPending}
              >
                Excluir
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {statusToSign && (
          <ElectronicSignatureDialog
            open
            onOpenChange={(isOpen) => { if (!isOpen) setStatusToSign(null); }}
            onConfirm={(params) => assinarStatus(statusToSign, params)}
            title={`Assinar Alteração: ${statusToSignLabel}`}
            description={`Alteração de status do lote ${lot.lot_number}. Confirme sua identidade e o motivo.`}
          />
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card><CardContent className="pt-3 pb-3"><p className="text-xs text-muted-foreground">Status</p><div className="flex items-center gap-2 mt-1"><Badge>{STATUS_OPTIONS[lot.status]?.label || lot.status}</Badge>{canTransition && (<Select value="" onValueChange={setStatusToSign}><SelectTrigger className="h-6 w-6 p-0 border-0"><ArrowRightLeft className="h-3.5 w-3.5 text-muted-foreground" /></SelectTrigger><SelectContent>{statusConfig.targets.map(s => (<SelectItem key={s} value={s}>{STATUS_OPTIONS[s]?.label || s}</SelectItem>))}</SelectContent></Select>)}</div></CardContent></Card>
          <Card><CardContent className="pt-3 pb-3">
            <p className="text-xs text-muted-foreground">Produzido de {lot.quantity}</p>
            <div className="flex items-center gap-1 mt-1">
              <Input
                type="number"
                min={0}
                max={lot.quantity}
                value={producedInput}
                onChange={(e) => setProducedInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') salvarProduzido(); }}
                className="h-7 w-20 text-sm"
                aria-label="Quantidade produzida deste lote"
              />
              <Button
                size="sm"
                className="h-7 px-2"
                onClick={salvarProduzido}
                disabled={!produzidoMudou || updateLot.isPending}
              >
                Salvar
              </Button>
            </div>
          </CardContent></Card>
          <Card><CardContent className="pt-3 pb-3"><p className="text-xs text-muted-foreground">Progresso</p><div className="mt-1"><span className="text-sm font-medium">{progressPct.toFixed(0)}%</span><Progress value={progressPct} className="h-1.5 mt-1" /></div></CardContent></Card>
          <Card><CardContent className="pt-3 pb-3"><p className="text-xs text-muted-foreground">Data Produção</p><p className="font-medium text-sm mt-1">{format(parseDateOnly(lot.production_date) ?? new Date(), 'dd/MM/yyyy')}</p></CardContent></Card>
          <Card><CardContent className="pt-3 pb-3"><p className="text-xs text-muted-foreground">Validade</p><p className="font-medium text-sm mt-1">{lot.expiration_date ? format(parseDateOnly(lot.expiration_date) ?? new Date(), 'dd/MM/yyyy') : 'N/A'}</p></CardContent></Card>
        </div>

        {!inspectionsFailed && inspections && inspections.length > 0 && <QualityDashboardCards inspections={inspections} />}

        <Tabs defaultValue="components">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="components"><Layers className="h-3.5 w-3.5 mr-1" />Componentes ({components?.length || 0})</TabsTrigger>
            <TabsTrigger value="movements"><ArrowRightLeft className="h-3.5 w-3.5 mr-1" />Movimentações ({movements?.length || 0})</TabsTrigger>
            <TabsTrigger value="inspections"><ClipboardCheck className="h-3.5 w-3.5 mr-1" />Inspeções ({inspections?.length || 0})</TabsTrigger>
            <TabsTrigger value="photos">Evidências</TabsTrigger>
          </TabsList>
          <TabsContent value="components"><LotComponentsTab lot={lot} components={components} /></TabsContent>
          <TabsContent value="movements"><LotMovementsTab lot={lot} movements={movements} /></TabsContent>
          <TabsContent value="inspections"><LotInspectionsTab lot={lot} inspections={inspections} erroLeitura={inspectionsFailed} onTentarNovamente={() => void refetchInspections()} /></TabsContent>
          <TabsContent value="photos">
            <div className="p-4">
              <ProductionPhotos photos={allPhotos} jobId={lot.job_id || undefined} />
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
