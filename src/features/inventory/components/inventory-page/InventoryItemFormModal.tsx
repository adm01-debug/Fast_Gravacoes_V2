import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { InventoryItem, InventoryItemInput } from '@/features/inventory/hooks/useInventory';

// Mesmas categorias do filtro da pagina de estoque.
export const INVENTORY_CATEGORIES = [
  { value: 'ink', label: 'Tintas' },
  { value: 'screen', label: 'Telas' },
  { value: 'solvent', label: 'Solventes' },
  { value: 'consumable', label: 'Consumíveis' },
  { value: 'other', label: 'Outros' },
] as const;

const formSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do material').max(120, 'Nome muito longo'),
  category: z.string().min(1, 'Escolha a categoria'),
  unit: z.string().trim().min(1, 'Informe a unidade (kg, L, un…)').max(20, 'Unidade muito longa'),
  current_stock: z.coerce.number({ error: 'Informe um número' })
    .min(0, 'O estoque não pode ser negativo'),
  min_stock_level: z.coerce.number({ error: 'Informe um número' })
    .min(0, 'O mínimo não pode ser negativo'),
  price_per_unit: z.coerce.number({ error: 'Informe um número' })
    .min(0, 'O preço não pode ser negativo'),
  location: z.string().trim().max(80, 'Local muito longo').optional(),
  specification: z.string().trim().max(500, 'Especificação muito longa').optional(),
});

// `z.coerce.number` recebe string do input e devolve number: o formulario
// precisa dos dois tipos (padrao do repo, ver PackagingRegisterForm).
export type InventoryItemFormInput = z.input<typeof formSchema>;
export type InventoryItemFormData = z.infer<typeof formSchema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Item a editar; ausente = cadastro novo. */
  item?: InventoryItem | null;
  onSubmit: (values: InventoryItemInput) => Promise<unknown>;
  isSaving?: boolean;
}

const EMPTY: InventoryItemFormInput = {
  name: '',
  category: 'consumable',
  unit: '',
  current_stock: 0,
  min_stock_level: 0,
  price_per_unit: 0,
  location: '',
  specification: '',
};

export function InventoryItemFormModal({ open, onOpenChange, item, onSubmit, isSaving }: Props) {
  const isEdit = Boolean(item);
  const form = useForm<InventoryItemFormInput, unknown, InventoryItemFormData>({
    resolver: zodResolver(formSchema),
    defaultValues: EMPTY,
  });

  // O modal e reaproveitado entre itens: sem este reset, abrir o segundo item
  // mostraria os valores do primeiro.
  useEffect(() => {
    if (!open) return;
    form.reset(item
      ? {
          name: item.name,
          category: item.category,
          unit: item.unit,
          current_stock: item.current_stock,
          min_stock_level: item.min_stock_level,
          price_per_unit: item.price_per_unit ?? 0,
          location: item.location ?? '',
          specification: item.specification ?? '',
        }
      : EMPTY);
  }, [open, item, form]);

  const handleSubmit = async (values: InventoryItemFormData) => {
    await onSubmit({
      name: values.name,
      category: values.category,
      unit: values.unit,
      current_stock: values.current_stock,
      min_stock_level: values.min_stock_level,
      price_per_unit: values.price_per_unit,
      location: values.location?.trim() ? values.location.trim() : null,
      specification: values.specification?.trim() ? values.specification.trim() : null,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Editar material' : 'Novo material'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Corrija os dados do material. O histórico de movimentações não é alterado.'
              : 'Cadastre um material para que ele apareça no estoque e nas movimentações.'}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome</FormLabel>
                  <FormControl>
                    <Input placeholder="Tinta plastisol branca" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoria</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Escolha" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {INVENTORY_CATEGORIES.map((c) => (
                          <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="unit"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Unidade</FormLabel>
                    <FormControl>
                      <Input placeholder="kg, L, un" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="current_stock"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Estoque atual</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" step="any" {...field} value={String(field.value ?? '')} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="min_stock_level"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Mínimo</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" step="any" {...field} value={String(field.value ?? '')} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="price_per_unit"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Preço unitário (R$)</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" step="any" {...field} value={String(field.value ?? '')} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="location"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Local (opcional)</FormLabel>
                  <FormControl>
                    <Input placeholder="Prateleira A3" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="specification"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Especificação (opcional)</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="Fornecedor, validade, observações" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? 'Salvando…' : isEdit ? 'Salvar alterações' : 'Cadastrar material'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
