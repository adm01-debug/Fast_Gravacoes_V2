import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Moon, RefreshCw, Database, Shield, Palette, AlertTriangle, HelpCircle, Vibrate, Keyboard, Contrast } from 'lucide-react';
import { restartOnboarding } from '@/components/onboarding/SystemOnboarding';
import { useThemeContext as useTheme } from '@/contexts/ThemeContext';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { AutoThemeToggle } from '@/components/settings/AutoThemeToggle';
import { useMemo, useState } from 'react';
import {
  readBottleneckThresholds,
} from '@/features/analytics/hooks/useBottleneckPrediction';
import { useBusinessConfig } from '@/features/admin/hooks/useBusinessConfig';
import { toast } from 'sonner';
import { useSystemHealth } from './useSystemStatus';
import { ShiftScheduleCard } from './ShiftScheduleCard';
import { PricePerPieceCard } from './PricePerPieceCard';

interface SettingsGeneralTabProps {
  settings: { autoRefresh: boolean };
  onSettingChange: (key: string, value: boolean) => void;
}

export function SettingsGeneralTab({ settings, onSettingChange }: SettingsGeneralTabProps) {
  const { theme, setTheme } = useTheme();
  const { preferences, updatePreference } = useUserPreferences();
  const health = useSystemHealth();
  const { getConfig, updateConfig, isUpdating } = useBusinessConfig();
  const thresholdsSalvos = getConfig<unknown>('bottleneck_thresholds', null);
  const salvos = useMemo(() => readBottleneckThresholds(thresholdsSalvos), [thresholdsSalvos]);
  // Enquanto o usuário não mexer nos sliders, vale o que está gravado no banco.
  const [warningEditado, setWarningEditado] = useState<number | null>(null);
  const [criticalEditado, setCriticalEditado] = useState<number | null>(null);
  const warningValue = warningEditado ?? salvos.warning;
  const criticalValue = criticalEditado ?? salvos.critical;

  // #189/#214/#215: os cartões de status eram texto fixo ("Conectado",
  // "Ativa e segura"). Agora refletem o resultado do health-check.
  const bancoCheck = health.data?.checks?.['database:read'];
  const authCheck = health.data?.checks?.['auth:session'];
  const bancoTexto = health.isLoading
    ? 'Verificando…'
    : health.isError
      ? 'Não foi possível verificar'
      : bancoCheck?.status === 'pass'
        ? `Conectado${typeof bancoCheck.observedValue === 'number' ? ` · ${bancoCheck.observedValue} ms` : ''}`
        : bancoCheck?.status === 'warn'
          ? 'Conectado, mas lento'
          : 'Com falha';
  const authTexto = health.isLoading
    ? 'Verificando…'
    : health.isError
      ? 'Não foi possível verificar'
      : authCheck?.status === 'pass'
        ? 'Ativa e respondendo'
        : 'Com falha';

  const saveThresholds = async () => {
    if (warningValue >= criticalValue) {
      toast.error('O limite de atenção precisa ser menor que o crítico');
      return;
    }
    try {
      await updateConfig({
        key: 'bottleneck_thresholds',
        value: { warning: warningValue, critical: criticalValue },
      });
      toast.success('Limites de gargalo salvos');
    } catch {
      // updateConfig já mostra o erro
    }
  };

  return (
    <div className="space-y-4">
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Palette className="h-5 w-5 text-primary" />Aparência</CardTitle>
          <CardDescription>Personalize a aparência visual do sistema</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="config-tema-escuro" className="flex items-center gap-2"><Moon className="h-4 w-4" />Tema Escuro</Label>
              <p className="text-sm text-muted-foreground">Alterna entre modo claro e escuro</p>
            </div>
            <Switch id="config-tema-escuro" checked={theme === 'dark'} onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')} aria-label="Tema Escuro" />
          </div>
          <Separator />
          <AutoThemeToggle compact />
          <Separator />
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="config-atualizacao-automatica" className="flex items-center gap-2"><RefreshCw className="h-4 w-4" />Atualização Automática</Label>
              <p className="text-sm text-muted-foreground">Atualizar dados em tempo real</p>
            </div>
            <Switch id="config-atualizacao-automatica" aria-label="Atualização Automática" checked={settings.autoRefresh} onCheckedChange={(checked) => onSettingChange('autoRefresh', checked)} />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="config-vibracao" className="flex items-center gap-2"><Vibrate className="h-4 w-4" />Vibração ao tocar</Label>
              <p className="text-sm text-muted-foreground">Resposta tátil nos botões (só em celular compatível)</p>
            </div>
            <Switch
              id="config-vibracao"
              aria-label="Vibração ao tocar"
              checked={preferences.hapticEnabled}
              onCheckedChange={(checked) => updatePreference('hapticEnabled', checked)}
            />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="config-atalhos" className="flex items-center gap-2"><Keyboard className="h-4 w-4" />Atalhos de teclado</Label>
              <p className="text-sm text-muted-foreground">
                Teclas rápidas de navegação e ação (a ajuda com ? continua funcionando)
              </p>
            </div>
            <Switch
              id="config-atalhos"
              aria-label="Atalhos de teclado"
              checked={preferences.shortcutsEnabled}
              onCheckedChange={(checked) => updatePreference('shortcutsEnabled', checked)}
            />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="config-alto-contraste" className="flex items-center gap-2"><Contrast className="h-4 w-4" />Alto contraste</Label>
              <p className="text-sm text-muted-foreground">
                Bordas e textos mais fortes para leitura em tela com muita luz
              </p>
            </div>
            <Switch
              id="config-alto-contraste"
              aria-label="Alto contraste"
              checked={preferences.highContrastEnabled}
              onCheckedChange={(checked) => updatePreference('highContrastEnabled', checked)}
            />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="text-sm font-medium leading-none flex items-center gap-2"><HelpCircle className="h-4 w-4" />Tour de boas-vindas</span>
              <p className="text-sm text-muted-foreground">Refaça o tour guiado pelas principais funcionalidades</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                restartOnboarding();
                toast.success('Iniciando tour...');
              }}
            >
              Refazer tour
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning" />
            Configuração de Risco de Gargalo
          </CardTitle>
          <CardDescription>Defina os gatilhos para alertas de saturação de capacidade</CardDescription>
        </CardHeader>
        <CardContent className="space-y-8">
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <Label htmlFor="config-aviso-carga" className="text-xs font-bold uppercase tracking-wider text-warning/80">
                Aviso de Carga (Médio)
              </Label>
              <span className="text-sm font-mono font-bold bg-warning/10 text-warning px-2 py-0.5 rounded">
                {warningValue}%
              </span>
            </div>
            <Slider
              id="config-aviso-carga"
              value={[warningValue]}
              min={50}
              max={criticalValue - 5}
              step={1}
              onValueChange={([val]) => setWarningEditado(val)}
              className="py-2"
            />
          </div>

          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <Label htmlFor="config-alerta-critico" className="text-xs font-bold uppercase tracking-wider text-red-500/80">
                Alerta Crítico (Alto)
              </Label>
              <span className="text-sm font-mono font-bold bg-red-500/10 text-red-500 px-2 py-0.5 rounded">
                {criticalValue}%
              </span>
            </div>
            <Slider
              id="config-alerta-critico"
              value={[criticalValue]}
              min={warningValue + 5}
              max={100}
              step={1}
              onValueChange={([val]) => setCriticalEditado(val)}
              className="py-2"
            />
          </div>

          <Button
            className="w-full bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20"
            onClick={saveThresholds}
            disabled={isUpdating}
          >
            {isUpdating ? 'Salvando...' : 'Salvar Thresholds'}
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <ShiftScheduleCard />
        <PricePerPieceCard />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="glass-card">
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center"><Database className="h-6 w-6 text-primary" /></div>
              <div><p className="font-medium">Banco de dados</p><p className="text-sm text-muted-foreground">{bancoTexto}</p></div>
            </div>
          </CardContent>
        </Card>
        <Card className="glass-card">
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-success/10 flex items-center justify-center"><Shield className="h-6 w-6 text-success" /></div>
              <div><p className="font-medium">Autenticação</p><p className="text-sm text-muted-foreground">{authTexto}</p></div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
