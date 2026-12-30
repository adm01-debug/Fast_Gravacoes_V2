import { useMemo, useState } from 'react';
import { Target, CheckCircle2, XCircle, Pencil, RotateCcw } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { parseDateOnly } from '@/lib/dateUtils';
import type {
  MachinePrediction,
  PredictionAccuracyInput,
  PredictionHistory,
} from '@/features/analytics/hooks/useMLPredictions';

interface MLPredictionAccuracyPanelProps {
  predictions: MachinePrediction[];
  history: PredictionHistory[];
  machines: { id: string; name: string }[];
  /** A policy de prediction_history exige o papel coordinator para escrever. */
  canManage: boolean;
  isSaving: boolean;
  onSave: (input: PredictionAccuracyInput) => void;
  onReopen: (historyId: string) => void;
}

const PERIOD_OPTIONS = [
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
  { value: '365', label: 'Últimos 12 meses' },
  { value: 'all', label: 'Todo o período' },
];

const formatDate = (value: string | null) => parseDateOnly(value)?.toLocaleDateString('pt-BR') ?? '—';

export function MLPredictionAccuracyPanel({
  predictions,
  history,
  machines,
  canManage,
  isSaving,
  onSave,
  onReopen,
}: MLPredictionAccuracyPanelProps) {
  const [period, setPeriod] = useState('90');
  const [editing, setEditing] = useState<MachinePrediction | null>(null);
  const [reopening, setReopening] = useState<PredictionHistory | null>(null);
  const [hadFailure, setHadFailure] = useState(false);
  const [failureDate, setFailureDate] = useState('');
  const [accurate, setAccurate] = useState('');
  const [notes, setNotes] = useState('');

  const machineNames = useMemo(
    () => new Map(machines.map(m => [m.id, m.name])),
    [machines],
  );

  // Fechamento mais recente de cada previsao.
  const closureByPrediction = useMemo(() => {
    const map = new Map<string, PredictionHistory>();
    for (const row of history) {
      if (row.resolved_at === null) continue;
      const current = map.get(row.prediction_id);
      if (!current || row.created_at > current.created_at) map.set(row.prediction_id, row);
    }
    return map;
  }, [history]);

  const closedInPeriod = useMemo(() => {
    const limit = period === 'all' ? null : new Date().getTime() - Number(period) * 24 * 60 * 60 * 1000;
    return [...closureByPrediction.values()].filter(row => {
      if (row.was_accurate === null) return false;
      if (limit === null) return true;
      const when = new Date(row.resolved_at ?? row.created_at).getTime();
      return !isNaN(when) && when >= limit;
    });
  }, [closureByPrediction, period]);

  const hits = closedInPeriod.filter(row => row.was_accurate === true).length;
  const accuracyRate = closedInPeriod.length > 0 ? Math.round((hits / closedInPeriod.length) * 100) : null;

  const byMachine = useMemo(() => {
    const map = new Map<string, { total: number; hits: number }>();
    for (const row of closedInPeriod) {
      const entry = map.get(row.machine_id) ?? { total: 0, hits: 0 };
      entry.total += 1;
      if (row.was_accurate === true) entry.hits += 1;
      map.set(row.machine_id, entry);
    }
    return [...map.entries()]
      .map(([machineId, entry]) => ({
        machineId,
        name: machineNames.get(machineId) ?? 'Máquina removida',
        ...entry,
      }))
      .sort((a, b) => b.total - a.total);
  }, [closedInPeriod, machineNames]);

  const openDialog = (prediction: MachinePrediction) => {
    const closure = closureByPrediction.get(prediction.id) ?? null;
    setHadFailure(Boolean(closure?.actual_failure_date));
    setFailureDate(closure?.actual_failure_date ?? '');
    setAccurate(closure?.was_accurate === null || closure === null ? '' : closure.was_accurate ? 'sim' : 'nao');
    setNotes(closure?.accuracy_notes ?? '');
    setEditing(prediction);
  };

  const canSubmit = accurate !== '' && (!hadFailure || failureDate !== '');

  const handleSubmit = () => {
    if (!editing || !canSubmit) return;
    const closure = closureByPrediction.get(editing.id) ?? null;
    onSave({
      historyId: closure?.id ?? null,
      predictionId: editing.id,
      machineId: editing.machine_id,
      predictedRiskScore: Number(editing.risk_score),
      predictedFailureDate: editing.predicted_failure_date,
      actualFailureDate: hadFailure ? failureDate : null,
      wasAccurate: accurate === 'sim',
      accuracyNotes: notes.trim() === '' ? null : notes.trim(),
    });
    setEditing(null);
  };

  return (
    <Card className="card-glass">
      <CardHeader className="pb-4">
        <CardTitle className="flex flex-wrap items-center justify-between gap-3 text-lg text-title">
          <span className="flex items-center gap-2">
            <Target className="h-5 w-5 text-primary" />
            Acurácia das Previsões
          </span>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-[180px]" aria-label="Período">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map(option => (
                <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="grid grid-cols-3 gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Previsões fechadas</p>
            <p className="text-2xl font-bold text-title">{closedInPeriod.length}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Acertos</p>
            <p className="text-2xl font-bold text-title text-success">{hits}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Taxa de acerto</p>
            <p className="text-2xl font-bold text-title">
              {accuracyRate === null ? '—' : `${accuracyRate}%`}
            </p>
          </div>
        </div>

        {closedInPeriod.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma previsão foi fechada no período selecionado, então ainda não há taxa de acerto para o modelo.
          </p>
        ) : (
          <Table caption="Acuracia das previsoes por maquina">
            <TableHeader>
              <TableRow>
                <TableHead>Máquina</TableHead>
                <TableHead className="text-right">Fechadas</TableHead>
                <TableHead className="text-right">Acertos</TableHead>
                <TableHead className="text-right">Taxa</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {byMachine.map(row => (
                <TableRow key={row.machineId}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell className="text-right">{row.total}</TableCell>
                  <TableCell className="text-right">{row.hits}</TableCell>
                  <TableCell className="text-right">{Math.round((row.hits / row.total) * 100)}%</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <div className="space-y-3">
          <h3 className="font-medium text-sm uppercase tracking-wide text-muted-foreground">
            Fechar previsões
          </h3>

          {!canManage && (
            <p className="text-sm text-muted-foreground">
              Somente coordenadores podem registrar se a previsão se confirmou.
            </p>
          )}

          {predictions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma previsão ativa para avaliar. Gere previsões para começar a medir a acurácia.
            </p>
          ) : (
            <ul className="space-y-2">
              {predictions.map(prediction => {
                const closure = closureByPrediction.get(prediction.id) ?? null;
                const machineName =
                  prediction.machine?.name ?? machineNames.get(prediction.machine_id) ?? 'Máquina removida';
                return (
                  <li
                    key={prediction.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{machineName}</p>
                      <p className="text-xs text-muted-foreground">
                        Risco {Number(prediction.risk_score)}% · falha prevista para {formatDate(prediction.predicted_failure_date)}
                      </p>
                      {closure && (
                        <p className="text-xs text-muted-foreground">
                          Falha real: {formatDate(closure.actual_failure_date)}
                          {closure.accuracy_notes ? ` · ${closure.accuracy_notes}` : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {closure ? (
                        <Badge variant={closure.was_accurate ? 'default' : 'destructive'} className="gap-1">
                          {closure.was_accurate ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {closure.was_accurate ? 'Acertou' : 'Não acertou'}
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Em aberto</Badge>
                      )}

                      {canManage && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            onClick={() => openDialog(prediction)}
                          >
                            <Pencil className="h-3 w-3" />
                            {closure ? 'Corrigir resultado' : 'Registrar resultado'}
                          </Button>
                          {closure && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="gap-2"
                              onClick={() => setReopening(closure)}
                            >
                              <RotateCcw className="h-3 w-3" />
                              Reabrir
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CardContent>

      <Dialog open={editing !== null} onOpenChange={open => { if (!open) setEditing(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Resultado da previsão</DialogTitle>
            <DialogDescription>
              Informe o que aconteceu de verdade com a máquina para o sistema medir a acurácia do modelo.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Checkbox
                id="had-failure"
                checked={hadFailure}
                onCheckedChange={checked => {
                  const next = checked === true;
                  setHadFailure(next);
                  if (!next) setFailureDate('');
                }}
              />
              <Label htmlFor="had-failure">A falha aconteceu</Label>
            </div>

            {hadFailure && (
              <div className="space-y-2">
                <Label htmlFor="failure-date">Data real da falha</Label>
                <Input
                  id="failure-date"
                  type="date"
                  value={failureDate}
                  onChange={event => setFailureDate(event.target.value)}
                />
              </div>
            )}

            <div className="space-y-2">
              <span id="accurate-label" className="text-sm font-medium leading-none">A previsão acertou?</span>
              <RadioGroup aria-labelledby="accurate-label" value={accurate} onValueChange={setAccurate} className="flex gap-6">
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="sim" id="accurate-sim" />
                  <Label htmlFor="accurate-sim">Acertou</Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="nao" id="accurate-nao" />
                  <Label htmlFor="accurate-nao">Não acertou</Label>
                </div>
              </RadioGroup>
            </div>

            <div className="space-y-2">
              <Label htmlFor="accuracy-notes">Observação</Label>
              <Textarea
                id="accuracy-notes"
                value={notes}
                onChange={event => setNotes(event.target.value)}
                placeholder="O que foi encontrado na máquina (opcional)"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={!canSubmit || isSaving}>
              {isSaving ? 'Salvando...' : 'Salvar resultado'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={reopening !== null} onOpenChange={open => { if (!open) setReopening(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reabrir esta previsão?</AlertDialogTitle>
            <AlertDialogDescription>
              O resultado registrado será apagado e a previsão volta a contar como em aberto, saindo da taxa de acerto. Não há como desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (reopening) onReopen(reopening.id);
                setReopening(null);
              }}
            >
              Reabrir previsão
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
