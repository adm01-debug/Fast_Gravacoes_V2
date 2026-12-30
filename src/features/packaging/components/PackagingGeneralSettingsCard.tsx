import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { Settings as SettingsIcon, Save as SaveIcon, X as XIcon, Plus as PlusIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useRBAC } from '@/features/auth';
import { usePackagingSettings, usePackagingSettingsMutation, type PackagingSettings } from '../hooks/usePackagingSettings';
import { DEFECT_TYPE_LABELS } from '../types/packaging.schema';

const TIPOS_DE_DEFEITO = Object.entries(DEFECT_TYPE_LABELS);

// O erro do PostgREST nao e' instancia de Error: so tem `message`.
function mensagemDoErro(erro: unknown, padrao: string): string {
  if (erro instanceof Error) return erro.message;
  if (typeof erro === 'object' && erro !== null && 'message' in erro) {
    return String((erro as { message: unknown }).message);
  }
  return padrao;
}

interface FormState {
  id?: string;
  sla_triage_hours: number;
  sla_packaging_hours: number;
  sla_total_hours: number;
  warning_threshold_pct: number;
  package_types: string[];
  defect_reasons: string[];
}

function formDeSettings(settings: PackagingSettings): FormState {
  return {
    id: settings.id || undefined,
    sla_triage_hours: Number(settings.sla_triage_hours),
    sla_packaging_hours: Number(settings.sla_packaging_hours),
    sla_total_hours: Number(settings.sla_total_hours),
    warning_threshold_pct: Number(settings.warning_threshold_pct),
    package_types: [...settings.package_types],
    // Sem linha no banco, defect_reasons chega vazio do default do codigo:
    // comeca com todos os motivos, como o default da coluna.
    defect_reasons: settings.defect_reasons.length
      ? [...settings.defect_reasons]
      : TIPOS_DE_DEFEITO.map(([chave]) => chave),
  };
}

