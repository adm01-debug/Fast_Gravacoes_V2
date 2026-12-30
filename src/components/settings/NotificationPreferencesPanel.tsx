import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Bell, Moon, RotateCcw } from 'lucide-react';
import { useNotificationPreferences } from '@/features/notifications/hooks/useNotificationPreferences';

/**
 * Etapa 198 — preferências de notificação por categoria e canal.
 *
 * Antes existiam dois mecanismos para a mesma coisa e nenhum estava ligado a
 * uma tela: `useNotificationPreferences` (completo) e `PushNotificationManager`
 * (simplificado). Os dois gravavam em `notification-preferences` com formatos
 * incompatíveis, então ligar os dois corromperia um ao outro. `useNotificationPreferences`
 * é o mecanismo único: esta seção expõe as categorias/canais e o horário de
 * silêncio, e `notificationsListFilter` aplica o resultado na lista.
 */
export function NotificationPreferencesPanel() {
  const {
    preferences,
    updateCategory,
    updateCategoryChannel,
    updateDND,
    toggleRealtimeAlert,
    resetToDefaults,
  } = useNotificationPreferences();

  const avisosTempoReal: Array<{ key: keyof typeof preferences.realtimeAlerts; label: string }> = [
    { key: 'delayedJobs', label: 'OS atrasada' },
    { key: 'statusChanges', label: 'Mudanca de status da OS' },
    { key: 'productionComplete', label: 'Producao concluida' },
    { key: 'bottleneck', label: 'Gargalo na tecnica' },
    { key: 'lowBuffer', label: 'Buffer insuficiente' },
    { key: 'criticalBuffer', label: 'Buffer critico (maquina acima do limite)' },
    { key: 'oeeAlerts', label: 'Queda de OEE da maquina' },
    { key: 'goalAlerts', label: 'Meta de producao' },
  ];

  return (
    <Card className="glass-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-primary" />
          Preferências por categoria
        </CardTitle>
        <CardDescription>
          Escolha por onde cada tipo de aviso chega. Desligar uma categoria impede
          que ela apareça no app, no navegador e por e-mail. As preferências valem
          para este navegador.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-[1fr_repeat(3,3.5rem)] items-center gap-2 text-[10px] font-black uppercase tracking-tighter text-muted-foreground">
          <span />
          <span className="text-center col-span-3">Canais</span>
        </div>
        <div className="grid grid-cols-[1fr_repeat(3,3.5rem)] items-center gap-2 text-[11px] font-bold uppercase tracking-tighter text-muted-foreground/70">
          <span />
          <span className="text-center">App</span>
          <span className="text-center">Push</span>
          <span className="text-center">E-mail</span>
        </div>

        {preferences.categories.map((category) => (
          <div key={category.id} className="grid grid-cols-[1fr_repeat(3,3.5rem)] items-center gap-2">
            {/* Etapa 198: a categoria inteira liga/desliga. Desligada, os canais
                ficam travados — evita combinar "categoria off" com "e-mail on". */}
            <Label htmlFor={`pref-${category.id}`} className="font-medium">
              {category.label}
            </Label>
            <Switch
              id={`pref-${category.id}`}
              aria-label={`Ativar ${category.label}`}
              checked={category.enabled}
              onCheckedChange={(checked) => updateCategory(category.id, { enabled: checked })}
            />
            <Switch
              aria-label={`${category.label} no aplicativo`}
              disabled={!category.enabled}
              checked={category.channels.inApp}
              onCheckedChange={(checked) => updateCategoryChannel(category.id, 'inApp', checked)}
            />
            <Switch
              aria-label={`${category.label} por push`}
              disabled={!category.enabled}
              checked={category.channels.push}
              onCheckedChange={(checked) => updateCategoryChannel(category.id, 'push', checked)}
            />
            <Switch
              aria-label={`${category.label} por e-mail`}
              disabled={!category.enabled}
              checked={category.channels.email}
              onCheckedChange={(checked) => updateCategoryChannel(category.id, 'email', checked)}
            />
          </div>
        ))}

        <Separator />

        <div className="space-y-3">
          <div className="space-y-0.5">
            <span className="text-sm font-medium leading-none">Avisos em tempo real</span>
            <p className="text-sm text-muted-foreground">
              Disparam sino e push assim que o fato acontece no chao de fabrica.
            </p>
          </div>
          {avisosTempoReal.map((aviso) => (
            <div key={aviso.key} className="flex items-center justify-between">
              <Label htmlFor={'rt-' + aviso.key} className="font-normal">{aviso.label}</Label>
              <Switch
                id={'rt-' + aviso.key}
                checked={preferences.realtimeAlerts[aviso.key]}
                onCheckedChange={() => toggleRealtimeAlert(aviso.key)}
              />
            </div>
          ))}
        </div>

        <Separator />

        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="text-sm font-medium leading-none flex items-center gap-2">
              <Moon className="h-4 w-4 text-primary" />
              Horário de silêncio
            </span>
            <p className="text-sm text-muted-foreground">
              Não exibir avisos de {String(preferences.dnd.startHour).padStart(2, '0')}:
              {String(preferences.dnd.startMinute).padStart(2, '0')} às{' '}
              {String(preferences.dnd.endHour).padStart(2, '0')}:
              {String(preferences.dnd.endMinute).padStart(2, '0')}
            </p>
          </div>
          <Switch
            aria-label="Horário de silêncio"
            checked={preferences.dnd.enabled}
            onCheckedChange={(checked) => updateDND({ enabled: checked })}
          />
        </div>

        <Button variant="outline" size="sm" onClick={resetToDefaults}>
          <RotateCcw className="h-4 w-4 mr-2" />
          Restaurar padrões
        </Button>
      </CardContent>
    </Card>
  );
}
