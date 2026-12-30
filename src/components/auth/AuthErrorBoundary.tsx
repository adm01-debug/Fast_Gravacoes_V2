import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from "lucide-react";
import i18n from "@/i18n";
import { gerarCodigoDeSuporte, registrarErroNoBanco, reportarErroDeBoundary } from "@/components/error/boundaryTelemetry";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  codigoSuporte?: string;
}

export class AuthErrorBoundary extends Component<Props, State> {
  public static readonly displayName = 'AuthErrorBoundary';
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // A.18b.38 — canal único de telemetria (Sentry + logger + monitoring) e a
    // gravação em `error_logs` deixam de ser código repetido neste limite.
    // A.18.86: codigo de suporte exibido na tela e gravado no mesmo registro.
    const codigoSuporte = gerarCodigoDeSuporte();
    this.setState({ codigoSuporte });
    reportarErroDeBoundary('auth-error-boundary', error, errorInfo);
    void registrarErroNoBanco('AuthErrorBoundary', error, errorInfo, { codigoSuporte });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-background">
          <div className="max-w-md w-full space-y-4">
            <Alert variant="destructive" className="border-2">
              <AlertTriangle className="h-5 w-5" />
              <AlertTitle className="text-lg font-bold">{i18n.t('errors.boundary.authTitle')}</AlertTitle>
              <AlertDescription className="mt-2">
                {i18n.t('errors.boundary.authDesc')}
              </AlertDescription>
            </Alert>

            <div className="bg-card border rounded-lg p-6 shadow-sm space-y-4 text-center">
              {this.state.codigoSuporte && (
                <p className="text-xs font-mono text-muted-foreground" data-testid="codigo-suporte">
                  {i18n.t('errors.boundary.supportCode', { code: this.state.codigoSuporte })}
                </p>
              )}

              <Button
                onClick={this.handleReset}
                className="w-full flex items-center justify-center gap-2"
              >
                <RefreshCw className="h-4 w-4" />
                Tentar novamente
              </Button>

              <p className="text-xs text-muted-foreground pt-2">
                {i18n.t('errors.boundary.authHint')}
              </p>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
