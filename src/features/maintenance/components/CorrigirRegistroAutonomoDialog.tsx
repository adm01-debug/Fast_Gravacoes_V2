import { useState } from 'react';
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
import { useCorrigirRegistroAutonomo, type RegistroAutonomo } from '@/hooks/useManutencaoAutonoma';
import { resumoRespostas, statusDoRegistro, type RespostaItem, type StatusItem } from '@/lib/manutencaoAutonoma';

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
 * A faixa do modelo (min/max) não está à mão na correção — o modelo pode ter
 * mudado ou sido desativado desde o registro —, então aqui o status de cada
 * item é declarado por quem corrige, e o valor medido é gravado junto. O
 * status do registro inteiro continua saindo de `statusDoRegistro`.
 */
export function CorrigirRegistroAutonomoDialog({
  registro,
  aoFechar,
}: {
  registro: RegistroAutonomo;
  aoFechar: () => void;
}) {
  const [respostas, setRespostas] = useState<RespostaItem[]>(registro.responses);
  const [observacoes, setObservacoes] = useState(registro.notes ?? '');
  const corrigir = useCorrigirRegistroAutonomo();

  const resumo = resumoRespostas(respostas);
  const { abnormality_found } = statusDoRegistro(respostas);

  function responder(itemId: string, status: StatusItem) {
    setRespostas((atual) => atual.map((r) => (r.item_id === itemId ? { ...r, status } : r)));
  }

  function medir(itemId: string, valor: string) {
    setRespostas((atual) =>
      atual.map((r) => (r.item_id === itemId ? { ...r, valor: numeroOuNulo(valor) } : r)),
    );
  }

  function enviar() {
    corrigir.mutate(
      {
        id: registro.id,
        responses: respostas,
        notes: observacoes.trim() === '' ? null : observacoes.trim(),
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
              {respostas.map((resposta) => {
                const ehMedida = resposta.valor !== null || resposta.unidade !== null;
                return (
                  <div key={resposta.item_id} className="rounded-lg border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="font-medium min-w-0">{resposta.label}</p>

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
                          </>
                        )}

                        {BOTOES.map((botao) => {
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
          <Button onClick={enviar} disabled={corrigir.isPending}>
            {corrigir.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            Salvar correção
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
