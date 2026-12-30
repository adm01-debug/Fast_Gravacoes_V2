import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { logger } from '@/lib/logger';

interface Props {
  children: ReactNode;
  /** Chave que muda a cada navegação: trocar de rota limpa o erro da anterior. */
  resetKey?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * A.18.51: uma tela que quebra não derruba o app inteiro nem trava a navegação.
 * Fica dentro da rota, então o menu lateral continua funcionando.
 */
export class RouteErrorBoundary extends Component<Props, State> {
  public static readonly displayName = 'RouteErrorBoundary';
  public state: State = { hasError: false, error: null };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error(
      `[RouteErrorBoundary] tela quebrada em ${this.props.resetKey ?? 'rota desconhecida'}: ${info.componentStack ?? ''}`,
      error,
    );
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  public render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <Card className="w-full max-w-md border-destructive/20">
          <CardHeader className="text-center pb-2">
            <div className="mx-auto w-14 h-14 rounded-full bg-destructive/10 flex items-center justify-center mb-3">
              <AlertTriangle className="h-7 w-7 text-destructive" />
            </div>
            <CardTitle className="text-xl font-bold">Esta tela não carregou</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-center">
            <p className="text-sm text-muted-foreground">
              As outras telas e o menu continuam funcionando. Nada do que já estava salvo foi alterado.
            </p>
            {this.state.error?.message && (
              <p className="rounded-lg bg-muted/50 p-3 text-left text-xs font-mono text-muted-foreground break-words">
                {this.state.error.message}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-2 justify-center">
              <Button variant="outline" onClick={() => window.history.back()}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Voltar
              </Button>
              <Button onClick={this.handleRetry}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Tentar de novo
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }
}
