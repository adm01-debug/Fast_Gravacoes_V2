import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { InventoryItemFormModal } from './InventoryItemFormModal';

const onSubmit = vi.fn();
const onOpenChange = vi.fn();

const abrir = () =>
  render(
    <InventoryItemFormModal open onOpenChange={onOpenChange} onSubmit={onSubmit} isSubmitting={false} />,
  );

describe('InventoryItemFormModal (etapa 280)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
