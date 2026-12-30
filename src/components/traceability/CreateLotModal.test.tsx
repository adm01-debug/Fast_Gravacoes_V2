import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import React, { useState } from 'react';
import { CreateLotModal, type NewLotState } from './CreateLotModal';

const dirtySpy = vi.fn();
const descarte: { atual?: () => void } = {};
vi.mock('@/contexts/DirtyFormContext', () => ({
  useDirtyForm: (dirty: boolean, onDiscard?: () => void) => {
    descarte.atual = onDiscard;
    dirtySpy(dirty);
  },
}));

const EM_BRANCO: NewLotState = {
  lot_number: '',
  product_name: '',
  quantity: 0,
  job_id: '',
  production_date: '2026-01-10',
  expiration_date: '',
  notes: '',
};

function Harness({ inicial }: { inicial: NewLotState }) {
  const [newLot, setNewLot] = useState<NewLotState>(inicial);
  return (
    <CreateLotModal
      open
      onOpenChange={() => {}}
      newLot={newLot}
      setNewLot={setNewLot}
      jobs={[]}
      onCreateLot={() => {}}
      isPending={false}
      valorInicial={inicial}
    />
  );
}

describe('CreateLotModal (A.18.43)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dirtySpy.mockClear();
  });

  it('nao marca o formulario como sujo enquanto o lote esta em branco', () => {
    render(<Harness inicial={EM_BRANCO} />);

    expect(dirtySpy).not.toHaveBeenCalledWith(true);
  });

  it('marca como sujo ao digitar e volta a limpo quando o lote e descartado', async () => {
    render(<Harness inicial={EM_BRANCO} />);

    fireEvent.change(screen.getByLabelText(/mero do Lote/i), { target: { value: 'LOT-20260110-AB12' } });

    await waitFor(() => expect(dirtySpy).toHaveBeenCalledWith(true));

    act(() => descarte.atual?.());

    await waitFor(() => expect(screen.getByLabelText(/mero do Lote/i)).toHaveValue(''));
    expect(dirtySpy).toHaveBeenLastCalledWith(false);
  });
});
