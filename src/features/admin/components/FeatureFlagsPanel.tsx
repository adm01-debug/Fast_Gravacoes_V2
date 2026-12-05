import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { ToggleLeft, Loader2 } from 'lucide-react';
import { useFeatureFlags } from '../hooks/useFeatureFlags';

/**
 * Painel das feature flags de runtime (tabela public.feature_flags).
 *
 * Antes disso a tabela tinha leitura pelo hook e nenhuma tela: ligar ou desligar
 * uma flag exigia acesso direto ao banco. As regras `rules` (JSONB) continuam
 * servidas pela mesma linha e sao exibidas quando presentes.
 */
export function FeatureFlagsPanel() {
  const { flags, isLoading, setFlag, isUpdating } = useFeatureFlags();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-bold flex items-center gap-2">
          <ToggleLeft className="h-4 w-4 text-primary" />
          Feature Flags
          {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!isLoading && flags.length === 0 && (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Nenhuma flag cadastrada em feature_flags.
          </p>
        )}
        <ul className="divide-y">
          {flags.map((flag) => {
            const regras = flag.rules && Object.keys(flag.rules).length > 0;
            return (
              <li key={flag.id} className="flex items-start justify-between gap-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm">{flag.name}</span>
                    {regras && <Badge variant="outline" className="text-[10px]">regras</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">{flag.description ?? 'Sem descricao'}</p>
                </div>
                <Switch
                  checked={flag.is_enabled}
                  disabled={isUpdating}
                  onCheckedChange={(v) => setFlag(flag.name, v)}
                  aria-label={`Ativar ${flag.name}`}
                />
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}