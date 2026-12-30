import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CodeBlock } from '@/components/ui/code-block';
import { BackButton } from '@/components/navigation/BackButton';
import { PageHeader } from '@/components/layout/PageHeader';
import { ArrowLeft } from 'lucide-react';

/**
 * A.18.62 — o padrão real de navegação do sistema não estava documentado:
 * cada tela inventava seu "Voltar" e seu título. Desde a unificação
 * (A.18.23-A.18.34) existe uma implementação única, e esta seção mostra
 * como usá-la.
 */
export function PadraoVoltarExamples() {
  return (
    <Card className="card-interactive card-shine">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ArrowLeft className="h-5 w-5 text-primary" />
          Voltar e cabeçalho de tela
        </CardTitle>
        <CardDescription>
          O "Voltar" e o nome da tela têm uma fonte só — não crie um botão nem um título local.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Voltar padrão</h4>
          <BackButton />
          <p className="text-sm text-muted-foreground">
            Respeita o formulário em edição, registra a origem do clique e leva ao grupo lógico da tela.
          </p>
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Em kiosk</h4>
          <BackButton variant="kiosk" sempreVisivel label="Sair do Kiosk" fallbackTo="/operator" />
          <p className="text-sm text-muted-foreground">
            Alvo maior e sempre visível: no chão de fábrica o operador está de luva e a mão em movimento.
          </p>
        </div>

        <div className="space-y-3 pt-4 border-t">
          <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Cabeçalho</h4>
          <p className="text-sm text-muted-foreground">
            O título da tela usa o mesmo nome do menu e da aba do navegador, vindo de <code>src/lib/routeLabels.ts</code>.
          </p>
          <PageHeader title="Nova Ordem de Serviço" description="Cadastre um novo job de produção" />
        </div>

        <div className="space-y-4 pt-4 border-t">
          <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Exemplos de Código</h4>
          <CodeBlock
            label="Voltar"
            code={`import { useBackNavigation } from '@/hooks/use-back-navigation';

const { voltar, canGoBack } = useBackNavigation({ fallbackTo: '/', origin: 'button' });`}
          />
          <CodeBlock
            label="Nome da tela"
            code={`import { ROUTE_LABELS } from '@/lib/routeLabels';

// Rota nova? Registre o rótulo lá — o teste routeLabels.test.ts cobra.`}
          />
        </div>
      </CardContent>
    </Card>
  );
}
