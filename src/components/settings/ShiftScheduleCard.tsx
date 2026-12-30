import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Clock } from 'lucide-react';
import { useBusinessConfig } from '@/features/admin';
import { toast } from '@/hooks/use-toast';
import { showErrorToast } from '@/lib/errorHandling';
import {
  DEFAULT_SHIFT_SCHEDULE,
  normalizeShiftSchedule,
  shiftLabelWithHours,
  type ShiftKey,
  type ShiftSchedule,
} from '@/hooks/shift-handover/shiftSchedule';

const HORAS = Array.from({ length: 24 }, (_, h) => h);
const TURNOS: { chave: ShiftKey; nome: string }[] = [
  { chave: 'morning', nome: 'Turno da manhã' },
  { chave: 'afternoon', nome: 'Turno da tarde' },
  { chave: 'night', nome: 'Turno da noite' },
];

/**
 * A.8.72: os limites dos turnos usados na passagem de turno e no OEE eram
 * fixos (06/14/22) no código. Aqui o gestor define os horários; grava em
 * `business_config.shift_schedule` e todas as telas passam a ler de lá.
 */
export function ShiftScheduleCard() {
  const { getConfig, updateConfig, isUpdating } = useBusinessConfig();
  const salvo = useMemo(
    () => normalizeShiftSchedule(getConfig<unknown>('shift_schedule', DEFAULT_SHIFT_SCHEDULE)),
    [getConfig],
  );
  // Enquanto o gestor não mexe, a tela mostra o que está gravado no banco;
  // a partir da primeira alteração, vale o rascunho local.
  const [editado, setEditado] = useState<ShiftSchedule | null>(null);
  const rascunho = editado ?? salvo;
  const setRascunho = (proximo: ShiftSchedule | ((atual: ShiftSchedule) => ShiftSchedule)) => {
    setEditado((anterior) => (typeof proximo === 'function' ? proximo(anterior ?? salvo) : proximo));
  };

  const alterar = (chave: ShiftKey, campo: 'start' | 'end', valor: number) => {
    setRascunho((anterior) => ({ ...anterior, [chave]: { ...anterior[chave], [campo]: valor } }));
  };

  const salvar = async () => {
    const normalizado = normalizeShiftSchedule(rascunho);
    if (JSON.stringify(normalizado) !== JSON.stringify(rascunho)) {
      toast({
        title: 'Horários encadeados',
        description: 'Cada turno precisa terminar exatamente quando o próximo começa.',
        variant: 'destructive',
      });
      return;
    }
    try {
      await updateConfig({
        key: 'shift_schedule',
        value: normalizado as unknown as Record<string, { start: number; end: number; label: string }>,
      });
      toast({ title: 'Turnos atualizados', description: 'Passagem de turno e OEE já usam os novos horários.' });
    } catch (erro) {
      showErrorToast(erro, 'Não foi possível salvar os turnos');
    }
  };

  const opcoesHora = HORAS.map((h) => (
    <SelectItem key={h} value={String(h)}>
      {String(h).padStart(2, '0')}:00
    </SelectItem>
  ));

  return (
    <Card className="glass-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-primary" />
          Turnos de produção
        </CardTitle>
        <CardDescription>
          Horários usados na passagem de turno e no agrupamento do OEE
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {TURNOS.map(({ chave, nome }) => (
          <div key={chave} className="grid grid-cols-1 md:grid-cols-[1fr_auto_auto] items-end gap-3">
            <div>
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{nome}</Label>
              <p className="text-xs text-muted-foreground">{shiftLabelWithHours(chave, rascunho)}</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`turno-${chave}-inicio`} className="text-[10px] uppercase text-muted-foreground">Início</Label>
              <Select
                value={String(rascunho[chave].start)}
                onValueChange={(v) => alterar(chave, 'start', Number(v))}
              >
                <SelectTrigger id={`turno-${chave}-inicio`} className="w-28"><SelectValue /></SelectTrigger>
                <SelectContent>{opcoesHora}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`turno-${chave}-fim`} className="text-[10px] uppercase text-muted-foreground">Fim</Label>
              <Select
                value={String(rascunho[chave].end)}
                onValueChange={(v) => alterar(chave, 'end', Number(v))}
              >
                <SelectTrigger id={`turno-${chave}-fim`} className="w-28"><SelectValue /></SelectTrigger>
                <SelectContent>{opcoesHora}</SelectContent>
              </Select>
            </div>
          </div>
        ))}

        <div className="flex gap-2">
          <Button className="flex-1" onClick={salvar} disabled={isUpdating}>
            {isUpdating ? 'Salvando...' : 'Salvar turnos'}
          </Button>
          <Button variant="outline" onClick={() => setRascunho(DEFAULT_SHIFT_SCHEDULE)} disabled={isUpdating}>
            Restaurar padrão
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
