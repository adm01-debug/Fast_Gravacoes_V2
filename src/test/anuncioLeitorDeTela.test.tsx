import { describe, it, expect } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { AccessibilityProvider } from '@/components/accessibility/AccessibilityProvider';
import { usePageTitle } from '@/hooks/usePageTitle';

/**
 * Etapa 199 — o sistema não anunciava nada para leitor de tela.
 *
 * O `AccessibilityProvider` já estava montado em `main.tsx:80` e já renderizava
 * as duas live regions (`role="status"` polite e `role="alert"` assertive), mas
 * **nenhum arquivo do repositório chamava `announce`** — o `useLiveAnnounce`
 * tinha zero chamadores. Então as regiões existiam vazias e quem usa leitor de
 * tela não era avisado de nada.
 *
 * Numa aplicação de página única a troca de rota não recarrega a página: o
 * leitor não percebe que a tela mudou, e mudar o `<title>` não é anunciado.
 * Este teste prende o anúncio ao ponto que roda a cada troca de rota.
 */
function Tela() {
  usePageTitle();
  const navigate = useNavigate();
  return <button onClick={() => navigate('/tpm')}>ir para TPM</button>;
}

const montar = (rota: string) =>
  render(
    <AccessibilityProvider>
      <MemoryRouter initialEntries={[rota]}>
        <Routes>
          <Route path="/kanban" element={<Tela />} />
          <Route path="/tpm" element={<Tela />} />
        </Routes>
      </MemoryRouter>
    </AccessibilityProvider>,
  );

describe('anúncio para leitor de tela na troca de tela', () => {
  it('anuncia o nome da tela na região polite ao abrir', () => {
    montar('/kanban');
    expect(screen.getByRole('status')).toHaveTextContent('Kanban');
  });

  it('anuncia a tela nova depois de navegar', async () => {
    montar('/kanban');
    expect(screen.getByRole('status')).toHaveTextContent('Kanban');

    await act(async () => {
      screen.getByRole('button', { name: /ir para TPM/i }).click();
    });

    expect(screen.getByRole('status')).toHaveTextContent('TPM');
  });

  it('o anúncio é polite, não assertive: não interrompe a leitura em curso', () => {
    montar('/kanban');
    // role="alert" é a região assertive; navegação não é urgência.
    expect(screen.getByRole('alert')).toHaveTextContent('');
  });

  it('o título da aba continua com o nome do sistema', () => {
    montar('/tpm');
    expect(document.title).toBe('TPM | FAST GRAVAÇÕES');
  });
});
