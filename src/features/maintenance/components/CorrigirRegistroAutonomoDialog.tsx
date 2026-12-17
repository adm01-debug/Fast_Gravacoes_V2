import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, MinusCircle, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  useCorrigirRegistroAutonomo,
  useItensDoTemplateAutonomo,
  type RegistroAutonomo,
} from '@/hooks/useManutencaoAutonoma';
import {
  avaliarMedida,
  estadoDaCorrecao,
  notasDaCorrecao,
  resumoRespostas,
  separarNotas,
  validarRespostas,
  type ItemChecklist,
  type RespostaItem,
  type StatusItem,
} from '@/lib/manutencaoAutonoma';

const BOTOES: Array<{ status: StatusItem; rotulo: string; icone: typeof CheckCircle2; classe: string }> = [
  { status: 'ok', rotulo: 'OK', icone: CheckCircle2, classe: 'data-[ativo=true]:bg-success data-[ativo=true]:text-white' },
  { status: 'nao_ok', rotulo: 'Não OK', icone: XCircle, classe: 'data-[ativo=true]:bg-destructive data-[ativo=true]:text-white' },
  { status: 'na', rotulo: 'N/A', icone: MinusCircle, classe: 'data-[ativo=true]:bg-muted-foreground data-[ativo=true]:text-white' },
];

