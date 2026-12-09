import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Loader2, Pencil, Plus, Power } from 'lucide-react';
import {
  firstIssue,
  INK_TYPE_LABELS,
  INK_TYPES,
  inkLabel,
  inkSchema,
  machineProfileSchema,
  profileLines,
  type MachineSettingProfile,
  type ProductionInk,
} from '@/hooks/technical-sheets/productionParams';
import {
  useMachineSettingProfiles,
  useProductionInks,
  useProductionLibraryMutations,
} from '@/hooks/technical-sheets/useProductionLibrary';
import { useTechniques } from '@/features/jobs';
import { useMachines } from '@/features/production';

const NENHUM = '__nenhum__';

interface ProductionLibraryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Biblioteca de producao do Fast (DD-37): tintas e configuracoes de maquina que
 * a ficha tecnica aponta. Cadastrar, editar e desativar/reativar (nao ha
 * exclusao: a ficha antiga continua mostrando o que usou). So coordenador abre.
 */
export function ProductionLibraryDialog({ open, onOpenChange }: ProductionLibraryDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Biblioteca de produção</DialogTitle>
          <DialogDescription>
            Tintas e configurações de máquina usadas pelas fichas técnicas.
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="tintas">
          <TabsList>
            <TabsTrigger value="tintas">Tintas</TabsTrigger>
            <TabsTrigger value="maquinas">Configurações de máquina</TabsTrigger>
          </TabsList>
          <TabsContent value="tintas">
            <InksTab enabled={open} />
          </TabsContent>
          <TabsContent value="maquinas">
            <ProfilesTab enabled={open} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function ListState({ loading, error, empty }: { loading: boolean; error: unknown; empty: boolean }) {
  if (loading) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Não foi possível ler a biblioteca.
      </p>
    );
  }
  if (empty) return <p className="text-sm text-muted-foreground">Nada cadastrado ainda.</p>;
  return null;
}

type InkForm = { ink_type: string; brand: string; name: string; notes: string };
const INK_VAZIA: InkForm = { ink_type: '', brand: '', name: '', notes: '' };

