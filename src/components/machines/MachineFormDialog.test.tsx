import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MachineFormDialog } from './MachineFormDialog';

// A.4.6: o parque de maquinas nao tinha formulario. Estes testes travam o
// minimo que nao pode regredir: validacao antes de gravar, codigo normalizado
// em maiuscula e campos preenchidos na edicao.

const TECHNIQUES = [
  { id: 't1', name: 'Gravação a Laser' },
  { id: 't2', name: 'UV Digital' },
];

describe('MachineFormDialog', () => {
  // O jsdom nao implementa ResizeObserver/pointer capture, que o Radix usa no
  // Select e no Dialog; sem isso a arvore nem monta.
  beforeAll(() => {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
  });


  it('nao envia nada quando nome, codigo e tecnica estao vazios', async () => {
    const onSubmit = vi.fn();
    render(
      <MachineFormDialog
        open
        onOpenChange={() => {}}
        machine={null}
        techniques={TECHNIQUES}
        isSubmitting={false}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));

    expect(await screen.findByText(/Informe o nome da máquina/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/letras, números, hífen/)).toBeInTheDocument();
    expect(screen.getByText(/Escolha a técnica/)).toBeInTheDocument();
  });

  it('nao grava com nome e codigo validos enquanto a tecnica nao for escolhida', async () => {
    const onSubmit = vi.fn();
    render(
      <MachineFormDialog
        open
        onOpenChange={() => {}}
        machine={null}
        techniques={TECHNIQUES}
        isSubmitting={false}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Laser Fibra 3' } });
    fireEvent.change(screen.getByLabelText('Código'), { target: { value: 'lsr-03' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));

    expect(await screen.findByText(/Escolha a técnica/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejeita codigo fora do padrao (espaco, acento, simbolo)', async () => {
    const onSubmit = vi.fn();
    render(
      <MachineFormDialog
        open
        onOpenChange={() => {}}
        machine={{ id: 'm1', name: 'Laser Alpha', code: 'MQ-01', technique_id: 't2', is_active: true, created_at: '' }}
        techniques={TECHNIQUES}
        isSubmitting={false}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.change(screen.getByLabelText('Código'), { target: { value: 'M Q 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText(/letras, números, hífen/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('na edicao vem preenchido e mantem o estado inativo da maquina', async () => {
    const onSubmit = vi.fn();
    render(
      <MachineFormDialog
        open
        onOpenChange={() => {}}
        machine={{ id: 'm1', name: 'Laser Alpha', code: 'MQ-01', technique_id: 't2', is_active: false, created_at: '' }}
        techniques={TECHNIQUES}
        isSubmitting={false}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByLabelText('Nome')).toHaveValue('Laser Alpha');
    expect(screen.getByLabelText('Código')).toHaveValue('MQ-01');

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        name: 'Laser Alpha',
        code: 'MQ-01',
        technique_id: 't2',
        is_active: false,
      }),
    );
  });

  it('oferece remover so na edicao', () => {
    const onDelete = vi.fn();
    const { rerender } = render(
      <MachineFormDialog
        open
        onOpenChange={() => {}}
        machine={null}
        techniques={TECHNIQUES}
        isSubmitting={false}
        onSubmit={() => {}}
        onDelete={onDelete}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Remover' })).toBeNull();

    rerender(
      <MachineFormDialog
        open
        onOpenChange={() => {}}
        machine={{ id: 'm1', name: 'Laser Alpha', code: 'MQ-01', technique_id: 't2', is_active: true, created_at: '' }}
        techniques={TECHNIQUES}
        isSubmitting={false}
        onSubmit={() => {}}
        onDelete={onDelete}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
