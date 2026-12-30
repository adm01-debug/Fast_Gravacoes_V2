import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Loader2, MinusCircle, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  useChecklistsAutonomos,
  useMaquinasAtivas,
  useRegistrarManutencaoAutonoma,
} from '@/hooks/useManutencaoAutonoma';
import {
  montarRespostas,
  resumoRespostas,
  statusDoRegistro,
  validarRespostas,
  type StatusItem,
} from '@/lib/manutencaoAutonoma';
import { cn } from '@/lib/utils';

type Preenchimento = Record<string, { status?: StatusItem; valor?: string }>;

const TURNOS = [
  { valor: 'manha', rotulo: 'Manhã' },
  { valor: 'tarde', rotulo: 'Tarde' },
  { valor: 'noite', rotulo: 'Noite' },
] as const;

const BOTOES: Array<{ status: StatusItem; rotulo: string; icone: typeof CheckCircle2; classe: string }> = [
  { status: 'ok', rotulo: 'OK', icone: CheckCircle2, classe: 'data-[ativo=true]:bg-success data-[ativo=true]:text-white' },
  { status: 'nao_ok', rotulo: 'Não OK', icone: XCircle, classe: 'data-[ativo=true]:bg-destructive data-[ativo=true]:text-white' },
  { status: 'na', rotulo: 'N/A', icone: MinusCircle, classe: 'data-[ativo=true]:bg-muted-foreground data-[ativo=true]:text-white' },
];

/**
 * Checklist de manutenção autônoma do operador (A.4.62 / g18).
 *
 * As tabelas e a RPC existem em produção desde 20261207170000 e nenhuma tela
 * as alcançava: este é o formulário que faltava. As regras (o que vale como
 * abnormalidade, o que impede o envio) ficam em `@/lib/manutencaoAutonoma`,
 * testadas lá — aqui só a interação.
 */
