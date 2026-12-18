import { useState } from 'react';
import { Activity, DollarSign, Edit2, Plus, Save, Settings2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ABCActivity, ABCCostPool } from '@/hooks/useABCCosts';
import type { ABCActivityInput, ABCCostPoolInput } from '@/hooks/useABCCosts';

/**
 * Cadastro de atividade e de pool de custo. Sem esta tela as duas tabelas so
 * podiam ser alimentadas por SQL, e o custeio ABC inteiro dependia de alguem
 * mexer no banco.
 */
interface ABCCatalogManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activities: ABCActivity[];
  costPools: ABCCostPool[];
  techniques: { id: string; name: string }[];
  /** Policy das duas tabelas libera escrita so para coordenacao. */
  canManage: boolean;
  isSaving: boolean;
  onCreateActivity: (input: ABCActivityInput) => void;
  onUpdateActivity: (input: ABCActivityInput & { id: string }) => void;
  onDeactivateActivity: (id: string) => void;
  onCreateCostPool: (input: ABCCostPoolInput) => void;
  onUpdateCostPool: (input: ABCCostPoolInput & { id: string }) => void;
  onDeactivateCostPool: (id: string) => void;
}

// Os unicos direcionadores que calculateJobCost sabe converter em quantidade;
// qualquer outro valor cai no default e lanca quantidade 1 silenciosamente.
const costDriverLabels: Record<string, string> = {
  machine_hours: 'Hora Máquina',
  setup_count: 'Setups',
  quantity: 'Quantidade',
  labor_hours: 'Hora Trabalho',
};

// Mesmos tipos exibidos por ABCCostPoolsCard.
const poolTypeLabels: Record<string, string> = {
  direct_labor: 'Mão de Obra',
  machine: 'Máquina',
  overhead: 'Overhead',
  material: 'Material',
  setup: 'Setup',
};

const SEM_TECNICA = 'none';

const atividadeVazia = { id: null as string | null, name: '', description: '', cost_driver: '', technique_id: SEM_TECNICA };
const poolVazio = { id: null as string | null, name: '', description: '', pool_type: '', monthly_budget: '' };

type Desativacao = { tipo: 'atividade' | 'pool'; id: string; nome: string };

