import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from "lucide-react";
import { registrarErroNoBanco, reportarErroDeBoundary } from "@/components/error/boundaryTelemetry";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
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
    reportarErroDeBoundary('auth-error-boundary', error, errorInfo);
    void registrarErroNoBanco('AuthErrorBoundary', error, errorInfo);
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
              <AlertTitle className="text-lg font-bold">Ops! Algo deu errado</AlertTitle>
              <AlertDescription className="mt-2">
                Ocorreu um erro inesperado na tela de autenticação. Nossa equipe já foi notificada e estamos trabalhando para corrigir.
              </AlertDescription>
            </Alert>

            <div className="bg-card border rounded-lg p-6 shadow-sm space-y-4 text-center">
              <p className="text-sm text-muted-foreground italic">
                Ocorreu um erro inesperado na autenticação. Os detalhes foram registrados.
              </p>

              <Button
                onClick={this.handleReset}
                className="w-full flex items-center justify-center gap-2"
              >
                <RefreshCw className="h-4 w-4" />
                Tentar novamente
              </Button>

              <p className="text-xs text-muted-foreground pt-2">
                Se o problema persistir, por favor limpe o cache do seu navegador ou entre em contato com o suporte.
              </p>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
