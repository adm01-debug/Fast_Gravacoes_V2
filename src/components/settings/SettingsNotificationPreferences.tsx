import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { SlidersHorizontal } from 'lucide-react';
import { useNotificationPreferences } from '@/features/notifications/hooks/useNotificationPreferences';

/**
 * Etapa 198: a preferencia por categoria e por canal passou a ter tela. Antes
 * existiam dois mecanismos orfaos gravando a mesma chave
 * `notification-preferences` em formatos incompativeis; o do
 * `PushNotificationManager` foi removido e sobrou este, que tem o portao
 * `shouldNotify` usado por `useNotifications`.
 */
/** Etapa 198: avisos de tempo real que o usuario pode desligar. */
const AVISOS_TEMPO_REAL: Array<{ key: 'delayedJobs' | 'lowBuffer' | 'bottleneck' | 'statusChanges' | 'productionComplete' | 'goalAlerts' | 'oeeAlerts'; label: string }> = [
  { key: 'delayedJobs', label: 'OS atrasada' },
  { key: 'lowBuffer', label: 'Buffer baixo' },
  { key: 'bottleneck', label: 'Gargalo' },
  { key: 'statusChanges', label: 'Mudanca de status da OS' },
  { key: 'productionComplete', label: 'Producao concluida' },
  { key: 'goalAlerts', label: 'Meta de producao' },
  { key: 'oeeAlerts', label: 'Queda de OEE' },
];

export function SettingsNotificationPreferences() {
  const { preferences, updateCategory, updateCategoryChannel, toggleRealtimeAlert, resetToDefaults } = useNotificationPreferences();

  return (
    <Card className="glass-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <SlidersHorizontal className="h-5 w-5 text-primary" />
          Preferencias de notificacao
        </CardTitle>
        <CardDescription>
          Escolha por onde cada tipo de aviso chega. Desligar uma categoria impede que ela apareca no app, no navegador e por e-mail.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {preferences.categories.map((category) => (
          <div key={category.id} className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <Label htmlFor={`notif-cat-${category.id}`}>{category.label}</Label>
                <p className="text-sm text-muted-foreground">
                  {category.channels.inApp ? 'No app' : 'Fora do app'}
                  {category.channels.push ? ' · navegador' : ''}
                  {category.channels.email ? ' · e-mail' : ''}
                </p>
              </div>
              <Switch
                id={`notif-cat-${category.id}`}
                checked={category.enabled}
                onCheckedChange={(checked) => updateCategory(category.id, { enabled: checked })}
                aria-label={`Ativar ${category.label}`}
              />
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 pl-1">
              {([
                ['inApp', 'No app'],
                ['push', 'Navegador'],
                ['email', 'E-mail'],
              ] as const).map(([channel, label]) => (
                <label key={channel} className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Switch
                    checked={category.channels[channel]}
                    disabled={!category.enabled}
                    onCheckedChange={(checked) => updateCategoryChannel(category.id, channel, checked)}
                    aria-label={`${label} para ${category.label}`}
                  />
                  {label}
                </label>
              ))}
            </div>
            <Separator />
          </div>
        ))}
        <div className="space-y-2">
          <span className="text-sm font-medium leading-none">Avisos em tempo real</span>
          <p className="text-sm text-muted-foreground">
            Estes avisos sao disparados por eventos do sistema, fora da lista de notificacoes.
            Antes eram gravados num formato paralelo que nada lia: desligar aqui nao tinha efeito.
          </p>
          <div className="flex flex-wrap gap-x-6 gap-y-2 pl-1">
            {AVISOS_TEMPO_REAL.map(({ key, label }) => (
              <label key={key} className="flex items-center gap-2 text-sm text-muted-foreground">
                <Switch
                  checked={preferences.realtimeAlerts[key]}
                  onCheckedChange={() => toggleRealtimeAlert(key)}
                  aria-label={`Aviso de ${label}`}
                />
                {label}
              </label>
            ))}
          </div>
        </div>
        <Separator />
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={resetToDefaults}>
            Restaurar padroes
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}