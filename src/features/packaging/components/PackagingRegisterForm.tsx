import { useEffect, useId } from "react";
import { useForm } from 'react-hook-form';
import { Monitor } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSoundFeedback } from '../hooks/useSoundFeedback';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { packagingRegisterFormSchema, type PackagingRegisterForm, type PackagingRegisterFormInput } from '../types/packaging.schema';
import { useFormDraft } from '@/hooks/useFormDraft';

interface Props {
  received: number;
  defaultPackageTypes?: string[];
  onScaleWeight?: () => Promise<number>;
  onSubmit: (values: PackagingRegisterForm) => Promise<void> | void;
  submitting?: boolean;
}

const DEFAULT_TYPES = ['caixa', 'saco', 'envelope', 'pallet'];

export function PackagingRegisterForm({ received, defaultPackageTypes, onSubmit, submitting, onScaleWeight }: Props) {
  const campoUid = useId();
  const { playSound } = useSoundFeedback();
  // A lista oficial vem de packaging_settings.package_types; DEFAULT_TYPES so
  // cobre o banco sem a linha de configuracao (ou com a lista vazia).
  const tiposDeEmbalagem = defaultPackageTypes?.length ? defaultPackageTypes : DEFAULT_TYPES;
  // A.18.122: a pesagem e feita com a balanca na mao; se a tela fechar antes de
  // registrar, o que ja foi digitado volta no proximo aparelho do mesmo usuario.
  const { draft, clearDraft, watchForDraft } = useFormDraft<PackagingRegisterFormInput>({ formId: 'packaging-register' });
  const form = useForm<PackagingRegisterFormInput, unknown, PackagingRegisterForm>({
    resolver: zodResolver(packagingRegisterFormSchema),
    defaultValues: {
      package_type: tiposDeEmbalagem.includes(draft?.values.package_type as string)
        ? (draft?.values.package_type as string)
        : tiposDeEmbalagem[0],
      packages_count: draft?.values.packages_count ?? 1,
      total_weight_kg: draft?.values.total_weight_kg ?? undefined,
      // O total aprovado vem do job aberto, nao do rascunho: reaproveitar o
      // numero de outra OS aprovava quantidade errada.
      approved_quantity: received,
      notes: draft?.values.notes ?? '',
    },
  });

  useEffect(() => {
    const desligar = watchForDraft(form.watch);
    return desligar;
  }, [watchForDraft, form.watch]);
  // A lista do banco pode chegar depois do primeiro render: se o tipo escolhido
  // nao estiver mais nela, volta para o primeiro da lista.
  useEffect(() => {
    if (!tiposDeEmbalagem.includes(form.getValues('package_type'))) {
      form.setValue('package_type', tiposDeEmbalagem[0]);
    }
  }, [tiposDeEmbalagem, form]);

  return (
    <form 
      onSubmit={form.handleSubmit(async (v) => {
        try {
          await onSubmit(v);
          clearDraft();
          playSound('success');
        } catch (e) {
          playSound('error');
          throw e;
        }
      })} 
      className="space-y-4"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor={`${campoUid}-1`}>Tipo de embalagem</Label>
          <Select
            value={form.watch('package_type')} /* eslint-disable-line react-hooks/incompatible-library -- RHF watch() nao memoizavel por design */
            onValueChange={(v) => form.setValue('package_type', v)}
          >
            <SelectTrigger id={`${campoUid}-1`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {tiposDeEmbalagem.map(t => (
                <SelectItem key={t} value={t}>{t}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="packages_count">Nº de pacotes</Label>
          <Input id="packages_count" type="number" min={1} {...form.register('packages_count')} />
          {form.formState.errors.packages_count && (
            <p className="text-xs text-destructive mt-1">{form.formState.errors.packages_count.message}</p>
          )}
        </div>
        <div>
          <Label htmlFor="total_weight_kg">Peso total (kg)</Label>
          <div className="flex gap-2">
            <Input id="total_weight_kg" type="number" step="0.01" min={0} {...form.register('total_weight_kg')} className="flex-1" />
            {onScaleWeight && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                title="Ler balança"
                onClick={async () => {
                  const weight = await onScaleWeight();
                  form.setValue('total_weight_kg', weight);
                }}
              >
                <Monitor className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
        <div>
          <Label htmlFor="approved_quantity">Peças aprovadas (recebidas: {received})</Label>
          <Input id="approved_quantity" type="number" min={0} max={received} {...form.register('approved_quantity')} />
        </div>
      </div>
      <div>
        <Label htmlFor="pack-notes">Observações</Label>
        <Textarea id="pack-notes" rows={3} {...form.register('notes')} />
      </div>
      <Button type="submit" disabled={submitting} className="w-full">
        {submitting ? 'Salvando…' : 'Salvar embalagem'}
      </Button>
    </form>
  );
}
