import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { Type } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * A.18.95: `fontScale` existia como necessidade no laudo (usuário de galpão
 * lê a tela a distância) mas nenhuma tela oferecia o ajuste. A escolha grava
 * data-font-scale no <html> e o index.css troca o tamanho base em rem, então
 * a interface inteira acompanha sem nenhum componente precisar saber disso.
 */
const OPCOES = [
  { valor: 'padrao', titulo: 'Padrão', amostra: 'text-sm' },
  { valor: 'grande', titulo: 'Grande', amostra: 'text-base' },
  { valor: 'maior', titulo: 'Maior', amostra: 'text-lg' },
] as const;

export function FontSizeSettings() {
  const { preferences, updatePreference } = useUserPreferences();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Type className="size-5 text-primary" aria-hidden />
          Tamanho do texto
        </CardTitle>
        <CardDescription>
          Aumente o texto para ler a tela de longe, na máquina ou no chão de fábrica.
          A escolha vale para o sistema inteiro e fica salva neste dispositivo.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div role="group" aria-label="Tamanho do texto" className="grid gap-3 sm:grid-cols-3">
          {OPCOES.map((opcao) => {
            const ativo = preferences.fontScale === opcao.valor;
            return (
              <button
                key={opcao.valor}
                type="button"
                aria-pressed={ativo}
                onClick={() => updatePreference('fontScale', opcao.valor)}
                className={cn(
                  'rounded-lg border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  ativo ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50',
                )}
              >
                <span className="block font-medium">{opcao.titulo}</span>
                <span className={cn('mt-1 block text-muted-foreground', opcao.amostra)}>
                  OS #1042 · Laser
                </span>
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

export default FontSizeSettings;