import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { Rows3, RotateCcw } from 'lucide-react';

/**
 * A.18.84: `compactMode` existia em UserPreferencesContext/settingsSchema mas
 * nenhuma tela o lia nem o ligava. Agora e uma preferencia real: o atributo
 * data-density no <html> reduz padding/altura das linhas (index.css).
 */
export function DensitySettings() {
  const { preferences, updatePreference } = useUserPreferences();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Rows3 className="size-5 text-primary" aria-hidden />
          Densidade da interface
        </CardTitle>
        <CardDescription>
          Em telas grandes como o Kanban, o modo compacto mostra mais linhas sem rolar.
          A escolha fica salva neste dispositivo.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-center justify-between rounded-lg border border-border p-4">
          <div className="space-y-0.5">
            <Label htmlFor="compact-mode" className="text-base">
              Modo compacto
            </Label>
            <p className="text-sm text-muted-foreground">
              {preferences.compactMode
                ? 'Ativo — tabelas e cartões com espaçamento reduzido.'
                : 'Desativado — espaçamento confortável (padrão).'}
            </p>
          </div>
          <Switch
            id="compact-mode"
            checked={preferences.compactMode}
            onCheckedChange={(compactMode) => updatePreference('compactMode', compactMode)}
          />
        </div>

        <div className="rounded-lg border border-dashed border-border p-4">
          <p className="text-sm font-medium">Pré-visualização</p>
          <div className="mt-2 divide-y divide-border rounded-md border border-border text-sm">
            <div className="flex justify-between px-3 py-2"><span>OS #1042</span><span className="text-muted-foreground">Laser</span></div>
            <div className="flex justify-between px-3 py-2"><span>OS #1043</span><span className="text-muted-foreground">Bordado</span></div>
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => updatePreference('compactMode', false)}
            disabled={!preferences.compactMode}
          >
            <RotateCcw className="mr-2 size-4" aria-hidden />
            Restaurar padrão
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default DensitySettings;