function InksTab({ enabled }: { enabled: boolean }) {
  const { data = [], isLoading, error } = useProductionInks(enabled);
  const { saveInk, setInkActive } = useProductionLibraryMutations();
  const [edit, setEdit] = useState<{ id?: string; form: InkForm } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const abrir = (ink?: ProductionInk) => {
    setErro(null);
    setEdit(
      ink
        ? { id: ink.id, form: { ink_type: ink.ink_type, brand: ink.brand, name: ink.name, notes: ink.notes ?? '' } }
        : { form: { ...INK_VAZIA } },
    );
  };

  const salvar = async () => {
    if (!edit) return;
    const parsed = inkSchema.safeParse(edit.form);
    if (!parsed.success) return setErro(firstIssue(parsed.error));
    try {
      await saveInk.mutateAsync({
        id: edit.id,
        values: { ...parsed.data, notes: parsed.data.notes ?? null },
      });
      setEdit(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao gravar.');
    }
  };

  const campo = (k: keyof InkForm) => ({
    value: edit?.form[k] ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setEdit((s) => (s ? { ...s, form: { ...s.form, [k]: e.target.value } } : s)),
  });

  return (
    <div className="space-y-3 pt-2">
      <ListState loading={isLoading} error={error} empty={data.length === 0} />
      <ul className="space-y-2">
        {data.map((ink) => (
          <li key={ink.id} className="flex items-center justify-between gap-2 p-2 rounded border border-border/40">
            <span className="text-sm">
              {inkLabel(ink)} {!ink.is_active && <Badge variant="outline">desativada</Badge>}
            </span>
            <span className="flex gap-1">
              <Button size="icon" variant="ghost" aria-label={`Editar ${ink.name}`} onClick={() => abrir(ink)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`${ink.is_active ? 'Desativar' : 'Reativar'} ${ink.name}`}
                disabled={setInkActive.isPending}
                onClick={() => setInkActive.mutate({ id: ink.id, active: !ink.is_active })}
              >
                <Power className="h-4 w-4" />
              </Button>
            </span>
          </li>
        ))}
      </ul>

      {edit ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded border border-border/50">
          <div className="space-y-1">
            <Label htmlFor="ink-type">Tipo de tinta</Label>
            <Select
              value={edit.form.ink_type || NENHUM}
              onValueChange={(v) => setEdit((s) => (s ? { ...s, form: { ...s.form, ink_type: v === NENHUM ? '' : v } } : s))}
            >
              <SelectTrigger id="ink-type" aria-label="Tipo de tinta">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NENHUM}>—</SelectItem>
                {INK_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {INK_TYPE_LABELS[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ink-brand">Marca</Label>
            <Input id="ink-brand" placeholder="Gênesis" {...campo('brand')} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ink-name">Linha / cor</Label>
            <Input id="ink-name" placeholder="Branco opaco" {...campo('name')} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ink-notes">Observações</Label>
            <Input id="ink-notes" {...campo('notes')} />
          </div>
          {erro && (
            <p role="alert" className="text-sm text-destructive sm:col-span-2">
              {erro}
            </p>
          )}
          <div className="flex gap-2 sm:col-span-2 justify-end">
            <Button variant="outline" onClick={() => setEdit(null)}>
              Cancelar
            </Button>
            <Button onClick={salvar} disabled={saveInk.isPending}>
              {saveInk.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              Salvar tinta
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" size="sm" onClick={() => abrir()}>
          <Plus className="h-4 w-4 mr-1" /> Nova tinta
        </Button>
      )}
    </div>
  );
}

type ProfileForm = Record<
  | 'name'
  | 'technique_id'
  | 'machine_id'
  | 'laser_power_percent'
  | 'laser_speed_mm_s'
  | 'laser_frequency_khz'
  | 'laser_passes'
  | 'laser_focus_offset_mm'
  | 'config_file_ref'
  | 'notes',
  string
>;
const PERFIL_VAZIO: ProfileForm = {
  name: '',
  technique_id: '',
  machine_id: '',
  laser_power_percent: '',
  laser_speed_mm_s: '',
  laser_frequency_khz: '',
  laser_passes: '',
  laser_focus_offset_mm: '',
  config_file_ref: '',
  notes: '',
};

const perfilParaForm = (p: MachineSettingProfile): ProfileForm =>
  Object.fromEntries(
    (Object.keys(PERFIL_VAZIO) as Array<keyof ProfileForm>).map((k) => {
      const v = p[k as keyof MachineSettingProfile];
      return [k, v === null || v === undefined ? '' : String(v)];
    }),
  ) as ProfileForm;

function ProfilesTab({ enabled }: { enabled: boolean }) {
  const { data = [], isLoading, error } = useMachineSettingProfiles(enabled);
  const { data: techniques = [] } = useTechniques();
  const { data: machines = [] } = useMachines();
  const { saveProfile, setProfileActive } = useProductionLibraryMutations();
  const [edit, setEdit] = useState<{ id?: string; form: ProfileForm } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const nomeTecnica = (id: string) => techniques.find((t) => t.id === id)?.name ?? id;

  const abrir = (p?: MachineSettingProfile) => {
    setErro(null);
    setEdit(p ? { id: p.id, form: perfilParaForm(p) } : { form: { ...PERFIL_VAZIO } });
  };

  const set = (k: keyof ProfileForm) => (v: string) =>
    setEdit((s) => (s ? { ...s, form: { ...s.form, [k]: v === NENHUM ? '' : v } } : s));
  const campo = (k: keyof ProfileForm) => ({
    value: edit?.form[k] ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k)(e.target.value),
  });

  const salvar = async () => {
    if (!edit) return;
    const parsed = machineProfileSchema.safeParse(edit.form);
    if (!parsed.success) return setErro(firstIssue(parsed.error));
    const v = parsed.data;
    try {
      await saveProfile.mutateAsync({
        id: edit.id,
        values: {
          name: v.name,
          technique_id: v.technique_id,
          machine_id: v.machine_id ?? null,
          laser_power_percent: v.laser_power_percent ?? null,
          laser_speed_mm_s: v.laser_speed_mm_s ?? null,
          laser_frequency_khz: v.laser_frequency_khz ?? null,
          laser_passes: v.laser_passes ?? null,
          laser_focus_offset_mm: v.laser_focus_offset_mm ?? null,
          config_file_ref: v.config_file_ref ?? null,
          notes: v.notes ?? null,
        },
      });
      setEdit(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao gravar.');
    }
  };

  const numero = (k: keyof ProfileForm, label: string, placeholder?: string) => (
    <div className="space-y-1">
      <Label htmlFor={`perfil-${k}`}>{label}</Label>
      <Input id={`perfil-${k}`} inputMode="decimal" placeholder={placeholder} {...campo(k)} />
    </div>
  );

  return (
    <div className="space-y-3 pt-2">
      <ListState loading={isLoading} error={error} empty={data.length === 0} />
      <ul className="space-y-2">
        {data.map((p) => (
          <li key={p.id} className="flex items-start justify-between gap-2 p-2 rounded border border-border/40">
            <span className="text-sm">
              <strong>{p.name}</strong> · {nomeTecnica(p.technique_id)}{' '}
              {!p.is_active && <Badge variant="outline">desativada</Badge>}
              <span className="block text-xs text-muted-foreground">
                {profileLines(p).map((l) => `${l.label}: ${l.value}`).join(' · ') || 'Sem parâmetros'}
              </span>
            </span>
            <span className="flex gap-1">
              <Button size="icon" variant="ghost" aria-label={`Editar ${p.name}`} onClick={() => abrir(p)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`${p.is_active ? 'Desativar' : 'Reativar'} ${p.name}`}
                disabled={setProfileActive.isPending}
                onClick={() => setProfileActive.mutate({ id: p.id, active: !p.is_active })}
              >
                <Power className="h-4 w-4" />
              </Button>
            </span>
          </li>
        ))}
      </ul>

      {edit ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded border border-border/50">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="perfil-name">Nome</Label>
            <Input id="perfil-name" placeholder="Inox — marcação preta" {...campo('name')} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="perfil-technique">Técnica</Label>
            <Select value={edit.form.technique_id || NENHUM} onValueChange={set('technique_id')}>
              <SelectTrigger id="perfil-technique" aria-label="Técnica">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NENHUM}>—</SelectItem>
                {techniques.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="perfil-machine">Máquina (opcional)</Label>
            <Select value={edit.form.machine_id || NENHUM} onValueChange={set('machine_id')}>
              <SelectTrigger id="perfil-machine" aria-label="Máquina">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NENHUM}>—</SelectItem>
                {machines.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.code} - {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {numero('laser_power_percent', 'Potência (%)', '80')}
          {numero('laser_speed_mm_s', 'Velocidade (mm/s)', '1200')}
          {numero('laser_frequency_khz', 'Frequência (kHz)', '30')}
          {numero('laser_passes', 'Passes', '1')}
          {numero('laser_focus_offset_mm', 'Foco — deslocamento (mm)', '0')}
          <div className="space-y-1">
            <Label htmlFor="perfil-config_file_ref">Arquivo de configuração</Label>
            <Input id="perfil-config_file_ref" placeholder="inox_preto.ezd" {...campo('config_file_ref')} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="perfil-notes">Observações</Label>
            <Input id="perfil-notes" {...campo('notes')} />
          </div>
          {erro && (
            <p role="alert" className="text-sm text-destructive sm:col-span-2">
              {erro}
            </p>
          )}
          <div className="flex gap-2 sm:col-span-2 justify-end">
            <Button variant="outline" onClick={() => setEdit(null)}>
              Cancelar
            </Button>
            <Button onClick={salvar} disabled={saveProfile.isPending}>
              {saveProfile.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              Salvar configuração
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" size="sm" onClick={() => abrir()}>
          <Plus className="h-4 w-4 mr-1" /> Nova configuração
        </Button>
      )}
    </div>
  );
}
