import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const resposta = vi.hoisted(() => ({
  current: { data: [] as unknown[], error: null as null | { message: string } },
}));

vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const consulta = {
        select: () => consulta,
        order: () => consulta,
        range: () => Promise.resolve(resposta.current),
      };
      return consulta;
    },
  },
}));

import { SupplyChainPanel } from './SupplyChainPanel';

const item = (
  name: string,
  current_stock: number,
  min_stock_level: number,
  days_of_supply: number | null = null
) => ({
  id: name,
  name,
  current_stock,
  min_stock_level,
  unit: 'un',
  location: null,
  days_of_supply,
});

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SupplyChainPanel />
    </QueryClientProvider>
  );
}

describe('SupplyChainPanel — estoque crítico', () => {
  beforeEach(() => {
    resposta.current = { data: [], error: null };
  });

  // Antes o `error` da query era descartado: a falha de leitura virava lista
  // vazia e o painel seguia exibindo o rodapé de resiliência como se a cadeia
  // estivesse saudável.
  it('avisa quando a leitura do estoque falha, sem fingir cadeia saudável', async () => {
    resposta.current = { data: [], error: { message: 'permission denied' } };

    renderPanel();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Falha ao carregar o estoque/i);
    });
    expect(screen.queryByText(/abaixo do mínimo/i)).toBeNull();
    expect(screen.queryByText(/Nenhum item de estoque cadastrado/i)).toBeNull();
  });

  // O `.order('current_stock')` elegia o menor estoque absoluto: um insumo com
  // 5 de 2 mínimos (sobrando) passava na frente de um com 400 de 1000 (faltando
  // 600), e o gestor comprava o item errado.
  it('ordena pelo déficit contra o mínimo, não pelo estoque absoluto', async () => {
    resposta.current = {
      data: [
        item('Tinta Azul', 5, 2, 30),
        item('Papel Transfer', 400, 1000, 3),
        item('Caneca Branca', 50, 120, 10),
      ],
      error: null,
    };

    renderPanel();

    await waitFor(() => {
      expect(screen.getByText('Papel Transfer')).toBeInTheDocument();
    });

    const nomes = Array.from(document.querySelectorAll('span.text-\\[10px\\].font-black')).map(
      el => el.textContent
    );
    expect(nomes).toEqual(['Papel Transfer', 'Caneca Branca', 'Tinta Azul']);
    expect(screen.getByText(/2 de 3 itens abaixo do mínimo/)).toBeInTheDocument();
  });

  // Fornecedor, ETA e "Resiliência Operacional: 98%" não existem em nenhuma
  // tabela: eram literais do componente.
  it('não exibe fornecedor, ETA nem percentual inventados', async () => {
    resposta.current = { data: [item('Tinta Azul', 1, 10, 2)], error: null };

    renderPanel();

    await waitFor(() => {
      expect(screen.getByText('Tinta Azul')).toBeInTheDocument();
    });

    expect(screen.queryByText(/Provedor/i)).toBeNull();
    expect(screen.queryByText(/EM TRÂNSITO/i)).toBeNull();
    expect(screen.queryByText(/98%/)).toBeNull();
    expect(screen.queryByText(/RECOMPRA IA/i)).toBeNull();
    expect(screen.queryByText(/SCM IA/i)).toBeNull();
    expect(screen.queryByText(/Cadeia Global/i)).toBeNull();
    // Em troca, os números reais da linha.
    expect(screen.getByText(/mín\. 10/)).toBeInTheDocument();
    expect(screen.getByText(/2 dias de estoque/)).toBeInTheDocument();
  });

  // O gatilho `tr_calculate_days_of_supply` grava 999 em todo item sem consumo
  // medido, sobrescrevendo o null da edge function. A tela testava só null:
  // insumo sem histórico aparecia como "999 dias de estoque · ESTOQUE OK".
  it('trata o 999 do gatilho como sem consumo medido, não como três anos de estoque', async () => {
    resposta.current = { data: [item('Caneca Branca', 50, 10, 999)], error: null };

    renderPanel();

    await waitFor(() => {
      expect(screen.getByText('Caneca Branca')).toBeInTheDocument();
    });

    expect(screen.getByText(/sem consumo medido/i)).toBeInTheDocument();
    expect(screen.queryByText(/999 dias de estoque/)).toBeNull();
    expect(screen.queryByText('ESTOQUE OK')).toBeNull();
    expect(screen.getByText('SEM CONSUMO')).toBeInTheDocument();
  });

  // FLOOR no gatilho + coluna integer transformam 0,5 dia em 0: a tela dizia
  // "0 dias de estoque", que se lê como saldo zerado.
  it('mostra cobertura menor que um dia em vez de "0 dias de estoque"', async () => {
    resposta.current = { data: [item('Tinta Azul', 8, 5, 0)], error: null };

    renderPanel();

    await waitFor(() => {
      expect(screen.getByText('Tinta Azul')).toBeInTheDocument();
    });

    expect(screen.getByText(/menos de 1 dia de estoque/i)).toBeInTheDocument();
    expect(screen.queryByText(/0 dias de estoque/)).toBeNull();
    expect(screen.getByText('REPOR')).toBeInTheDocument();
  });

  // Com saldo zerado e consumo medido o gatilho grava FLOOR(0/x) = 0: dizer
  // "menos de 1 dia de estoque" afirmaria que ainda há cobertura.
  it('mantém "0 dias de estoque" quando o saldo está zerado', async () => {
    resposta.current = { data: [item('Verniz Fosco', 0, 5, 0)], error: null };

    renderPanel();

    await waitFor(() => {
      expect(screen.getByText('Verniz Fosco')).toBeInTheDocument();
    });

    expect(screen.getByText(/0 dias de estoque/)).toBeInTheDocument();
    expect(screen.queryByText(/menos de 1 dia/i)).toBeNull();
  });

  it('mostra estado vazio quando não há item cadastrado', async () => {
    renderPanel();

    await waitFor(() => {
      expect(screen.getByText(/Nenhum item de estoque cadastrado/i)).toBeInTheDocument();
    });
  });
});
