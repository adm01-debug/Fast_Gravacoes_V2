import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import type { ABCActivity, ABCActivityRate, ABCCostPool } from '@/hooks/abc/types';

const toastError = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    error: (...a: unknown[]) => toastError(...a),
    success: (...a: unknown[]) => undefined,
  },
}));

import { ABCActivityRatesCard } from './ABCActivityRatesCard';

const atividade: ABCActivity = {
  id: 'act-1',
  name: 'Gravação laser',
  description: 'Gravação em metal',
  cost_driver: 'machine_hours',
  technique_id: null,
  is_active: true,
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
};

const pool: ABCCostPool = {
  id: 'pool-1',
  name: 'Energia',
  description: null,
  pool_type: 'indirect',
  monthly_budget: 1000,
  is_active: true,
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
};

// Período amplo para cobrir o mês corrente qualquer que seja a data do teste.
const taxaExistente = (rate: number): ABCActivityRate => ({
  id: 'rate-1',
  activity_id: 'act-1',
  cost_pool_id: 'pool-1',
  rate_per_unit: rate,
  period_start: '2000-01-01',
  period_end: '2999-12-31',
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
});

describe('ABCActivityRatesCard', () => {
  beforeEach(() => {
    toastError.mockClear();
  });

  it('sem pool de custo não grava e mantém o editor aberto', () => {
    const onUpdateRate = vi.fn();
    render(
      <ABCActivityRatesCard
        activities={[atividade]}
        costPools={[pool]}
        activityRates={[]}
        onUpdateRate={onUpdateRate}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /configurar/i }));
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '12.5' } });

    const salvar = screen.getByRole('button', { name: 'Salvar taxa' });
    expect(salvar).toBeDisabled();

    fireEvent.click(salvar);

    expect(onUpdateRate).not.toHaveBeenCalled();
    // Editor continua aberto: o usuário não é levado a achar que gravou.
    expect(screen.getByPlaceholderText('0.00')).toBeInTheDocument();
  });

  it('taxa vazia mostra erro, não grava e mantém o editor aberto', () => {
    const onUpdateRate = vi.fn();
    render(
      <ABCActivityRatesCard
        activities={[atividade]}
        costPools={[pool]}
        activityRates={[taxaExistente(3)]}
        onUpdateRate={onUpdateRate}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /configurar/i }));
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar taxa' }));

    expect(onUpdateRate).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith('Informe uma taxa por unidade válida (zero ou maior).');
    expect(screen.getByPlaceholderText('0.00')).toBeInTheDocument();
  });

  // Zero já era aceito antes do fix ("0" é truthy): este teste é guarda de regressão
  // para a validação nova não passar a rejeitar taxa zero.
  it('taxa zero é gravada', () => {
    const onUpdateRate = vi.fn();
    render(
      <ABCActivityRatesCard
        activities={[atividade]}
        costPools={[pool]}
        activityRates={[taxaExistente(0)]}
        onUpdateRate={onUpdateRate}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /configurar/i }));
    expect(screen.getByPlaceholderText('0.00')).toHaveValue(0);

    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar taxa' }));

    expect(toastError).not.toHaveBeenCalled();
    expect(onUpdateRate).toHaveBeenCalledWith(
      expect.objectContaining({
        activity_id: 'act-1',
        cost_pool_id: 'pool-1',
        rate_per_unit: 0,
      })
    );
    // Sucesso fecha o editor: é o que distingue gravar de recusar.
    expect(screen.queryByPlaceholderText('0.00')).not.toBeInTheDocument();
  });

  it('taxa negativa mostra erro, não grava e mantém o editor aberto', () => {
    const onUpdateRate = vi.fn();
    render(
      <ABCActivityRatesCard
        activities={[atividade]}
        costPools={[pool]}
        activityRates={[taxaExistente(3)]}
        onUpdateRate={onUpdateRate}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /configurar/i }));
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '-5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar taxa' }));

    expect(onUpdateRate).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith('Informe uma taxa por unidade válida (zero ou maior).');
    expect(screen.getByPlaceholderText('0.00')).toBeInTheDocument();
  });
});
