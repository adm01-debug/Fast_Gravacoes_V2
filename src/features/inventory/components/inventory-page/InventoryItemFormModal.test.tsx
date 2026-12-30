import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import React from 'react';
import { InventoryItemFormModal } from './InventoryItemFormModal';

const { infoSpy } = vi.hoisted(() => ({ infoSpy: vi.fn() }));
vi.mock('sonner', () => ({ toast: { info: (...a: unknown[]) => infoSpy(...a), success: vi.fn(), error: vi.fn() } }));

const dirtySpy = vi.fn();
vi.mock('@/contexts/DirtyFormContext', () => ({
  useDirtyForm: (dirty: boolean) => dirtySpy(dirty),
}));

// A.18.122: o modal passou a gravar rascunho por usuario (useFormDraft le
// `user.id`), entao o teste fixa a conta em vez de depender do AuthProvider.
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'usuario-de-teste' } }),
}));

const onSubmit = vi.fn();
const onOpenChange = vi.fn();

const abrir = () =>
  render(
    <InventoryItemFormModal open onOpenChange={onOpenChange} onSubmit={onSubmit} isSubmitting={false} />,
  );

describe('InventoryItemFormModal (etapa 280)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dirtySpy.mockClear();
    // A.18.122: o modal grava rascunho; sem limpar, o teste seguinte abre com o
    // que o anterior digitou.
    localStorage.clear();
    onSubmit.mockResolvedValue('item-novo');
  });

  it('nao pede saldo: o campo de estoque atual nao existe no formulario', () => {
    abrir();

    expect(screen.getByLabelText('Nome')).toBeInTheDocument();
    expect(screen.getByLabelText('Unidade')).toBeInTheDocument();
    expect(screen.getByLabelText('Estoque mínimo')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Estoque atual/i)).toBeNull();
    expect(screen.getByText(/começa em zero e sobe pelas movimentações/i)).toBeInTheDocument();
  });

  it('envia o cadastro e fecha o modal', async () => {
    abrir();

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Tinta plastisol branca' } });
    fireEvent.change(screen.getByLabelText('Unidade'), { target: { value: 'kg' } });
    fireEvent.change(screen.getByLabelText('Estoque mínimo'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Preço por unidade (R$)'), { target: { value: '32.5' } });
    fireEvent.click(screen.getByRole('button', { name: /Cadastrar item/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      name: 'Tinta plastisol branca',
      category: 'ink',
      unit: 'kg',
      min_stock_level: 5,
      price_per_unit: 32.5,
    });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it('nao envia sem nome e mostra a mensagem do campo', async () => {
    abrir();

    fireEvent.change(screen.getByLabelText('Unidade'), { target: { value: 'kg' } });
    fireEvent.click(screen.getByRole('button', { name: /Cadastrar item/i }));

    await waitFor(() => expect(screen.getByText('Dê um nome com pelo menos 2 letras')).toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('nao envia com estoque minimo negativo (o proprio campo recusa com min=0)', async () => {
    abrir();

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Tela 120' } });
    fireEvent.change(screen.getByLabelText('Unidade'), { target: { value: 'un' } });
    fireEvent.change(screen.getByLabelText('Estoque mínimo'), { target: { value: '-3' } });
    fireEvent.click(screen.getByRole('button', { name: /Cadastrar item/i }));

    await waitFor(() => expect(onSubmit).not.toHaveBeenCalled());
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('valor acima do teto cai na validacao do esquema, com a mensagem na tela', async () => {
    abrir();

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Tela 120' } });
    fireEvent.change(screen.getByLabelText('Unidade'), { target: { value: 'un' } });
    fireEvent.change(screen.getByLabelText('Preço por unidade (R$)'), { target: { value: '2000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Cadastrar item/i }));

    await waitFor(() => expect(screen.getByText('Valor acima do limite')).toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

// Etapa 281 (editar): o mesmo modal passa a corrigir um item existente. Sem a
// prop `item` nada mudou para o cadastro; com ela o formulario abre preenchido
// e o botao salva em vez de cadastrar.
describe('InventoryItemFormModal (etapa 281 — edicao)', () => {
  const ITEM = {
    id: 'item-1',
    name: 'Tinta Azul',
    category: 'ink',
    current_stock: 10,
    unit: 'L',
    min_stock_level: 5,
    location: 'A1',
    specification: 'Premium',
    price_per_unit: 50,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    onSubmit.mockResolvedValue('item-1');
  });

  const abrirEdicao = () =>
    render(
      <InventoryItemFormModal
        open
        onOpenChange={onOpenChange}
        onSubmit={onSubmit}
        isSubmitting={false}
        item={ITEM as never}
      />,
    );

  it('abre preenchido com os dados do item, e nao em branco', () => {
    abrirEdicao();

    expect(screen.getByText('Editar item de estoque')).toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toHaveValue('Tinta Azul');
    expect(screen.getByLabelText('Unidade')).toHaveValue('L');
    expect(screen.getByLabelText('Estoque mínimo')).toHaveValue(5);
    expect(screen.getByLabelText('Local (opcional)')).toHaveValue('A1');
    expect(screen.getByRole('button', { name: /Salvar alterações/i })).toBeInTheDocument();
  });

  it('o saldo continua fora do formulario na edicao', () => {
    abrirEdicao();

    expect(screen.queryByLabelText(/Estoque atual/i)).toBeNull();
    expect(screen.getByText(/saldo não muda aqui/i)).toBeInTheDocument();
  });

  it('salva so os campos de catalogo, com o valor corrigido', async () => {
    abrirEdicao();

    fireEvent.change(screen.getByLabelText('Estoque mínimo'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar alterações/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      name: 'Tinta Azul',
      unit: 'L',
      min_stock_level: 8,
      location: 'A1',
    });
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('current_stock');
  });

  it('recusa salvar com o nome apagado', async () => {
    abrirEdicao();

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar alterações/i }));

    expect(await screen.findByText(/pelo menos 2 letras/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it('avisa o guarda de saida so depois que o usuario digita algo (A.18.43)', async () => {
    abrir();

    expect(dirtySpy).not.toHaveBeenCalledWith(true);

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Tinta base agua' } });

    await waitFor(() => expect(dirtySpy).toHaveBeenCalledWith(true));
  });
});

describe('InventoryItemFormModal (A.18.122 ? rascunho do cadastro)', () => {
  const CHAVE = 'fg-form-draft:inventory-item:v1:usuario-de-teste';

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    onSubmit.mockResolvedValue('item-novo');
  });

  it('devolve o que estava sendo digitado quando o modal reabre', () => {
    localStorage.setItem(
      CHAVE,
      JSON.stringify({
        values: {
          name: 'Tinta base agua',
          category: 'ink',
          unit: 'L',
          min_stock_level: 3,
          price_per_unit: 18,
          location: 'Prateleira B1',
          specification: '',
        },
        saved_at: '2026-12-15T10:00:00.000Z',
      }),
    );

    abrir();

    expect(screen.getByLabelText('Nome')).toHaveValue('Tinta base agua');
    expect(screen.getByLabelText('Unidade')).toHaveValue('L');
    expect(screen.getByLabelText('Local (opcional)')).toHaveValue('Prateleira B1');
  });

  it('oferece Descartar no aviso de rascunho restaurado e limpa o formulario', async () => {
    localStorage.setItem(
      CHAVE,
      JSON.stringify({
        values: {
          name: 'Tinta base agua',
          category: 'ink',
          unit: 'L',
          min_stock_level: 3,
          price_per_unit: 18,
          location: 'Prateleira B1',
          specification: '',
        },
        saved_at: '2026-12-15T10:00:00.000Z',
      }),
    );

    abrir();
    const chamada = infoSpy.mock.calls.find((c) => String(c[0]).includes('Rascunho restaurado'));
    expect(chamada).toBeTruthy();
    const acao = (chamada![1] as { action?: { label: string; onClick: () => void } }).action;
    expect(acao?.label).toBe('Descartar');

    act(() => {
      acao!.onClick();
    });

    expect(localStorage.getItem(CHAVE)).toBeNull();
    expect(screen.getByLabelText('Nome')).toHaveValue('');
  });

  it('descarta o rascunho depois que o item e cadastrado', async () => {
    // Roda em arquivo isolado: os testes de edicao anteriores deixam o <body>
    // com aria-hidden, e sem ele o Radix nao libera o conteudo do dialogo.
    localStorage.setItem(
      CHAVE,
      JSON.stringify({
        values: {
          name: 'Tinta base agua',
          category: 'ink',
          unit: 'L',
          min_stock_level: 3,
          price_per_unit: 18,
          location: '',
          specification: '',
        },
        saved_at: '2026-12-15T10:00:00.000Z',
      }),
    );

    abrir();

    await waitFor(() => {
      const minimo = document.querySelector<HTMLInputElement>('input[name="min_stock_level"]');
      expect(minimo).not.toBeNull();
      expect(minimo).toHaveValue(3);
    });
    fireEvent.click(screen.getByRole('button', { name: /Cadastrar item/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });
});
