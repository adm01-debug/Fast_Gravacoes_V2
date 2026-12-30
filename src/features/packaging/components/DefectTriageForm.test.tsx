import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

/**
 * A triagem oferecia sempre os sete tipos de defeito do código, ignorando
 * `packaging_settings.defect_reasons`. Agora a lista do banco limita as opções e
 * o código só decide quando o banco não tem a lista.
 */

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../services/packagingService', () => ({ packagingService: { uploadDefectPhoto: vi.fn() } }));
// Select do Radix nao abre no jsdom: vira <select> nativo com o id do gatilho.
vi.mock('@/components/ui/select', async () => {
  const R = await import('react');
  type Kids = { children?: React.ReactNode };
  const Select = ({ value, onValueChange, children }: Kids & { value?: string; onValueChange?: (v: string) => void }) => {
    let id: string | undefined;
    R.Children.forEach(children, (c) => {
      if (R.isValidElement(c)) {
        const i = (c.props as { id?: string }).id;
        if (i) id = i;
      }
    });
    return (
      <select id={id} value={value} onChange={(e) => onValueChange?.(e.target.value)}>
        {children}
      </select>
    );
  };
  return {
    Select,
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: Kids) => <>{children}</>,
    SelectItem: ({ value, children }: Kids & { value: string }) => <option value={value}>{children}</option>,
  };
});

// A.18.122: o formulario passou a guardar rascunho por usuario; nos testes
// sem AuthProvider o hook devolve um usuario fixo.
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'inspetor-de-teste' } }),
}));

import { DefectTriageForm } from './DefectTriageForm';

const seletor = () => screen.getByLabelText('Tipo de defeito') as HTMLSelectElement;
const motivosNaTela = () =>
  Array.from(seletor().options)
    .map((o) => o.value)
    .filter(Boolean);

describe('DefectTriageForm — motivos de defeito', () => {
  it('oferece só os motivos configurados no banco', () => {
    render(
      <DefectTriageForm taskId="task-1" defectReasons={['scratch', 'color_deviation']} onSubmit={vi.fn()} />,
    );

    expect(motivosNaTela()).toEqual(['color_deviation', 'scratch']);
  });

  it('troca o motivo selecionado quando o default sai da lista', () => {
    render(<DefectTriageForm taskId="task-1" defectReasons={['scratch']} onSubmit={vi.fn()} />);

    expect(seletor().value).toBe('scratch');
  });

  it('sem lista no banco, oferece todos os tipos conhecidos', () => {
    render(<DefectTriageForm taskId="task-1" onSubmit={vi.fn()} />);

    expect(motivosNaTela()).toHaveLength(7);
    expect(seletor().value).toBe('other');
  });
});