export function AutonomousChecklistForm() {
  const [machineEscolhida, setMachineEscolhida] = useState<string>('');
  const [modeloEscolhido, setModeloEscolhido] = useState<string>('');
  const [turno, setTurno] = useState<string>('');
  const [preenchimento, setPreenchimento] = useState<Preenchimento>({});
  const [observacoes, setObservacoes] = useState('');
  const [mostrarErros, setMostrarErros] = useState(false);

  const { data: maquinas, isLoading: carregandoMaquinas } = useMaquinasAtivas();

  // Operador com uma única máquina (ou uma única máquina ativa na fábrica) não
  // deve ter de escolher nada: o valor é derivado, não um setState em efeito.
  const machineId = machineEscolhida || ((maquinas ?? []).length === 1 ? (maquinas ?? [])[0].id : '');

  const { data: modelos, isLoading: carregandoModelos } = useChecklistsAutonomos(machineId || null);
  const registrar = useRegistrarManutencaoAutonoma();

  // Mesma ideia para o checklist: máquina com um único modelo ativo já abre
  // respondido pela metade em vez de exigir um clique sem alternativa.
  const templateId = modeloEscolhido || ((modelos ?? []).length === 1 ? (modelos ?? [])[0].id : '');

  const modelo = useMemo(
    () => (modelos ?? []).find((m) => m.id === templateId) ?? null,
    [modelos, templateId],
  );

  const respostas = useMemo(
    () => (modelo ? montarRespostas(modelo.itens, preenchimento) : []),
    [modelo, preenchimento],
  );

  const erros = useMemo(
    () => (modelo ? validarRespostas(modelo.itens, respostas) : []),
    [modelo, respostas],
  );

  // Turno: o do modelo manda, salvo escolha explícita na tela.
  const turnoEfetivo = turno || modelo?.shift || '';

  const resumo = resumoRespostas(respostas);
  const { abnormality_found } = statusDoRegistro(respostas);

  function trocarMaquina(id: string) {
    setMachineEscolhida(id);
    setModeloEscolhido('');
    setPreenchimento({});
    setMostrarErros(false);
  }

  function trocarModelo(id: string) {
    setModeloEscolhido(id);
    setPreenchimento({});
    setMostrarErros(false);
    const escolhido = (modelos ?? []).find((m) => m.id === id);
    if (escolhido?.shift) setTurno(escolhido.shift);
  }

  function responder(itemId: string, status: StatusItem) {
    setPreenchimento((atual) => ({ ...atual, [itemId]: { ...atual[itemId], status } }));
  }

  function medir(itemId: string, valor: string) {
    setPreenchimento((atual) => ({ ...atual, [itemId]: { ...atual[itemId], valor } }));
  }

  function enviar() {
    if (!modelo || !machineId) return;
    if (erros.length > 0) {
      setMostrarErros(true);
      return;
    }

    registrar.mutate(
      {
        machine_id: machineId,
        template_id: modelo.id,
        shift: turnoEfetivo || null,
        responses: respostas,
        notes: observacoes.trim() === '' ? null : observacoes.trim(),
      },
      {
        onSuccess: () => {
          setPreenchimento({});
          setObservacoes('');
          setMostrarErros(false);
        },
      },
    );
  }

  return (
    <Card className="glass-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-primary" aria-hidden="true" />
          Registrar rotina do operador
        </CardTitle>
        <CardDescription>
          A rotina que você faz na máquina antes ou depois do turno: limpeza, nível de óleo,
          pressão, ruído. Um item “Não OK” abre uma abnormalidade para a manutenção tratar.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="maquina-autonoma">Máquina</Label>
            {carregandoMaquinas ? (
              <Skeleton className="h-10 w-full" />
            ) : (
              <Select value={machineId} onValueChange={trocarMaquina}>
                <SelectTrigger id="maquina-autonoma">
                  <SelectValue placeholder="Escolha a máquina" />
                </SelectTrigger>
                <SelectContent>
                  {(maquinas ?? []).map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.code ? `${m.code} — ${m.name}` : m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="modelo-autonomo">Checklist</Label>
            <Select value={templateId} onValueChange={trocarModelo} disabled={!machineId || carregandoModelos}>
              <SelectTrigger id="modelo-autonomo">
                <SelectValue placeholder={machineId ? 'Escolha o checklist' : 'Escolha a máquina primeiro'} />
              </SelectTrigger>
              <SelectContent>
                {(modelos ?? []).map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.shift ? `${m.name} (${m.shift})` : m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="turno-autonomo">Turno</Label>
            <Select value={turnoEfetivo} onValueChange={setTurno}>
              <SelectTrigger id="turno-autonomo">
                <SelectValue placeholder="Opcional" />
              </SelectTrigger>
              <SelectContent>
                {TURNOS.map((t) => (
                  <SelectItem key={t.valor} value={t.valor}>{t.rotulo}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {machineId && !carregandoModelos && (modelos ?? []).length === 0 && (
          <EmptyState
            icon={<ClipboardCheck className="h-8 w-8" aria-hidden="true" />}
            title="Nenhum checklist cadastrado para esta máquina"
            description="A coordenação cadastra o checklist desta máquina nesta mesma tela, em “Modelos de checklist”. Até existir um modelo ativo, não há rotina a registrar aqui."
          />
        )}

        {modelo && modelo.itens.length === 0 && (
          <Alert>
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <AlertTitle>Checklist sem itens</AlertTitle>
            <AlertDescription>
              O modelo “{modelo.name}” está ativo mas não tem itens preenchidos, então não há
              o que responder. Avise a coordenação.
            </AlertDescription>
          </Alert>
        )}

        {modelo && modelo.itens.length > 0 && (
          <>
            <div className="space-y-3">
              {modelo.itens.map((item) => {
                const resposta = respostas.find((r) => r.item_id === item.id);
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'rounded-lg border p-3 transition-colors',
                      resposta?.status === 'nao_ok' && 'border-destructive/60 bg-destructive/5',
                      resposta?.status === 'ok' && 'border-success/50',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {item.label}
                          {item.obrigatorio && <span className="text-destructive" aria-label="obrigatório"> *</span>}
                        </p>
                        {item.tipo === 'medida' && (
                          <p className="text-xs text-muted-foreground">
                            {item.min !== null || item.max !== null
                              ? `Faixa aceita: ${item.min ?? '—'} a ${item.max ?? '—'}${item.unidade ? ` ${item.unidade}` : ''}`
                              : 'Sem faixa definida no modelo'}
                          </p>
                        )}
                      </div>

                      {item.tipo === 'medida' ? (
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            inputMode="decimal"
                            step="any"
                            className="w-28"
                            aria-label={`Medida de ${item.label}`}
                            value={preenchimento[item.id]?.valor ?? ''}
                            onChange={(e) => medir(item.id, e.target.value)}
                          />
                          {item.unidade && <span className="text-sm text-muted-foreground">{item.unidade}</span>}
                          {resposta?.status === 'nao_ok' && (
                            <Badge variant="destructive">fora da faixa</Badge>
                          )}
                          {resposta?.status === 'ok' && <Badge variant="outline">na faixa</Badge>}
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          {BOTOES.map((botao) => {
                            const Icone = botao.icone;
                            const ativo = resposta?.status === botao.status;
                            return (
                              <Button
                                key={botao.status}
                                type="button"
                                variant={ativo ? 'default' : 'outline'}
                                size="sm"
                                data-ativo={ativo}
                                aria-pressed={ativo}
                                className={botao.classe}
                                onClick={() => responder(item.id, botao.status)}
                              >
                                <Icone className="mr-1 h-4 w-4" aria-hidden="true" />
                                {botao.rotulo}
                              </Button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-2">
              <Label htmlFor="obs-autonoma">Observações</Label>
              <Textarea
                id="obs-autonoma"
                rows={3}
                placeholder="O que você viu que o checklist não pergunta (ruído novo, vazamento, folga)."
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
              />
            </div>

            {mostrarErros && erros.length > 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <AlertTitle>Faltam respostas obrigatórias</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc pl-5">
                    {erros.map((erro) => <li key={erro}>{erro}</li>)}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant="outline">{resumo.ok} OK</Badge>
                <Badge variant={resumo.nao_ok > 0 ? 'destructive' : 'outline'}>{resumo.nao_ok} não OK</Badge>
                <Badge variant="outline">{resumo.na} sem resposta</Badge>
                {abnormality_found && (
                  <span className="text-destructive font-medium">
                    será registrado como abnormalidade
                  </span>
                )}
              </div>

              <Button onClick={enviar} disabled={registrar.isPending}>
                {registrar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Registrar rotina
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
