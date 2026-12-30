import { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from "lucide-react";
<<<<<<< HEAD
import { registrarErroNoBanco, reportarErroDeBoundary } from "@/components/error/boundaryTelemetry";
import { ErrorBoundaryBase } from "@/components/error/boundaryBase";
=======
import i18n from "@/i18n";
import { gerarCodigoDeSuporte, registrarErroNoBanco, reportarErroDeBoundary } from "@/components/error/boundaryTelemetry";
>>>>>>> origin/main
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface Props {
  children: ReactNode;
}

<<<<<<< HEAD
export class AuthErrorBoundary extends ErrorBoundaryBase<Props> {
=======
interface State {
  hasError: boolean;
  error: Error | null;
  codigoSuporte?: string;
}

export class AuthErrorBoundary extends Component<Props, State> {
>>>>>>> origin/main
  public static readonly displayName = 'AuthErrorBoundary';
  protected readonly defaultNome = 'AuthErrorBoundary';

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
    this.resetar();
    window.location.reload();
  };

<<<<<<< HEAD
  protected renderErro(): ReactNode {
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
=======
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
>>>>>>> origin/main

            <Button
              onClick={this.handleReset}
              className="w-full flex items-center justify-center gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Tentar novamente
            </Button>

<<<<<<< HEAD
            <p className="text-xs text-muted-foreground pt-2">
              Se o problema persistir, por favor limpe o cache do seu navegador ou entre em contato com o suporte.
            </p>
=======
              <p className="text-xs text-muted-foreground pt-2">
                {i18n.t('errors.boundary.authHint')}
              </p>
            </div>
>>>>>>> origin/main
          </div>
        </div>
      </div>
    );
  }
}
