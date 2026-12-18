import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle, ClipboardCheck, Loader2, Send } from 'lucide-react';
import {
  ITENS_PADRAO_POR_TECNICA,
  itensObrigatoriosPendentes,
  useModelosChecklistAutonomo,
  useRegistrarManutencaoAutonoma,
  useRegistrosAutonomos,
  type ItemChecklistAutonomo,
  type RespostaAutonoma,
} from '../hooks/useAutonomousMaintenance';

// A.4.62: tela da manutenção autônoma — o operador marca o checklist que ele
// mesmo executa na máquina e o registro aparece no histórico abaixo para a
// gestão. Antes disso a funcionalidade não existia (só rótulo no gêmeo digital).

interface MachineOption {
  id: string;
  name: string;
  code?: string | null;
}

interface Props {
  machines: MachineOption[];
  operatorId?: string | null;
}

const TURNOS = [
  { value: 'manha', label: 'Manhã' },
  { value: 'tarde', label: 'Tarde' },
  { value: 'noite', label: 'Noite' },
];

type StatusItem = RespostaAutonoma['status'];

export function AutonomousMaintenancePanel({ machines, operatorId }: Props) {
  const [machineId, setMachineId] = useState<string>('');
  const [shift, setShift] = useState<string>('manha');
  const [respostas, setRespostas] = useState<Record<string, StatusItem>>({});
  const [valores, setValores] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [fotos, setFotos] = useState('');

  const { data: modelos = [], isLoading: carregandoModelos } = useModelosChecklistAutonomo(machineId || null);
  const { data: registros = [], isLoading: carregandoRegistros } = useRegistrosAutonomos(machineId || null);
  const registrar = useRegistrarManutencaoAutonoma(operatorId ?? undefined);

  const modelo = modelos[0] ?? null;
  const itens: ItemChecklistAutonomo[] = useMemo(
    () => (modelo?.items?.length ? modelo.items : ITENS_PADRAO_POR_TECNICA.default),
    [modelo],
  );

  const pendentes = itensObrigatoriosPendentes(itens, respostas);
  const nomeMaquina = machines.find((m) => m.id === machineId)?.name ?? '';

  function trocarMaquina(id: string) {
    setMachineId(id);
    setRespostas({});
    setValores({});
  }

  function limparFormulario() {
    setRespostas({});
    setValores({});
    setNotes('');
    setFotos('');
  }

  async function enviar() {
    if (!machineId) {
      toast.error('Escolha a máquina antes de enviar.');
      return;
    }
    if (pendentes.length > 0) {
      toast.error(`Responda os itens obrigatórios: ${pendentes.slice(0, 3).join(', ')}${pendentes.length > 3 ? '…' : ''}`);
      return;
    }
    const respostasFormatadas: RespostaAutonoma[] = itens.map((item) => ({
      item_id: item.id,
      label: item.label,
      status: respostas[item.id] ?? 'na',
      valor: valores[item.id] ? Number(valores[item.id]) : null,
      unidade: item.unidade ?? null,
    }));
    const temProblema = respostasFormatadas.some((r) => r.status === 'nao_ok');

    try {
      await registrar.mutateAsync({
        machine_id: machineId,
        template_id: modelo?.id ?? null,
        shift,
        responses: respostasFormatadas,
        abnormality_found: temProblema,
        notes: notes.trim() || null,
        photo_urls: fotos
          .split(/[\s,]+/)
          .map((f) => f.trim())
          .filter(Boolean),
      });
      toast.success(
        temProblema
          ? 'Registro salvo com abnormalidade — a manutenção vê a pendência.'
          : 'Manutenção autônoma registrada.',
      );
      limparFormulario();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível gravar o registro.');
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-fade-in">
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5" />
            Checklist do operador
          </CardTitle>
          <CardDescription>
            Rotina que o próprio operador executa na máquina no início do turno.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="autonomous-machine">Máquina</Label>
              <Select value={machineId} onValueChange={trocarMaquina}>
                <SelectTrigger id="autonomous-machine">
                  <SelectValue placeholder="Escolha a máquina" />
                </SelectTrigger>
                <SelectContent>
                  {machines.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.code ? `${m.code} · ${m.name}` : m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="autonomous-shift">Turno</Label>
              <Select value={shift} onValueChange={setShift}>
                <SelectTrigger id="autonomous-shift">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TURNOS.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {!machineId ? (
            <EmptyState
              icon={<ClipboardCheck className="h-8 w-8" />}
              title="Selecione a máquina"
              description="O checklist da manutenção autônoma é definido por máquina."
            />
          ) : carregandoModelos ? (
            <div className="space-y-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : (
            <div className="space-y-3">
              {itens.map((item) => (
                <div key={item.id} className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium">
                      {item.label}
                      {item.obrigatorio !== false && <span className="text-destructive"> *</span>}
                    </span>
                    <Badge variant={respostas[item.id] === 'nao_ok' ? 'destructive' : respostas[item.id] === 'ok' ? 'default' : 'outline'}>
                      {respostas[item.id] === 'ok' ? 'OK' : respostas[item.id] === 'nao_ok' ? 'Anormal' : respostas[item.id] === 'na' ? 'Não se aplica' : 'Pendente'}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={respostas[item.id] === 'ok' ? 'default' : 'outline'}
                      onClick={() => setRespostas((r) => ({ ...r, [item.id]: 'ok' }))}
                    >
                      OK
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={respostas[item.id] === 'nao_ok' ? 'destructive' : 'outline'}
                      onClick={() => setRespostas((r) => ({ ...r, [item.id]: 'nao_ok' }))}
                    >
                      Anormal
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={respostas[item.id] === 'na' ? 'secondary' : 'outline'}
                      onClick={() => setRespostas((r) => ({ ...r, [item.id]: 'na' }))}
                    >
                      N/A
                    </Button>
                    {item.tipo === 'medida' && (
                      <div className="flex items-center gap-1">
                        <Input
                          className="h-8 w-24"
                          type="number"
                          placeholder="valor"
                          value={valores[item.id] ?? ''}
                          onChange={(e) => setValores((v) => ({ ...v, [item.id]: e.target.value }))}
                          aria-label={`Valor medido de ${item.label}`}
                        />
                        <span className="text-xs text-muted-foreground">{item.unidade ?? ''}</span>
                      </div>
                    )}
                  </div>
                  {respostas[item.id] === 'nao_ok' && (
                    <Alert variant="destructive" className="py-2">
                      <AlertTriangle className="h-4 w-4" />
                      <AlertDescription className="text-xs">
                        Item marcado como anormal vira pendência para a manutenção.
                      </AlertDescription>
                    </Alert>
                  )}
                </div>
              ))}

              <div className="space-y-1">
                <Label htmlFor="autonomous-notes">Observações</Label>
                <Textarea
                  id="autonomous-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="O que aconteceu, ação tomada…"
                  rows={2}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="autonomous-photos">Fotos (links separados por vírgula)</Label>
                <Input
                  id="autonomous-photos"
                  value={fotos}
                  onChange={(e) => setFotos(e.target.value)}
                  placeholder="https://…"
                />
              </div>

              <Button onClick={enviar} disabled={registrar.isPending} className="w-full">
                {registrar.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
                Registrar manutenção autônoma
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle>Histórico do operador</CardTitle>
          <CardDescription>
            {nomeMaquina ? `Últimos registros de ${nomeMaquina}` : 'Últimos registros de todas as máquinas'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {carregandoRegistros ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : registros.length === 0 ? (
            <EmptyState
              icon={<CheckCircle className="h-8 w-8" />}
              title="Nenhum registro ainda"
              description="O primeiro checklist enviado aparece aqui."
            />
          ) : (
            <ul className="space-y-2">
              {registros.map((r) => {
                const maquina = machines.find((m) => m.id === r.machine_id);
                return (
                  <li key={r.id} className="rounded-lg border p-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {maquina?.name ?? 'Máquina'} · {r.shift ?? 'sem turno'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(r.completed_at).toLocaleString('pt-BR')}
                      </p>
                      {r.notes && <p className="text-xs mt-1 line-clamp-2">{r.notes}</p>}
                    </div>
                    <Badge variant={r.abnormality_found ? 'destructive' : 'default'}>
                      {r.abnormality_found ? 'Abnormalidade' : 'Concluído'}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default AutonomousMaintenancePanel;