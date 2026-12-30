import { useState, useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Plus, Layers, Pencil, Trash2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { ProductionLot, useTraceabilityMutations, useProductionLots, type LotComponent } from '@/features/inventory';
import { supabase } from '@/integrations/supabase/client';
import { SELECT_SEM_OPCAO } from "@/lib/selectSentinels";
import { useAuth } from '@/features/auth';

const FORM_VAZIO = {
  component_name: '', quantity_used: 0, unit: 'un',
  component_lot_id: '', supplier: '', batch_number: '', notes: '',
  id_origem_fornecedor: '', material_id: '',
};

interface LotComponentsTabProps {
  lot: ProductionLot;
  components: LotComponent[] | undefined;
}

export function LotComponentsTab({ lot, components }: LotComponentsTabProps) {
  const campoUid = useId();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<LotComponent | null>(null);
  const [excluindo, setExcluindo] = useState<LotComponent | null>(null);
  const [newComponent, setNewComponent] = useState(FORM_VAZIO);
  const { data: allLots } = useProductionLots();
  const { addComponent, updateComponent, deleteComponent } = useTraceabilityMutations();
  const { role } = useAuth();
  // Policy ALL de lot_components: coordinator ou manager. Sem o papel, corrigir
  // ou excluir volta 204 sem linha - esconde a acao em vez de dar erro no clique.
  const podeCorrigir = role === 'coordinator' || role === 'manager';

  const fecharForm = () => {
    setShowAdd(false);
    setEditing(null);
    setNewComponent(FORM_VAZIO);
  };

  // A.5.17: o fornecedor de insumo nao se digita aqui. A fonte e o Singu V2,
  // onde a mesma empresa e cliente/fornecedor/transportadora por papeis.
  // Digitar o nome a mao criava duas verdades sobre o mesmo fornecedor.
  const fornecedores = useQuery({
    queryKey: ['cadastros-espelho', 'fornecedores'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('buscar_cadastro_espelho', {
        p_origem: 'singu_empresas',
        p_termo: null,
        p_limite: 100,
      });
      if (error) throw error;
      return (data ?? []).filter((r) => r.papeis.includes('fornecedor'));
    },
    staleTime: 5 * 60_000,
  });

  // A.6.27: sem material_id o componente nao entra em nenhuma leitura de
  // consumo por insumo — o campo existia no banco (FK para `materials`) e no
  // hook, mas nenhuma tela o preenchia.
  const { data: materiais } = useQuery({
    queryKey: ['materials'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('materials')
        .select('id, name')
        .order('name');
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 10 * 60_000,
  });

  const escolherMaterial = (valor: string) => {
    const id = valor === 'nenhum' ? '' : valor;
    const escolhido = (materiais ?? []).find((m) => m.id === id);
    setNewComponent((p) => ({
      ...p,
      material_id: id,
      // Nomear o componente pelo material evita "Tinta" aqui e "Tinta Azul"
      // la, mas so sobrescreve quando o campo esta vazio ou veio de outro
      // material — o que o operador digitou a mao continua valendo.
      component_name:
        !p.component_name || (materiais ?? []).some((m) => m.name === p.component_name)
          ? (escolhido?.name ?? p.component_name)
          : p.component_name,
    }));
  };

  const escolherFornecedor = (valor: string) => {
    const id = valor === 'nenhum' ? '' : valor;
    const escolhido = (fornecedores.data ?? []).find((r) => r.id === id);
    setNewComponent((p) => ({
      ...p,
      id_origem_fornecedor: id,
      supplier: escolhido?.nome ?? '',
    }));
  };

  const handleAdd = () => {
    addComponent.mutate({
      lot_id: lot.id, component_name: newComponent.component_name,
      quantity_used: newComponent.quantity_used, unit: newComponent.unit,
      component_lot_id: newComponent.component_lot_id || undefined,
      supplier: newComponent.supplier || undefined,
      id_origem_fornecedor: newComponent.id_origem_fornecedor || undefined,
      material_id: newComponent.material_id || undefined,
      batch_number: newComponent.batch_number || undefined,
      notes: newComponent.notes || undefined
    }, {
      onSuccess: fecharForm
    });
  };

  const handleUpdate = () => {
    if (!editing) return;
    updateComponent.mutate({
      id: editing.id, lot_id: lot.id, component_name: newComponent.component_name,
      quantity_used: newComponent.quantity_used, unit: newComponent.unit,
      component_lot_id: newComponent.component_lot_id || null,
      supplier: newComponent.supplier || null,
      id_origem_fornecedor: newComponent.id_origem_fornecedor || null,
      batch_number: newComponent.batch_number || null,
      notes: newComponent.notes || null
    }, {
      onSuccess: fecharForm
    });
  };

  const abrirEdicao = (comp: LotComponent) => {
    setEditing(comp);
    setShowAdd(false);
    setNewComponent({
      component_name: comp.component_name,
      quantity_used: comp.quantity_used,
      unit: comp.unit || 'un',
      component_lot_id: comp.component_lot_id || '',
      supplier: comp.supplier || '',
      batch_number: comp.batch_number || '',
      notes: comp.notes || '',
      id_origem_fornecedor: comp.id_origem_fornecedor || '',
      material_id: comp.material_id || ''
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h4 className="font-medium">Componentes Utilizados</h4>
        <Button size="sm" onClick={() => { setEditing(null); setNewComponent(FORM_VAZIO); setShowAdd(true); }}><Plus className="h-4 w-4 mr-1" />Adicionar</Button>
      </div>
      {(showAdd || editing) && (
        <Card>
          <CardContent className="pt-4 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="component-material">Material de estoque</Label>
                <Select value={newComponent.material_id || 'nenhum'} onValueChange={escolherMaterial} disabled={!!editing}>
                  <SelectTrigger id="component-material" aria-label="Material de estoque">
                    <SelectValue placeholder="Selecione o material" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nenhum">Não ligar ao estoque</SelectItem>
                    {(materiais ?? []).map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Liga este componente ao insumo do estoque para o consumo por material.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${campoUid}-1`}>Nome do Componente *</Label>
                <Input id={`${campoUid}-1`} value={newComponent.component_name} onChange={(e) => setNewComponent(p => ({ ...p, component_name: e.target.value }))} placeholder="Ex: Tinta Azul" />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${campoUid}-2`}>Lote do Componente</Label>
                <Select value={newComponent.component_lot_id || SELECT_SEM_OPCAO} onValueChange={(v) => setNewComponent(p => ({ ...p, component_lot_id: v === SELECT_SEM_OPCAO ? '' : v }))}>
                  <SelectTrigger id={`${campoUid}-2`}><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={SELECT_SEM_OPCAO}>Nenhum</SelectItem>
                    {allLots?.filter(l => l.id !== lot.id).map(l => (<SelectItem key={l.id} value={l.id}>{l.lot_number} - {l.product_name}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2"><Label htmlFor={`${campoUid}-3`}>Quantidade *</Label><Input id={`${campoUid}-3`} type="number" value={newComponent.quantity_used} onChange={(e) => setNewComponent(p => ({ ...p, quantity_used: parseFloat(e.target.value) || 0 }))} /></div>
              <div className="space-y-2"><Label htmlFor={`${campoUid}-4`}>Unidade</Label><Input id={`${campoUid}-4`} value={newComponent.unit} onChange={(e) => setNewComponent(p => ({ ...p, unit: e.target.value }))} placeholder="un, kg, L" /></div>
              <div className="space-y-2">
                <Label htmlFor={`${campoUid}-5`}>Fornecedor no Singu</Label>
                <Select value={newComponent.id_origem_fornecedor || 'nenhum'} onValueChange={escolherFornecedor}>
                  <SelectTrigger id={`${campoUid}-5`} aria-label="Fornecedor cadastrado no Singu"><SelectValue placeholder="Escolha a empresa" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nenhum">Não informar</SelectItem>
                    {(fornecedores.data ?? []).map((r) => (
                      <SelectItem key={r.id} value={r.id}>{r.nome ?? r.documento ?? r.id}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {fornecedores.isError
                    ? 'Não foi possível carregar a lista do Singu. Ajuste a sincronização antes de registrar o componente.'
                    : 'O nome vem do cadastro do Singu V2 — não se digita aqui.'}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={fecharForm}>Cancelar</Button>
              {editing ? (
                <Button onClick={handleUpdate} disabled={updateComponent.isPending}>{updateComponent.isPending ? 'Salvando...' : 'Salvar'}</Button>
              ) : (
                <Button onClick={handleAdd} disabled={addComponent.isPending}>Adicionar</Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}
      {components && components.length > 0 ? (
        <Table caption="Componentes do lote">
          <TableHeader><TableRow><TableHead>Componente</TableHead><TableHead>Lote</TableHead><TableHead>Quantidade</TableHead><TableHead>Fornecedor</TableHead><TableHead>Data</TableHead>{podeCorrigir && <TableHead className="text-right">Ações</TableHead>}</TableRow></TableHeader>
          <TableBody>
            {components.map((comp) => (
              <TableRow key={comp.id}><TableCell>{comp.component_name}{comp.material_id ? <span className="ml-1 text-[10px] text-muted-foreground">#{comp.material_id.slice(0, 8)}</span> : null}</TableCell><TableCell className="font-mono text-sm">{comp.batch_number || '-'}</TableCell><TableCell>{comp.quantity_used} {comp.unit}</TableCell><TableCell>{comp.supplier || '-'}</TableCell><TableCell>{format(new Date(comp.created_at), 'dd/MM HH:mm')}</TableCell>{podeCorrigir && (
                <TableCell className="text-right whitespace-nowrap">
                  <Button variant="ghost" size="icon" aria-label={`Editar ${comp.component_name}`} onClick={() => abrirEdicao(comp)}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Excluir ${comp.component_name}`} onClick={() => setExcluindo(comp)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </TableCell>
              )}</TableRow>
            ))}
          </TableBody>
        </Table>
      ) : !showAdd && !editing && (
        <div className="text-center py-8 text-muted-foreground"><Layers className="h-8 w-8 mx-auto mb-2 opacity-50" /><p>Nenhum componente registrado</p></div>
      )}
      <AlertDialog open={!!excluindo} onOpenChange={(aberto) => { if (!aberto) setExcluindo(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir componente</AlertDialogTitle>
            <AlertDialogDescription>
              Excluir &quot;{excluindo?.component_name}&quot; da composição do lote {lot.lot_number}? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (!excluindo) return;
                deleteComponent.mutate({ id: excluindo.id, lot_id: lot.id });
                setExcluindo(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
