import { useCallback, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Wrench } from 'lucide-react';
import { useTPMNotifications, type TPMNotificationPreferences } from '@/features/notifications/hooks/useTPMNotifications';

interface Opcao {
  chave: Exclude<keyof TPMNotificationPreferences, 'soundEnabled'>;
  titulo: string;
  descricao: string;
}

const OPCOES: Opcao[] = [
  {
    chave: 'upcomingMaintenance',
    titulo: 'Manutenção próxima',
    descricao: 'Aviso com antecedência, quando a data programada está chegando',
  },
  {
    chave: 'dueMaintenance',
    titulo: 'Manutenção vencendo',
    descricao: 'Aviso no dia em que a manutenção programada vence',
  },
  {
    chave: 'overdueMaintenance',
    titulo: 'Manutenção atrasada',
    descricao: 'Aviso recorrente enquanto a manutenção estiver em atraso',
  },
  {
    chave: 'criticalAlerts',
    titulo: 'Alertas críticos e previsão de falha',
    descricao: 'Aviso imediato para alerta crítico ou risco de falha apontado pela previsão',
  },
];

/**
 * Controle das preferencias de notificacao de manutencao (TPM).
 *
 * Antes disto o hook `useTPMNotifications` lia as preferencias de
 * `localStorage`, mas nada escrevia nada alem do padrao: as chaves existiam e
 * o usuario nao conseguia desligar aviso nenhum (etapa 198 da pasta de QA).
 * A leitura e a gravacao continuam no mesmo modulo (`saveTPMNotificationPreferences`),
 * que tambem alimenta os avisos disparados fora do React.
 */
export function TPMNotificationPreferencesCard() {
  const { getPreferences, savePreferences } = useTPMNotifications();
  const [prefs, setPrefs] = useState<TPMNotificationPreferences>(() => getPreferences());

  const alternar = useCallback(
    (chave: keyof TPMNotificationPreferences, valor: boolean) => {
      setPrefs(savePreferences({ [chave]: valor }));
    },
    [savePreferences],
  );

  return (
    <Card className="glass-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wrench className="h-5 w-5 text-primary" />
          Alertas de manutenção
        </CardTitle>
        <CardDescription>Escolha quais avisos de manutenção o navegador deve mostrar</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {OPCOES.map((opcao, indice) => (
          <div key={opcao.chave}>
            {indice > 0 && <Separator className="mb-4" />}
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <Label htmlFor={`tpm-${opcao.chave}`}>{opcao.titulo}</Label>
                <p className="text-sm text-muted-foreground">{opcao.descricao}</p>
              </div>
              <Switch
                id={`tpm-${opcao.chave}`}
                checked={prefs[opcao.chave]}
                onCheckedChange={(valor) => alternar(opcao.chave, valor)}
              />
            </div>
          </div>
        ))}
        <Separator />
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="tpm-soundEnabled">Som nos avisos críticos</Label>
            <p className="text-sm text-muted-foreground">Tocar o som de alerta em manutenção atrasada ou crítica</p>
          </div>
          <Switch
            id="tpm-soundEnabled"
            checked={prefs.soundEnabled}
            onCheckedChange={(valor) => alternar('soundEnabled', valor)}
          />
        </div>
      </CardContent>
    </Card>
  );
}