function numeroOuNulo(valor: string): number | null {
  if (valor.trim() === '') return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

/**
 * Correção de um registro de manutenção autônoma já gravado (A.4.62 / g18).
 *
 * Sem isto, item marcado errado ficava errado para sempre: a tela só inseria.
 * Quem corrige é o autor do registro ou a gestão — exatamente quem a policy
 * "Autor ou gestao atualiza registro autonomo" deixa salvar.
 *
 * O modelo do registro é lido aqui (inclusive se já foi desativado) porque é
 * dele que sai a faixa da medida: corrigir "5" para "90 bar" tem de reavaliar o
 * item contra min/max, como o registro original fez — senão a abnormalidade
 * real some ao ser corrigida. Item de medida não tem botão de status: o status
 * vem da faixa, nunca do clique.
 */
export function CorrigirRegistroAutonomoDialog({
  registro,
  aoFechar,
}: {
  registro: RegistroAutonomo;
  aoFechar: () => void;
}) {
  const [respostas, setRespostas] = useState<RespostaItem[]>(registro.responses);
  // A nota da gestão ("Encerrada pela gestão: ...") não é editável aqui: quem
  // corrige o registro não é quem encerrou a ocorrência.
  const [observacoes, setObservacoes] = useState(separarNotas(registro.notes).operador);
  const [mostrarErros, setMostrarErros] = useState(false);
  const corrigir = useCorrigirRegistroAutonomo();
  const {
    data: itens,
    isLoading: carregandoModelo,
    isError: modeloIndisponivel,
  } = useItensDoTemplateAutonomo(registro.template_id);

  const porItem = useMemo(
    () => new Map<string, ItemChecklist>((itens ?? []).map((item) => [item.id, item])),
    [itens],
  );

  // O que vai ao banco: a medida tem o status reavaliado pela faixa do modelo,
  // exatamente como no registro original (`montarRespostas`).
  const respostasFinais = useMemo(
    () =>
      respostas.map((resposta) => {
        const item = porItem.get(resposta.item_id);
        return item?.tipo === 'medida'
          ? { ...resposta, status: avaliarMedida(item, resposta.valor) }
          : resposta;
      }),
    [respostas, porItem],
  );

  // Só os itens que este registro respondeu: modelo alterado depois não pode
  // travar a correção exigindo item que a tela nem mostra.
  const erros = useMemo(() => {
    const doRegistro = (itens ?? []).filter((item) =>
      respostas.some((r) => r.item_id === item.id),
    );
    return validarRespostas(doRegistro, respostasFinais);
  }, [itens, respostas, respostasFinais]);

  const resumo = resumoRespostas(respostasFinais);
  // O mesmo cálculo da gravação, senão o rodapé promete um estado e o banco
  // recebe outro.
  const { abnormality_found } = estadoDaCorrecao(
    registro.responses,
    registro.abnormality_found,
    respostasFinais,
  );

  function responder(itemId: string, status: StatusItem) {
    setRespostas((atual) => atual.map((r) => (r.item_id === itemId ? { ...r, status } : r)));
  }

  function medir(itemId: string, valor: string) {
    setRespostas((atual) =>
      atual.map((r) => (r.item_id === itemId ? { ...r, valor: numeroOuNulo(valor) } : r)),
    );
  }

  function enviar() {
    if (erros.length > 0) {
      setMostrarErros(true);
      return;
    }

    corrigir.mutate(
      {
        id: registro.id,
        responses: respostasFinais,
        notes: notasDaCorrecao(registro.notes, observacoes),
        respostasAnteriores: registro.responses,
        abnormalidadeAnterior: registro.abnormality_found,
      },
      { onSuccess: aoFechar },
    );
  }

  return (
    <Dialog open onOpenChange={(aberto) => { if (!aberto) aoFechar(); }}>
      <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Corrigir registro da rotina</DialogTitle>
          <DialogDescription>
            Ajuste o que foi marcado errado. Se nenhum item ficar “Não OK”, a abnormalidade do
            registro é encerrada; se algum ficar, ela volta para o painel da manutenção.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {respostas.length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Registro sem itens respondidos</AlertTitle>
              <AlertDescription>
                Este registro foi gravado sem respostas por item, então só a observação pode ser
                corrigida aqui.
              </AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-3">
              {respostasFinais.map((resposta) => {
                const item = porItem.get(resposta.item_id);
                // Sem o modelo à mão (modelo apagado, ou ainda carregando) sobra
                // a pista do próprio registro: valor ou unidade gravados.
                const ehMedida = item
                  ? item.tipo === 'medida'
                  : resposta.valor !== null || resposta.unidade !== null;
                const faixaConhecida = item?.tipo === 'medida';
                return (
                  <div key={resposta.item_id} className="rounded-lg border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {resposta.label}
                          {item?.obrigatorio && (
                            <span className="text-destructive" aria-label="obrigatório"> *</span>
                          )}
                        </p>
                        {faixaConhecida && (
                          <p className="text-xs text-muted-foreground">
                            {item.min !== null || item.max !== null
                              ? `Faixa aceita: ${item.min ?? '—'} a ${item.max ?? '—'}${item.unidade ? ` ${item.unidade}` : ''}`
                              : 'Sem faixa definida no modelo'}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {ehMedida && (
                          <>
                            <Input
                              type="number"
                              inputMode="decimal"
                              step="any"
                              className="w-28"
                              aria-label={`Medida de ${resposta.label}`}
                              value={resposta.valor ?? ''}
                              onChange={(e) => medir(resposta.item_id, e.target.value)}
                            />
                            {resposta.unidade && (
                              <span className="text-sm text-muted-foreground">{resposta.unidade}</span>
                            )}
                            {faixaConhecida && resposta.status === 'nao_ok' && (
                              <Badge variant="destructive">fora da faixa</Badge>
                            )}
                            {faixaConhecida && resposta.status === 'ok' && (
                              <Badge variant="outline">na faixa</Badge>
                            )}
                          </>
                        )}

                        {!faixaConhecida && BOTOES.map((botao) => {
                          const Icone = botao.icone;
                          const ativo = resposta.status === botao.status;
                          return (
                            <Button
                              key={botao.status}
                              type="button"
                              variant={ativo ? 'default' : 'outline'}
                              size="sm"
                              data-ativo={ativo}
                              aria-pressed={ativo}
                              aria-label={`${botao.rotulo} — ${resposta.label}`}
                              className={botao.classe}
                              onClick={() => responder(resposta.item_id, botao.status)}
                            >
                              <Icone className="mr-1 h-4 w-4" aria-hidden="true" />
                              {botao.rotulo}
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="obs-correcao">Observações</Label>
            <Textarea
              id="obs-correcao"
              rows={3}
              placeholder="O que mudou em relação ao que foi registrado."
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
            />
          </div>

          {respostas.length > 0 && (!registro.template_id || modeloIndisponivel) && (
            <Alert>
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Modelo do checklist indisponível</AlertTitle>
              <AlertDescription>
                Sem o modelo não dá para conferir a faixa das medidas nem o que era obrigatório:
                o status de cada item fica como você marcar aqui.
              </AlertDescription>
            </Alert>
          )}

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

          {corrigir.isError && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Não foi possível corrigir</AlertTitle>
              <AlertDescription>
                {corrigir.error instanceof Error ? corrigir.error.message : 'Erro desconhecido.'}
              </AlertDescription>
            </Alert>
          )}

          <div className="flex flex-wrap items-center gap-2 text-sm border-t pt-3">
            <Badge variant="outline">{resumo.ok} OK</Badge>
            <Badge variant={resumo.nao_ok > 0 ? 'destructive' : 'outline'}>{resumo.nao_ok} não OK</Badge>
            <Badge variant="outline">{resumo.na} sem resposta</Badge>
            <span className={abnormality_found ? 'text-destructive font-medium' : 'text-muted-foreground'}>
              {abnormality_found ? 'ficará como abnormalidade' : 'ficará como concluído'}
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={aoFechar} disabled={corrigir.isPending}>
            Cancelar
          </Button>
          <Button onClick={enviar} disabled={corrigir.isPending || carregandoModelo}>
            {(corrigir.isPending || carregandoModelo) && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            Salvar correção
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
