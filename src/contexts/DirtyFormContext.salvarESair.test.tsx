import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { DirtyGuardProvider, useDirtyForm, useDirtyGuard } from './DirtyFormContext';

/**
 * A.18.129 — o diálogo de saída só oferecia "Continuar editando" e "Sair sem
 * salvar": quem estava preenchendo uma OS longa perdia tudo ao trocar de tela.
 * A página que sabe salvar agora registra `onSave` e o diálogo mostra
 * "Salvar e sair"; a navegação pendente só acontece se o salvamento confirmar.
 */
function Formulario({ onSave }: { onSave?: () => Promise<boolean> }) {
  useDirtyForm(true, undefined, onSave);
  const { confirmIfDirty } = useDirtyGuard();
  const navigate = useNavigate();
  return (
    <button onClick={() => confirmIfDirty(() => navigate('/destino'))}>sair</button>
  );
}

const montar = (onSave?: () => Promise<boolean>) =>
  render(
    <MemoryRouter initialEntries={['/form']}>
      <DirtyGuardProvider>
        <Formulario onSave={onSave} />
        <span>formulario</span>
      </DirtyGuardProvider>
    </MemoryRouter>,
  );

describe('guarda de formulário sujo — Salvar e sair (A.18.129)', () => {
  it('sem salvamento disponível mantém apenas as duas saídas originais', () => {
    montar();
    fireEvent.click(screen.getByText('sair'));
    expect(screen.queryByText('Salvar e sair')).toBeNull();
    expect(screen.getByText('Sair sem salvar')).toBeTruthy();
  });

  it('salva antes de sair quando o salvamento dá certo', async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    montar(onSave);
    fireEvent.click(screen.getByText('sair'));
    fireEvent.click(screen.getByText('Salvar e sair'));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByText('Salvar e sair')).toBeNull());
  });

  it('não sai quando o salvamento falha — o formulário continua na tela', async () => {
    const onSave = vi.fn().mockResolvedValue(false);
    montar(onSave);
    fireEvent.click(screen.getByText('sair'));
    fireEvent.click(screen.getByText('Salvar e sair'));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Salvar e sair')).toBeTruthy();
  });
});
