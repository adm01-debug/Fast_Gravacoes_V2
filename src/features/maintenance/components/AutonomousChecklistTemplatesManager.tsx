import { useMemo, useState } from 'react';
import { AlertTriangle, ClipboardList, Loader2, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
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
  useAlternarModeloChecklist,
  useMaquinasAtivas,
  useModelosChecklistGestao,
  useSalvarModeloChecklist,
  type ModeloChecklistGestao,
} from '@/hooks/useManutencaoAutonoma';
import {
  montarItensDoModelo,
  rascunhoDoItem,
  validarModelo,
  type RascunhoItem,
} from '@/lib/manutencaoAutonoma';
import { useRBAC } from '@/features/auth/hooks/useRBAC';

/**
 * Cadastro dos modelos de checklist da manutenção autônoma (A.4.62 / g18).
 *
 * A migration 20261207170000 declara o modelo como ato humano ("o gestor
 * define; o operador só lê") e criou as policies de INSERT e UPDATE para
 * coordenador, gestor e admin — mas nenhuma tela escrevia na tabela, então
 * nenhuma máquina tinha modelo e o operador via sempre "nenhum checklist
 * cadastrado". Esta é a porta de entrada que faltava.
 *
 * As regras (identificador do item, faixa invertida, item sem rótulo) ficam em
 * `@/lib/manutencaoAutonoma`, testadas lá; aqui só a interação.
 */

/** Radix Select não aceita valor vazio: este é o "sem turno definido" da coluna. */
const TURNO_QUALQUER = 'qualquer';

const TURNOS = [
  { valor: TURNO_QUALQUER, rotulo: 'Qualquer turno' },
  { valor: 'manha', rotulo: 'Manhã' },
  { valor: 'tarde', rotulo: 'Tarde' },
  { valor: 'noite', rotulo: 'Noite' },
] as const;

const ITEM_EM_BRANCO: RascunhoItem = {
  id: '',
  label: '',
  obrigatorio: true,
  tipo: 'ok_nao_ok',
  unidade: '',
  min: '',
  max: '',
};

