import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditorStepsSection } from './EditorStepsSection';
import type { TechnicalSheetStep } from '@/hooks/useTechnicalSheets';
import { ConfirmationProvider } from '@/contexts/ConfirmationContext';

const passos: TechnicalSheetStep[] = [
  {
    id: 'a1f3c2d4-0000-4000-8000-000000000001',
    technical_sheet_id: '9b7d1e55-0000-4000-8000-0000000000ff',
    step_number: 1,
    title: 'Limpar a tela',
    description: 'Desengraxar antes da emulsão',
    tips: null,
    warnings: null,
  },
  {
    id: 'a1f3c2d4-0000-4000-8000-000000000002',
    technical_sheet_id: '9b7d1e55-0000-4000-8000-0000000000ff',
    step_number: 7,
    title: 'Secagem com erro de digitao',
    description: 'Secar por 40 minutos',
    tips: 'Usar estufa',
    warnings: null,
  },
];

const renderSecao = (overrides: Partial<Parameters<typeof EditorStepsSection>[0]> = {}) => {
  const onUpdateStep = vi.fn().mockResolvedValue(undefined);
  const onDeleteStep = vi.fn();
  render(
    <EditorStepsSection
      steps={passos}
      sheetId="9b7d1e55-0000-4000-8000-0000000000ff"
      onAddStep={vi.fn().mockResolvedValue(undefined)}
      onUpdateStep={onUpdateStep}
      onDeleteStep={onDeleteStep}
      isAdding={false}
      isUpdating={false}
      {...overrides}
    />,
    { wrapper: ConfirmationProvider },
  );
  return { onUpdateStep, onDeleteStep };
};

describe('EditorStepsSection — edição de passo', () => {
  it('corrigir o texto de um passo chama a mutation com o id e preserva o step_number', async () => {
    const { onUpdateStep, onDeleteStep } = renderSecao();

    await userEvent.click(screen.getByLabelText('Editar passo 7: Secagem com erro de digitao'));

    const titulo = screen.getByLabelText('Título do passo');
    await userEvent.clear(titulo);
    await userEvent.type(titulo, 'Secagem');
    await userEvent.click(screen.getByRole('button', { name: /Salvar passo/ }));

    await waitFor(() => expect(onUpdateStep).toHaveBeenCalledTimes(1));
    expect(onUpdateStep).toHaveBeenCalledWith({
      id: 'a1f3c2d4-0000-4000-8000-000000000002',
      step_number: 7,
      title: 'Secagem',
      description: 'Secar por 40 minutos',
      tips: 'Usar estufa',
      warnings: null,
    });
    // O conserto não passa mais por apagar e recriar o passo.
    expect(onDeleteStep).not.toHaveBeenCalled();
  });

  it('sai do modo de edição depois de salvar', async () => {
    renderSecao();

    await userEvent.click(screen.getByLabelText('Editar passo 1: Limpar a tela'));
    expect(screen.getByLabelText('Título do passo')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Salvar passo/ }));

    await waitFor(() => expect(screen.queryByLabelText('Título do passo')).toBeNull());
  });

  it('cancelar descarta a edição sem chamar a mutation', async () => {
    const { onUpdateStep } = renderSecao();

    await userEvent.click(screen.getByLabelText('Editar passo 1: Limpar a tela'));
    await userEvent.type(screen.getByLabelText('Título do passo'), ' e secar');
    await userEvent.click(screen.getByRole('button', { name: /Cancelar/ }));

    expect(onUpdateStep).not.toHaveBeenCalled();
    expect(screen.getByText('Limpar a tela')).toBeInTheDocument();
  });

  it('não salva passo com título ou descrição vazios', async () => {
    const { onUpdateStep } = renderSecao();

    await userEvent.click(screen.getByLabelText('Editar passo 1: Limpar a tela'));
    await userEvent.clear(screen.getByLabelText('Descrição do passo'));
    await userEvent.click(screen.getByRole('button', { name: /Salvar passo/ }));

    expect(onUpdateStep).not.toHaveBeenCalled();
  });

  it('mantém o passo em edição e não estoura promessa quando a mutation falha', async () => {
    const onUpdateStep = vi.fn().mockRejectedValue(new Error('sem permissão de coordenador'));
    renderSecao({ onUpdateStep });

    await userEvent.click(screen.getByLabelText('Editar passo 1: Limpar a tela'));
    await userEvent.clear(screen.getByLabelText('Título do passo'));
    await userEvent.type(screen.getByLabelText('Título do passo'), 'Limpar e desengraxar');
    await userEvent.click(screen.getByRole('button', { name: /Salvar passo/ }));

    await waitFor(() => expect(onUpdateStep).toHaveBeenCalledTimes(1));
    // O texto digitado não se perde: a linha continua em edição depois do erro.
    expect(screen.getByLabelText('Título do passo')).toHaveValue('Limpar e desengraxar');
  });

  it('desabilita o salvar enquanto a mutation está em voo', async () => {
    renderSecao({ isUpdating: true });

    await userEvent.click(screen.getByLabelText('Editar passo 1: Limpar a tela'));

    expect(screen.getByRole('button', { name: /Salvando/ })).toBeDisabled();
  });
});
