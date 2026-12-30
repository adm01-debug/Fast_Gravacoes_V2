import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouteErrorBoundary } from './RouteErrorBoundary';
import { SectionErrorBoundary } from '@/components/ui/section-error-boundary';

// A.18.85: as cinco boundaries dividem a mesma base; o reset por chave e o
// estado de erro vem dela, nao de copias por arquivo.

function Quebra(): never {
  throw new Error('falhou de proposito');
}

function Tela({ chave, quebrar }: { chave: string; quebrar: boolean }) {
  return (
    <RouteErrorBoundary resetKey={chave}>
      {quebrar ? <Quebra /> : <p>tela {chave}</p>}
    </RouteErrorBoundary>
  );
}

describe('base unica das boundaries (A.18.85)', () => {
  it('rota: trocar a chave limpa o erro sem recarregar', () => {
    const consoleError = console.error;
    console.error = () => undefined;
    try {
      const { rerender } = render(
        <QueryClientProvider client={new QueryClient()}>
          <Tela chave="a" quebrar />
        </QueryClientProvider>,
      );
      expect(screen.getByText('Esta tela não carregou')).toBeTruthy();
      rerender(
        <QueryClientProvider client={new QueryClient()}>
          <Tela chave="b" quebrar={false} />
        </QueryClientProvider>,
      );
      expect(screen.getByText('tela b')).toBeTruthy();
    } finally {
      console.error = consoleError;
    }
  });

  it('secao: mantem o resto da pagina e permite tentar de novo', () => {
    const consoleError = console.error;
    console.error = () => undefined;
    try {
      render(
        <div>
          <p>resto da tela</p>
          <SectionErrorBoundary section="Indicadores">
            <Quebra />
          </SectionErrorBoundary>
        </div>,
      );
      expect(screen.getByText('resto da tela')).toBeTruthy();
      expect(screen.getByText('Erro em "Indicadores"')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeTruthy();
    } finally {
      console.error = consoleError;
    }
  });
});