export function AutonomousChecklistTemplatesManager() {
  // As policies "Gestores criam/atualizam modelos de checklist autonomo" exigem
  // coordenador, gestor ou admin: para o operador esta tela não existe.
  const { isCoordinator, isManager, isAdmin } = useRBAC();
  const podeGerenciar = isCoordinator || isManager || isAdmin;

  const [machineEscolhida, setMachineEscolhida] = useState('');
  const [emEdicao, setEmEdicao] = useState<ModeloChecklistGestao | null>(null);
  const [formAberto, setFormAberto] = useState(false);
  const [nome, setNome] = useState('');
  const [turno, setTurno] = useState<string>(TURNO_QUALQUER);
  const [ativo, setAtivo] = useState(true);
  const [rascunhos, setRascunhos] = useState<RascunhoItem[]>([ITEM_EM_BRANCO]);
  const [mostrarErros, setMostrarErros] = useState(false);

  const { data: maquinas, isLoading: carregandoMaquinas } = useMaquinasAtivas();

  // Fábrica com uma única máquina ativa não deve exigir escolha nenhuma.
  const machineId = machineEscolhida || ((maquinas ?? []).length === 1 ? (maquinas ?? [])[0].id : '');

  const {
    data: modelos,
    isLoading: carregandoModelos,
    isError: erroModelos,
    error: erroDetalhe,
    refetch,
  } = useModelosChecklistGestao(machineId || null);

  const salvar = useSalvarModeloChecklist();
  const alternar = useAlternarModeloChecklist();

  const erros = useMemo(() => validarModelo(nome, rascunhos), [nome, rascunhos]);

  function abrirNovo() {
    setEmEdicao(null);
    setNome('');
    setTurno(TURNO_QUALQUER);
    setAtivo(true);
    setRascunhos([ITEM_EM_BRANCO]);
    setMostrarErros(false);
    setFormAberto(true);
  }

  function abrirEdicao(modelo: ModeloChecklistGestao) {
    setEmEdicao(modelo);
    setNome(modelo.name);
    setTurno(modelo.shift || TURNO_QUALQUER);
    setAtivo(modelo.is_active);
    setRascunhos(modelo.itens.length > 0 ? modelo.itens.map(rascunhoDoItem) : [ITEM_EM_BRANCO]);
    setMostrarErros(false);
    setFormAberto(true);
  }

  function alterarItem(indice: number, campos: Partial<RascunhoItem>) {
    setRascunhos((atual) => atual.map((item, i) => (i === indice ? { ...item, ...campos } : item)));
  }

  function removerItem(indice: number) {
    setRascunhos((atual) => (atual.length === 1 ? [ITEM_EM_BRANCO] : atual.filter((_, i) => i !== indice)));
  }

  function enviar() {
    if (!machineId) return;
    if (erros.length > 0) {
      setMostrarErros(true);
      return;
    }

    salvar.mutate(
      {
        id: emEdicao?.id ?? null,
        machine_id: machineId,
        name: nome,
        shift: turno === TURNO_QUALQUER ? null : turno,
        is_active: ativo,
        itens: montarItensDoModelo(rascunhos),
      },
      { onSuccess: () => setFormAberto(false) },
    );
  }

  if (!podeGerenciar) return null;

  return (
    <Card className="glass-card">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-primary" aria-hidden="true" />
              Modelos de checklist
            </CardTitle>
            <CardDescription>
              O que o operador responde na máquina. Sem um modelo ativo, não há rotina a registrar.
            </CardDescription>
          </div>
          <Button onClick={abrirNovo} disabled={!machineId}>
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Novo modelo
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="max-w-sm space-y-2">
          <Label htmlFor="maquina-modelos">Máquina</Label>
          {carregandoMaquinas ? (
            <Skeleton className="h-10 w-full" />
          ) : (
            <Select value={machineId} onValueChange={setMachineEscolhida}>
              <SelectTrigger id="maquina-modelos" aria-label="Máquina do modelo">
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

        {!machineId && !carregandoMaquinas && (
          <EmptyState
            icon={<ClipboardList className="h-8 w-8" aria-hidden="true" />}
            title="Escolha a máquina"
            description="O checklist da manutenção autônoma é definido máquina a máquina."
          />
        )}

        {machineId && carregandoModelos && (
          <div className="space-y-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        )}

        {machineId && erroModelos && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <AlertTitle>Não foi possível carregar os modelos</AlertTitle>
            <AlertDescription className="space-y-2">
              <p>{erroDetalhe instanceof Error ? erroDetalhe.message : 'Tente novamente em instantes.'}</p>
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                Tentar de novo
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {machineId && !carregandoModelos && !erroModelos && (modelos ?? []).length === 0 && (
          <EmptyState
            icon={<ClipboardList className="h-8 w-8" aria-hidden="true" />}
            title="Nenhum modelo cadastrado para esta máquina"
            description="Crie o primeiro modelo para que o operador tenha o que responder no início do turno."
          />
        )}

        {machineId && !carregandoModelos && !erroModelos && (modelos ?? []).length > 0 && (
          <ul className="divide-y">
            {(modelos ?? []).map((modelo) => (
              <li key={modelo.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{modelo.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {modelo.itens.length} {modelo.itens.length === 1 ? 'item' : 'itens'}
                    {modelo.shift ? ` · turno ${modelo.shift}` : ' · qualquer turno'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={modelo.is_active ? 'default' : 'outline'}>
                    {modelo.is_active ? 'Ativo' : 'Inativo'}
                  </Badge>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Editar modelo ${modelo.name}`}
                    onClick={() => abrirEdicao(modelo)}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={alternar.isPending}
                    aria-label={`${modelo.is_active ? 'Desativar' : 'Ativar'} modelo ${modelo.name}`}
                    onClick={() => alternar.mutate({ id: modelo.id, is_active: !modelo.is_active })}
                  >
                    <Power className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <Dialog open={formAberto} onOpenChange={setFormAberto}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{emEdicao ? 'Editar modelo de checklist' : 'Novo modelo de checklist'}</DialogTitle>
            <DialogDescription>
              Cada item vira uma pergunta na tela do operador. “Medida” pede um número e a faixa
              aceita; fora dela o registro já entra como abnormalidade.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="nome-modelo">Nome do modelo</Label>
                <Input
                  id="nome-modelo"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Início de turno"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="turno-modelo">Turno</Label>
                <Select value={turno} onValueChange={setTurno}>
                  <SelectTrigger id="turno-modelo" aria-label="Turno do modelo">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TURNOS.map((t) => (
                      <SelectItem key={t.valor} value={t.valor}>{t.rotulo}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="ativo-modelo"
                checked={ativo}
                onCheckedChange={(valor) => setAtivo(valor === true)}
              />
              <Label htmlFor="ativo-modelo">Modelo ativo (o operador vê este checklist)</Label>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium">Itens do checklist</p>
              {rascunhos.map((item, indice) => (
                <div key={indice} className="space-y-3 rounded-lg border p-3">
                  <div className="flex items-start gap-2">
                    <Input
                      aria-label={`Descrição do item ${indice + 1}`}
                      value={item.label}
                      onChange={(e) => alterarItem(indice, { label: e.target.value })}
                      placeholder="Nível de óleo dentro da marca"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Remover item ${indice + 1}`}
                      onClick={() => removerItem(indice)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <Select
                      value={item.tipo}
                      onValueChange={(valor) =>
                        alterarItem(indice, { tipo: valor === 'medida' ? 'medida' : 'ok_nao_ok' })
                      }
                    >
                      <SelectTrigger className="w-44" aria-label={`Tipo do item ${indice + 1}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ok_nao_ok">OK / Não OK</SelectItem>
                        <SelectItem value="medida">Medida</SelectItem>
                      </SelectContent>
                    </Select>

                    <div className="flex items-center gap-2">
                      <Checkbox
                        id={`obrigatorio-${indice}`}
                        checked={item.obrigatorio}
                        onCheckedChange={(valor) => alterarItem(indice, { obrigatorio: valor === true })}
                      />
                      <Label htmlFor={`obrigatorio-${indice}`}>Obrigatório</Label>
                    </div>

                    {item.tipo === 'medida' && (
                      <>
                        <Input
                          className="w-24"
                          aria-label={`Unidade do item ${indice + 1}`}
                          value={item.unidade}
                          onChange={(e) => alterarItem(indice, { unidade: e.target.value })}
                          placeholder="bar"
                        />
                        <Input
                          className="w-24"
                          type="number"
                          step="any"
                          aria-label={`Mínimo do item ${indice + 1}`}
                          value={item.min}
                          onChange={(e) => alterarItem(indice, { min: e.target.value })}
                          placeholder="mín."
                        />
                        <Input
                          className="w-24"
                          type="number"
                          step="any"
                          aria-label={`Máximo do item ${indice + 1}`}
                          value={item.max}
                          onChange={(e) => alterarItem(indice, { max: e.target.value })}
                          placeholder="máx."
                        />
                      </>
                    )}
                  </div>
                </div>
              ))}

              <Button variant="outline" size="sm" onClick={() => setRascunhos((a) => [...a, ITEM_EM_BRANCO])}>
                <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                Adicionar item
              </Button>
            </div>

            {mostrarErros && erros.length > 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <AlertTitle>Falta preencher o modelo</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc pl-5">
                    {erros.map((erro) => <li key={erro}>{erro}</li>)}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={enviar} disabled={salvar.isPending}>
              {salvar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {emEdicao ? 'Salvar alterações' : 'Criar modelo'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