export function ABCCatalogManagerDialog({
  open,
  onOpenChange,
  activities,
  costPools,
  techniques,
  canManage,
  isSaving,
  onCreateActivity,
  onUpdateActivity,
  onDeactivateActivity,
  onCreateCostPool,
  onUpdateCostPool,
  onDeactivateCostPool,
}: ABCCatalogManagerDialogProps) {
  const [atividade, setAtividade] = useState(atividadeVazia);
  const [pool, setPool] = useState(poolVazio);
  const [desativacao, setDesativacao] = useState<Desativacao | null>(null);

  const atividadeValida = atividade.name.trim().length > 0 && atividade.cost_driver.length > 0;
  const poolValido = pool.name.trim().length > 0 && pool.pool_type.length > 0;

  const salvarAtividade = () => {
    if (!atividadeValida) return;
    const dados: ABCActivityInput = {
      name: atividade.name.trim(),
      description: atividade.description.trim() || null,
      cost_driver: atividade.cost_driver,
      technique_id: atividade.technique_id === SEM_TECNICA ? null : atividade.technique_id,
    };
    if (atividade.id) {
      onUpdateActivity({ ...dados, id: atividade.id });
    } else {
      onCreateActivity(dados);
    }
    setAtividade(atividadeVazia);
  };

  const salvarPool = () => {
    if (!poolValido) return;
    const dados: ABCCostPoolInput = {
      name: pool.name.trim(),
      description: pool.description.trim() || null,
      pool_type: pool.pool_type,
      monthly_budget: parseFloat(pool.monthly_budget) || 0,
    };
    if (pool.id) {
      onUpdateCostPool({ ...dados, id: pool.id });
    } else {
      onCreateCostPool(dados);
    }
    setPool(poolVazio);
  };

  const confirmarDesativacao = () => {
    if (!desativacao) return;
    if (desativacao.tipo === 'atividade') {
      onDeactivateActivity(desativacao.id);
    } else {
      onDeactivateCostPool(desativacao.id);
    }
    setDesativacao(null);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[720px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="h-5 w-5 text-primary" />
              Catálogo do custeio ABC
            </DialogTitle>
            <DialogDescription>
              Atividades e pools de custo são a base do rateio: sem cadastro aqui, as taxas e os
              custos por job não têm onde ser lançados.
            </DialogDescription>
          </DialogHeader>

          {!canManage && (
            <p className="text-sm text-muted-foreground rounded-lg border border-border/50 bg-muted/40 p-3">
              Somente a coordenação pode alterar o catálogo. Você está vendo os cadastros em modo leitura.
            </p>
          )}

          <Tabs defaultValue="atividades" className="space-y-4">
            <TabsList className="bg-muted/50">
              <TabsTrigger value="atividades">Atividades</TabsTrigger>
              <TabsTrigger value="pools">Pools de custo</TabsTrigger>
            </TabsList>

            <TabsContent value="atividades" className="space-y-4">
              {canManage && (
                <div className="space-y-3 rounded-lg border border-border/50 p-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="abc-atividade-nome">Nome</Label>
                      <Input
                        id="abc-atividade-nome"
                        value={atividade.name}
                        onChange={(e) => setAtividade((prev) => ({ ...prev, name: e.target.value }))}
                        placeholder="Ex.: Gravação a laser"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="abc-atividade-driver">Direcionador de custo</Label>
                      <Select
                        value={atividade.cost_driver}
                        onValueChange={(v) => setAtividade((prev) => ({ ...prev, cost_driver: v }))}
                      >
                        <SelectTrigger id="abc-atividade-driver">
                          <SelectValue placeholder="Selecione o direcionador" />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(costDriverLabels).map(([valor, rotulo]) => (
                            <SelectItem key={valor} value={valor}>
                              {rotulo}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="abc-atividade-descricao">Descrição</Label>
                      <Input
                        id="abc-atividade-descricao"
                        value={atividade.description}
                        onChange={(e) => setAtividade((prev) => ({ ...prev, description: e.target.value }))}
                        placeholder="Opcional"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="abc-atividade-tecnica">Técnica</Label>
                      <Select
                        value={atividade.technique_id}
                        onValueChange={(v) => setAtividade((prev) => ({ ...prev, technique_id: v }))}
                      >
                        <SelectTrigger id="abc-atividade-tecnica">
                          <SelectValue placeholder="Todas as técnicas" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={SEM_TECNICA}>Todas as técnicas</SelectItem>
                          {techniques.map((tecnica) => (
                            <SelectItem key={tecnica.id} value={tecnica.id}>
                              {tecnica.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <LoadingButton onClick={salvarAtividade} disabled={!atividadeValida || isSaving}>
                      {atividade.id ? <Save className="h-4 w-4 mr-1" /> : <Plus className="h-4 w-4 mr-1" />}
                      {isSaving ? 'Salvando…' : atividade.id ? 'Salvar atividade' : 'Adicionar atividade'}
                    </LoadingButton>
                    {atividade.id && (
                      <LoadingButton variant="ghost" onClick={() => setAtividade(atividadeVazia)}>
                        <X className="h-4 w-4 mr-1" />
                        Cancelar
                      </LoadingButton>
                    )}
                  </div>
                </div>
              )}

              {activities.length === 0 ? (
                <p className="text-sm text-muted-foreground italic">
                  Nenhuma atividade cadastrada. Sem atividade o custeio ABC não aloca nada.
                </p>
              ) : (
                <div className="space-y-2">
                  {activities.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-2 p-3 rounded-lg border border-border/50 bg-card/50"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Activity className="h-4 w-4 text-primary shrink-0" />
                          <span className="font-medium text-sm truncate">{item.name}</span>
                          <Badge variant="secondary" className="text-xs">
                            {costDriverLabels[item.cost_driver] || item.cost_driver}
                          </Badge>
                        </div>
                        {item.description && (
                          <p className="text-xs text-muted-foreground mt-1">{item.description}</p>
                        )}
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <LoadingButton
                            size="sm"
                            variant="ghost"
                            isLoading={isSaving}
                            onClick={() =>
                              setAtividade({
                                id: item.id,
                                name: item.name,
                                description: item.description || '',
                                cost_driver: item.cost_driver,
                                technique_id: item.technique_id || SEM_TECNICA,
                              })
                            }
                          >
                            <Edit2 className="h-4 w-4 mr-1" />
                            Editar
                          </LoadingButton>
                          <LoadingButton
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            isLoading={isSaving}
                            onClick={() => setDesativacao({ tipo: 'atividade', id: item.id, nome: item.name })}
                          >
                            Desativar
                          </LoadingButton>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="pools" className="space-y-4">
              {canManage && (
                <div className="space-y-3 rounded-lg border border-border/50 p-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="abc-pool-nome">Nome</Label>
                      <Input
                        id="abc-pool-nome"
                        value={pool.name}
                        onChange={(e) => setPool((prev) => ({ ...prev, name: e.target.value }))}
                        placeholder="Ex.: Mão de obra direta"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="abc-pool-tipo">Tipo</Label>
                      <Select
                        value={pool.pool_type}
                        onValueChange={(v) => setPool((prev) => ({ ...prev, pool_type: v }))}
                      >
                        <SelectTrigger id="abc-pool-tipo">
                          <SelectValue placeholder="Selecione o tipo" />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(poolTypeLabels).map(([valor, rotulo]) => (
                            <SelectItem key={valor} value={valor}>
                              {rotulo}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="abc-pool-descricao">Descrição</Label>
                      <Input
                        id="abc-pool-descricao"
                        value={pool.description}
                        onChange={(e) => setPool((prev) => ({ ...prev, description: e.target.value }))}
                        placeholder="Opcional"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="abc-pool-orcamento">Orçamento mensal (R$)</Label>
                      <Input
                        id="abc-pool-orcamento"
                        type="number"
                        step="0.01"
                        value={pool.monthly_budget}
                        onChange={(e) => setPool((prev) => ({ ...prev, monthly_budget: e.target.value }))}
                        placeholder="0,00"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <LoadingButton onClick={salvarPool} disabled={!poolValido || isSaving}>
                      {pool.id ? <Save className="h-4 w-4 mr-1" /> : <Plus className="h-4 w-4 mr-1" />}
                      {isSaving ? 'Salvando…' : pool.id ? 'Salvar pool' : 'Adicionar pool'}
                    </LoadingButton>
                    {pool.id && (
                      <LoadingButton variant="ghost" onClick={() => setPool(poolVazio)}>
                        <X className="h-4 w-4 mr-1" />
                        Cancelar
                      </LoadingButton>
                    )}
                  </div>
                </div>
              )}

              {costPools.length === 0 ? (
                <p className="text-sm text-muted-foreground italic">
                  Nenhum pool de custo cadastrado. Sem pool não há orçamento para ratear.
                </p>
              ) : (
                <div className="space-y-2">
                  {costPools.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-2 p-3 rounded-lg border border-border/50 bg-card/50"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <DollarSign className="h-4 w-4 text-primary shrink-0" />
                          <span className="font-medium text-sm truncate">{item.name}</span>
                          <Badge variant="secondary" className="text-xs">
                            {poolTypeLabels[item.pool_type] || item.pool_type}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {Number(item.monthly_budget).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                          {item.description ? ` · ${item.description}` : ''}
                        </p>
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <LoadingButton
                            size="sm"
                            variant="ghost"
                            isLoading={isSaving}
                            onClick={() =>
                              setPool({
                                id: item.id,
                                name: item.name,
                                description: item.description || '',
                                pool_type: item.pool_type,
                                monthly_budget: String(item.monthly_budget),
                              })
                            }
                          >
                            <Edit2 className="h-4 w-4 mr-1" />
                            Editar
                          </LoadingButton>
                          <LoadingButton
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            isLoading={isSaving}
                            onClick={() => setDesativacao({ tipo: 'pool', id: item.id, nome: item.name })}
                          >
                            Desativar
                          </LoadingButton>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!desativacao} onOpenChange={(aberto) => !aberto && setDesativacao(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {desativacao?.tipo === 'atividade' ? 'Desativar atividade' : 'Desativar pool de custo'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {desativacao?.nome} sai do custeio e deixa de aparecer nas telas de taxa e de custo. O
              histórico já apurado continua no banco; para voltar a usar, cadastre novamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSaving}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarDesativacao} disabled={isSaving}>
              {isSaving ? 'Desativando…' : 'Confirmar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