export function PackagingGeneralSettingsCard() {
  const { data: settings, isLoading, isError, error, refetch } = usePackagingSettings();
  const salvar = usePackagingSettingsMutation();
  const { isCoordinator, isManager, isAdmin } = useRBAC();
  // Policy `Staff manage settings` em packaging_settings: coordinator, manager e
  // admin escrevem; app_private.has_role compara o papel exato, sem hierarquia.
  const canManage = isCoordinator || isManager || isAdmin;

  const [form, setForm] = useState<FormState | null>(null);
  const [origem, setOrigem] = useState<PackagingSettings | null>(null);
  const [novoTipo, setNovoTipo] = useState('');

  // Semeia o formulario quando a regra chega (ou muda) no cache, ajustando o
  // estado durante a renderizacao em vez de num efeito.
  if (settings && settings !== origem) {
    setOrigem(settings);
    setForm(formDeSettings(settings));
  }

  const adicionarTipo = () => {
    const tipo = novoTipo.trim().toLowerCase();
    if (!tipo || !form) return;
    if (form.package_types.includes(tipo)) {
      toast.error('Esse tipo de embalagem já está na lista.');
      return;
    }
    setForm({ ...form, package_types: [...form.package_types, tipo] });
    setNovoTipo('');
  };

  const removerTipo = (tipo: string) => {
    setForm((f) => (f ? { ...f, package_types: f.package_types.filter((t) => t !== tipo) } : f));
  };

  const alternarMotivo = (chave: string, marcado: boolean) => {
    setForm((f) => {
      if (!f) return f;
      return {
        ...f,
        defect_reasons: marcado
          ? [...f.defect_reasons, chave]
          : f.defect_reasons.filter((m) => m !== chave),
      };
    });
  };

  const handleSave = () => {
    if (!form) return;
    if (form.sla_triage_hours <= 0 || form.sla_packaging_hours <= 0 || form.sla_total_hours <= 0) {
      toast.error('Os prazos devem ser maiores que zero.');
      return;
    }
    if (form.warning_threshold_pct < 10 || form.warning_threshold_pct > 99) {
      toast.error('O alerta amarelo deve ficar entre 10% e 99%.');
      return;
    }
    if (form.package_types.length === 0) {
      toast.error('Deixe pelo menos um tipo de embalagem na lista.');
      return;
    }
    if (form.defect_reasons.length === 0) {
      toast.error('Deixe pelo menos um motivo de defeito na lista.');
      return;
    }
    salvar.mutate(
      {
        id: form.id,
        package_types: form.package_types,
        defect_reasons: form.defect_reasons,
        sla_triage_hours: form.sla_triage_hours,
        sla_packaging_hours: form.sla_packaging_hours,
        sla_total_hours: form.sla_total_hours,
        warning_threshold_pct: form.warning_threshold_pct,
      },
      {
        onSuccess: () => toast.success('Regra geral de embalagem salva.'),
        onError: (err: unknown) => toast.error(mensagemDoErro(err, 'Erro ao salvar a regra geral.')),
      },
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <SettingsIcon className="w-4 h-4" />
          Regra geral de embalagem
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : isError ? (
          <div className="space-y-2 rounded-md border border-destructive/40 p-3">
            <p className="text-sm text-destructive">
              Erro ao carregar a regra geral: {mensagemDoErro(error, 'falha desconhecida')}
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : !form ? (
          <p className="text-sm text-muted-foreground">Regra geral indisponível.</p>
        ) : (
          <>
            {!form.id && (
              <p className="text-sm text-muted-foreground">
                Nenhuma regra geral salva ainda: o sistema está usando os valores padrão abaixo. Salvar
                grava a primeira versão.
              </p>
            )}

            <div className="grid gap-3 md:grid-cols-4">
              <div>
                <Label htmlFor="cfg-triage">Triagem (h)</Label>
                <Input
                  id="cfg-triage"
                  type="number"
                  min={0.1}
                  step={0.5}
                  value={form.sla_triage_hours}
                  disabled={!canManage}
                  onChange={(e) => setForm((f) => (f ? { ...f, sla_triage_hours: Number(e.target.value) } : f))}
                />
              </div>
              <div>
                <Label htmlFor="cfg-pack">Embalagem (h)</Label>
                <Input
                  id="cfg-pack"
                  type="number"
                  min={0.1}
                  step={0.5}
                  value={form.sla_packaging_hours}
                  disabled={!canManage}
                  onChange={(e) => setForm((f) => (f ? { ...f, sla_packaging_hours: Number(e.target.value) } : f))}
                />
              </div>
              <div>
                <Label htmlFor="cfg-total">Total (h)</Label>
                <Input
                  id="cfg-total"
                  type="number"
                  min={0.1}
                  step={1}
                  value={form.sla_total_hours}
                  disabled={!canManage}
                  onChange={(e) => setForm((f) => (f ? { ...f, sla_total_hours: Number(e.target.value) } : f))}
                />
              </div>
              <div>
                <Label htmlFor="cfg-warn">Alerta amarelo (%)</Label>
                <Input
                  id="cfg-warn"
                  type="number"
                  min={10}
                  max={99}
                  step={5}
                  value={form.warning_threshold_pct}
                  disabled={!canManage}
                  onChange={(e) => setForm((f) => (f ? { ...f, warning_threshold_pct: Number(e.target.value) } : f))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cfg-novo-tipo">Tipos de embalagem</Label>
              {form.package_types.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum tipo de embalagem na lista. Adicione pelo menos um antes de salvar.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {form.package_types.map((tipo) => (
                    <Badge key={tipo} variant="outline" className="gap-1 pr-1">
                      {tipo}
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-4 w-4"
                        aria-label={`Remover ${tipo}`}
                        disabled={!canManage}
                        onClick={() => removerTipo(tipo)}
                      >
                        <XIcon className="h-3 w-3" />
                      </Button>
                    </Badge>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <Input
                  id="cfg-novo-tipo"
                  value={novoTipo}
                  placeholder="Ex.: caixa reforçada"
                  disabled={!canManage}
                  onChange={(e) => setNovoTipo(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      adicionarTipo();
                    }
                  }}
                />
                <Button type="button" variant="outline" disabled={!canManage} onClick={adicionarTipo}>
                  <PlusIcon className="w-4 h-4 mr-2" />
                  Adicionar
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-sm font-medium leading-none">Motivos de defeito oferecidos na triagem</span>
              <div className="grid gap-2 sm:grid-cols-2">
                {TIPOS_DE_DEFEITO.map(([chave, rotulo]) => (
                  <div key={chave} className="flex items-center gap-2">
                    <Checkbox
                      id={`cfg-motivo-${chave}`}
                      checked={form.defect_reasons.includes(chave)}
                      disabled={!canManage}
                      onCheckedChange={(v) => alternarMotivo(chave, v === true)}
                    />
                    <Label htmlFor={`cfg-motivo-${chave}`} className="font-normal">
                      {rotulo}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={handleSave}
                disabled={salvar.isPending || !canManage}
                title={!canManage ? 'Apenas coordenadores, gerentes e administradores podem alterar a regra geral' : undefined}
              >
                <SaveIcon className="w-4 h-4 mr-2" />
                Salvar regra geral
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
