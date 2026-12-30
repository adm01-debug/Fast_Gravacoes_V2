import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ListChecks, Pencil, Plus, Power } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Form, FormControl, FormField, FormItem, FormLabel, FormMessage,
} from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useRBAC } from '@/features/auth';
import type { ABCActivity } from '@/hooks/useABCCosts';
import type { ABCActivityInput } from '@/hooks/abc/useABCActivityMutations';

/**
 * Direcionadores que o calculo de custo sabe tratar
 * (`useABCMutations.ts:53-69`). `cost_driver` e texto livre no banco, mas um
 * valor fora desta lista cai no `default` do switch e cobra quantidade 1.
 */
const COST_DRIVERS = [
  { value: 'machine_hours', label: 'Hora Máquina' },
  { value: 'setup_count', label: 'Setups' },
  { value: 'quantity', label: 'Quantidade' },
  { value: 'labor_hours', label: 'Hora Trabalho' },
] as const;

const SEM_TECNICA = 'none';

const activityFormSchema = z.object({
  name: z.string().trim().min(2, 'Dê um nome com pelo menos 2 letras').max(120, 'No máximo 120 caracteres'),
  cost_driver: z.enum(['machine_hours', 'setup_count', 'quantity', 'labor_hours'], {
    error: 'Escolha o direcionador de custo',
  }),
  technique_id: z.string(),
  description: z.string().trim().max(500, 'No máximo 500 caracteres'),
});

type ActivityFormData = z.output<typeof activityFormSchema>;

const VALORES_INICIAIS: ActivityFormData = {
  name: '',
  cost_driver: 'machine_hours',
  technique_id: SEM_TECNICA,
  description: '',
};

interface TecnicaOpcao {
  id: string;
  name: string;
}

interface ABCActivitiesCardProps {
  activities: ABCActivity[];
  techniques: TecnicaOpcao[];
  onCreate: (input: ABCActivityInput) => void;
  onUpdate: (input: ABCActivityInput & { id: string }) => void;
  onDeactivate: (id: string) => void;
  isSaving?: boolean;
}

function paraInput(data: ActivityFormData): ABCActivityInput {
  return {
    name: data.name,
    cost_driver: data.cost_driver,
    technique_id: data.technique_id === SEM_TECNICA ? null : data.technique_id,
    description: data.description ? data.description : null,
  };
}

export function ABCActivitiesCard({
  activities,
  techniques,
  onCreate,
  onUpdate,
  onDeactivate,
  isSaving = false,
}: ABCActivitiesCardProps) {
  // A policy de escrita exige o papel coordenador e nao herda de admin
  // (app_private.has_role e estrita), por isso o gate olha o papel exato em vez
  // de `isCoordinator`, que no AuthProvider tambem e true para admin.
  const { role } = useRBAC();
  const canManage = role === 'coordinator';

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ABCActivity | null>(null);
  const [deactivating, setDeactivating] = useState<ABCActivity | null>(null);

  const form = useForm<ActivityFormData>({
    resolver: zodResolver(activityFormSchema),
    defaultValues: VALORES_INICIAIS,
  });

  // Um formulario atende cadastro e edicao: sem o reset, abrir a segunda
  // atividade mostraria os dados da primeira.
  useEffect(() => {
    if (!formOpen) return;
    form.reset(editing
      ? {
          name: editing.name,
          cost_driver: (COST_DRIVERS.find(d => d.value === editing.cost_driver)?.value
            ?? 'machine_hours') as ActivityFormData['cost_driver'],
          technique_id: editing.technique_id ?? SEM_TECNICA,
          description: editing.description ?? '',
        }
      : VALORES_INICIAIS);
  }, [formOpen, editing, form]);

  const abrirCadastro = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const abrirEdicao = (activity: ABCActivity) => {
    setEditing(activity);
    setFormOpen(true);
  };

  const enviar = (data: ActivityFormData) => {
    if (editing) {
      onUpdate({ id: editing.id, ...paraInput(data) });
    } else {
      onCreate(paraInput(data));
    }
    setFormOpen(false);
  };

  return (
    <Card className="card-glass">
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-title">
              <ListChecks className="h-5 w-5 text-primary" />
              Atividades de Custeio
            </CardTitle>
            <CardDescription>
              Cada etapa de produção que é cobrada no custo por pedido.
            </CardDescription>
          </div>
          {canManage && (
            <Button size="sm" onClick={abrirCadastro}>
              <Plus className="h-4 w-4 mr-1" />
              Nova atividade
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {!canManage && (
          <p className="text-sm text-muted-foreground">
            Somente o papel de coordenador pode cadastrar, editar ou desativar atividades.
          </p>
        )}

        {activities.length === 0 ? (
          <p className="text-sm text-muted-foreground italic">
            Nenhuma atividade cadastrada: sem atividade, nenhum custo é alocado aos pedidos.
          </p>
        ) : (
          activities.map((activity) => {
            const technique = techniques.find(t => t.id === activity.technique_id);
            return (
              <div
                key={activity.id}
                className="p-4 rounded-lg border border-border/50 bg-card/50 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-medium">{activity.name}</h4>
                    {activity.description && (
                      <p className="text-sm text-muted-foreground">{activity.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="text-xs">
                      {COST_DRIVERS.find(d => d.value === activity.cost_driver)?.label || activity.cost_driver}
                    </Badge>
                    {technique && <Badge variant="outline" className="text-xs">{technique.name}</Badge>}
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => abrirEdicao(activity)}>
                      <Pencil className="h-4 w-4 mr-1" />
                      Editar
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setDeactivating(activity)}>
                      <Power className="h-4 w-4 mr-1 text-destructive" />
                      Desativar
                    </Button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </CardContent>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar atividade' : 'Nova atividade de custeio'}</DialogTitle>
            <DialogDescription>
              O direcionador define o que é medido no pedido. A taxa em reais é configurada no cartão
              "Taxas por Atividade".
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(enviar)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nome</FormLabel>
                    <FormControl>
                      <Input placeholder="Ex.: Gravação a laser" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="cost_driver"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Direcionador de custo</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Escolha o direcionador" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {COST_DRIVERS.map(driver => (
                          <SelectItem key={driver.value} value={driver.value}>
                            {driver.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="technique_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Técnica (opcional)</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Todas as técnicas" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={SEM_TECNICA}>Todas as técnicas</SelectItem>
                        {techniques.map(technique => (
                          <SelectItem key={technique.id} value={technique.id}>
                            {technique.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descrição (opcional)</FormLabel>
                    <FormControl>
                      <Textarea rows={3} placeholder="O que esta etapa faz" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving ? 'Salvando...' : 'Salvar'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deactivating !== null} onOpenChange={(open) => !open && setDeactivating(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desativar atividade?</AlertDialogTitle>
            <AlertDialogDescription>
              {deactivating?.name} deixa de entrar em novos cálculos de custo. O custo já apurado
              continua no histórico, e a atividade pode ser cadastrada de novo depois.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deactivating) onDeactivate(deactivating.id);
                setDeactivating(null);
              }}
            >
              Desativar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
