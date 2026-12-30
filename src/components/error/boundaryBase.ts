import { Component, ErrorInfo, ReactNode } from 'react';

/**
 * A.18.85: a captura de erro estava copiada nas cinco boundaries do sistema
 * (global, rota, secao, widget e autenticacao), cada uma com um conjunto
 * diferente de estado/reset. Esta base guarda so o que e igual em todas —
 * estado, reset por troca de chave e o nome do limite — e deixa cada variacao
 * escolher o fallback e a telemetria.
 */
export interface BoundaryBaseState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  /** A.18.86: codigo exibido ao usuario e gravado em `error_logs`. */
  codigoSuporte?: string;
}

export interface BoundaryBaseProps {
  children: ReactNode;
  /** Trocar a chave limpa o erro (ex.: navegacao para outra rota). */
  resetKey?: string;
  /** Nome exibido no diagnostico antes do nome padrao do limite. */
  componentName?: string;
}

export abstract class ErrorBoundaryBase<P extends BoundaryBaseProps = BoundaryBaseProps>
  extends Component<P, BoundaryBaseState> {
  protected abstract readonly defaultNome: string;

  public state: BoundaryBaseState = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): Partial<BoundaryBaseState> {
    return { hasError: true, error };
  }

  /** Nome do limite no diagnostico: `componentName` quando existir. */
  protected get nome(): string {
    return this.props.componentName || this.defaultNome;
  }

  public componentDidUpdate(prevProps: P): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.resetar();
    }
  }

  protected resetar = (): void => {
    this.setState({ hasError: false, error: null, errorInfo: null, codigoSuporte: undefined });
  };

  protected guardarInfo(errorInfo: ErrorInfo): void {
    this.setState({ errorInfo });
  }

  public render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return this.renderErro(this.state.error);
  }

  protected abstract renderErro(error: Error | null): ReactNode;
}
