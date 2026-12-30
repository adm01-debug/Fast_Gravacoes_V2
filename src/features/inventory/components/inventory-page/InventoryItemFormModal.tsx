import { useEffect, useCallback, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useAuth } from '@/features/auth';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  INVENTORY_CATEGORIES,
  inventoryItemFormSchema,
  type InventoryItemFormData,
  type InventoryItemFormInput,
} from '../../types/inventory.schema';
import type { InventoryItem } from '../../hooks/useInventory';
import { useDirtyForm } from '@/contexts/DirtyFormContext';

interface InventoryItemFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: InventoryItemFormData) => Promise<unknown>;
  isSubmitting?: boolean;
  /** Item a corrigir; ausente = cadastro novo (etapa 281). */
  item?: InventoryItem | null;
}

const VALORES_INICIAIS: InventoryItemFormInput = {
  name: '',
  category: 'ink',
  unit: '',
  min_stock_level: 0,
  price_per_unit: 0,
  location: '',
  specification: '',
};

/**
 * Cadastro de item do catalogo de estoque (etapa 280).
 *
 * Nao pede saldo: `current_stock` e mantido pelas movimentacoes
 * (`inventory_movements` + gatilho `update_inventory_stock`). O item nasce com
 * saldo zero e sobe na primeira entrada registrada.
 */
