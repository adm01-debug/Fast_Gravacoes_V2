import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Clock } from 'lucide-react';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';

/**
 * A.18.108: `sessionTimeout` existia no schema de preferências desde sempre,
 * mas nada lia o valor — a sessão morria em 30 minutos fixos, sem o usuário
 * poder escolher. Aqui a escolha fica visível e alimenta o SessionProvider.
 */
export const OPCOES_TIMEOUT_SESSAO = [15, 30, 60, 120] as const;

export function SessionSecurityCard() {
  const { preferences, updatePreference } = useUserPreferences();
  const minutos = preferences.sessionTimeout ?? 30;

  return (
    <Card className="glass-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-primary" />
          Sessão por inatividade
        </CardTitle>
        <CardDescription>
          Depois desse tempo sem usar o sistema, aparece o aviso para continuar conectado.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Label htmlFor="timeout-sessao">Encerrar sessão após</Label>
          <Select
            value={String(minutos)}
            onValueChange={(valor) => updatePreference('sessionTimeout', Number(valor))}
          >
            <SelectTrigger id="timeout-sessao" className="w-full sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OPCOES_TIMEOUT_SESSAO.map((opcao) => (
                <SelectItem key={opcao} value={String(opcao)}>
                  {opcao} minutos
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-sm text-muted-foreground">
          O aviso aparece 5 minutos antes, com contagem regressiva e o botão “Continuar conectado”.
        </p>
      </CardContent>
    </Card>
  );
}