export function InventoryItemFormModal({
  open,
  onOpenChange,
  onSubmit,
  isSubmitting = false,
  item = null,
}: InventoryItemFormModalProps) {
  const emEdicao = Boolean(item);
  const { user } = useAuth();
  // A.18.122: no cadastro novo, o que foi digitado volta se a aba fechar. Na
  // edicao o guard de campos sujos ja cobre a saida acidental, entao o
  // rascunho fica desligado para nao misturar itens.
  const { draft, saveDraft, clearDraft } = useFormDraft<InventoryItemFormInput>({
    formId: 'inventory-item',
    userId: user?.id,
  });
  const form = useForm<InventoryItemFormInput, unknown, InventoryItemFormData>({
    resolver: zodResolver(inventoryItemFormSchema),
    defaultValues: emEdicao
      ? VALORES_INICIAIS
      : { ...VALORES_INICIAIS, ...(draft?.values ?? {}) },
  });

  // Depois de enviar, o reset do formulario nao pode recriar o rascunho vazio.
  const enviado = useRef(false);

  // Grava a cada alteracao (menos na edicao, onde o dado ja esta no banco).
  useEffect(() => {
    if (emEdicao || enviado.current) return;
    // eslint-disable-next-line react-hooks/incompatible-library -- assinatura de watch() do RHF, nao e' biblioteca externa no sentido da regra
    const subscription = form.watch((values) => {
      // O campo numerico vazio chega como NaN e JSON.stringify o transforma em
      // null: na volta, o input receberia null e o formulario quebraria.
      const seguro = Object.fromEntries(
        Object.entries(values).map(([campo, valor]) => [campo, Number.isNaN(valor) ? '' : valor]),
      ) as InventoryItemFormInput;
      // Comparar com os valores iniciais evita que `0` (estoque minimo, preco)
      // e a categoria padrao contem como conteudo digitado.
      const preenchido = Object.entries(seguro).some(
        ([campo, valor]) =>
          String(valor ?? '') !== String((VALORES_INICIAIS as Record<string, unknown>)[campo] ?? ''),
      );
      if (preenchido) saveDraft(seguro, () => false);
      else clearDraft();
    });
    return () => subscription.unsubscribe();
  }, [form, saveDraft, clearDraft, emEdicao]);

  // O modal e um so para cadastro e edicao: sem este reset, abrir o segundo
  // item mostraria os dados do primeiro. Na primeira abertura o formulario ja
  // nasceu com o rascunho, entao o mount nao pode resetar (A.18.122).
  const jaAbriu = useRef(false);
  useEffect(() => {
    if (!open) {
      jaAbriu.current = false;
      return;
    }
    if (!jaAbriu.current && !emEdicao) {
      jaAbriu.current = true;
      return;
    }
    form.reset(item
      ? {
          name: item.name,
          category: item.category as InventoryItemFormInput['category'],
          unit: item.unit,
          min_stock_level: item.min_stock_level,
          price_per_unit: item.price_per_unit ?? 0,
          location: item.location ?? '',
          specification: item.specification ?? '',
        }
      : VALORES_INICIAIS);
  }, [open, item, form, emEdicao]);

  // A.18.43: item de estoque preenchido pela metade era descartado ao sair.
  const sujo = form.formState.isDirty;
  const descartar = useCallback(() => {
    form.reset(item
      ? {
          name: item.name,
          category: item.category as InventoryItemFormInput['category'],
          unit: item.unit,
          min_stock_level: item.min_stock_level,
          price_per_unit: item.price_per_unit ?? 0,
          location: item.location ?? '',
          specification: item.specification ?? '',
        }
      : VALORES_INICIAIS);
    // Descartar tambem tem de apagar o rascunho: sem isso o conteudo volta
    // na proxima abertura e o descarte nao aconteceu de fato.
    clearDraft();
  }, [form, item, clearDraft]);
  useDirtyForm(open && sujo, descartar);

  // A.18.123: o aviso de rascunho restaurado oferece "Descartar" (limpa o
  // rascunho e volta os campos ao inicio) — antes a saida era limpar campo a campo.
  const rascunhoAvisado = useRef(false);
  useEffect(() => {
    if (!open || emEdicao || !draft || rascunhoAvisado.current) return;
    rascunhoAvisado.current = true;
    toast.info('Rascunho restaurado — continue de onde parou.', {
      action: { label: 'Descartar', onClick: descartar },
    });
  }, [open, emEdicao, draft, descartar]);

  const enviar = async (data: InventoryItemFormData) => {
    enviado.current = true;
    clearDraft();
    try {
      await onSubmit(data);
    } catch (erro) {
      // Falhou o cadastro: o rascunho volta a valer para o usuario nao perder
      // o que digitou.
      enviado.current = false;
      throw erro;
    }
    form.reset(VALORES_INICIAIS);
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(proximo) => {
        if (!proximo && !enviado.current) form.reset(VALORES_INICIAIS);
        onOpenChange(proximo);
      }}
    >
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{emEdicao ? 'Editar item de estoque' : 'Novo item de estoque'}</DialogTitle>
          <DialogDescription>
            {emEdicao
              ? 'O saldo não muda aqui: ele vem das movimentações registradas.'
              : 'O saldo não é informado aqui: começa em zero e sobe pelas movimentações de entrada.'}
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
                    <Input placeholder="Ex.: Tinta plastisol branca" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoria</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger aria-label="Categoria">
                          <SelectValue placeholder="Escolha" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {INVENTORY_CATEGORIES.map((categoria) => (
                          <SelectItem key={categoria.value} value={categoria.value}>
                            {categoria.label}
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="min_stock_level"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Estoque mínimo</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={Number.isNaN(field.value) ? '' : field.value}
                        onChange={(event) => field.onChange(event.target.valueAsNumber)}
                      />
                    </FormControl>
                    <FormDescription>Abaixo disso o item entra na lista de reposição.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="price_per_unit"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Preço por unidade (R$)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={Number.isNaN(field.value) ? '' : field.value}
                        onChange={(event) => field.onChange(event.target.valueAsNumber)}
                      />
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
                    <Input placeholder="Ex.: Prateleira A3" {...field} />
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
                    <Textarea rows={3} placeholder="Marca, diluição, validade…" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting
                  ? (emEdicao ? 'Salvando…' : 'Cadastrando…')
                  : (emEdicao ? 'Salvar alterações' : 'Cadastrar item')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
