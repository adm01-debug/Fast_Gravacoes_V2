import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

/**
 * O seletor de tipo de embalagem usava sempre a constante local DEFAULT_TYPES,
 * ignorando `packaging_settings.package_types`. Agora a lista do banco manda e a
 * constante só cobre o banco sem a linha de configuração.
 */

vi.mock('../hooks/useSoundFeedback', () => ({ useSoundFeedback: () => ({ playSound: vi.fn() }) }));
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

import { PackagingRegisterForm } from './PackagingRegisterForm';

const opcoes = () =>
  screen
    .getAllByRole('option', { hidden: true })
    .map((o) => (o as HTMLOptionElement).value)
    .filter(Boolean);

describe('PackagingRegisterForm — tipos de embalagem', () => {
  it('usa a lista de packaging_settings quando ela chega', () => {
    render(
      <PackagingRegisterForm
        received={10}
        defaultPackageTypes={['caixa reforçada', 'tubo']}
        onSubmit={vi.fn()}
      />,
    );

    expect(opcoes()).toEqual(['caixa reforçada', 'tubo']);
  });

  it('cai no default do código quando o banco não tem a lista', () => {
    render(<PackagingRegisterForm received={10} onSubmit={vi.fn()} />);

    expect(opcoes()).toEqual(['caixa', 'saco', 'envelope', 'pallet']);
  });

  it('lista vazia no banco também cai no default do código', () => {
    render(<PackagingRegisterForm received={10} defaultPackageTypes={[]} onSubmit={vi.fn()} />);

    expect(opcoes()).toEqual(['caixa', 'saco', 'envelope', 'pallet']);
  });

  // A.18.122: a pesagem e feita de pe na balanca; fechar a tela antes de
  // registrar nao pode perder peso e observacoes ja digitados.
  it('retoma peso e observacoes do rascunho anterior', async () => {
    localStorage.setItem(
      'fg-form-draft:packaging-register:v1:anon',
      JSON.stringify({
        values: { package_type: 'tubo', packages_count: 3, total_weight_kg: 12.5, approved_quantity: 999, notes: 'caixa amassada' },
        saved_at: new Date().toISOString(),
      }),
    );

    render(<PackagingRegisterForm received={40} onSubmit={vi.fn()} />);

    expect((screen.getByLabelText(/Peso total/) as HTMLInputElement).value).toBe('12.5');
    expect((screen.getByLabelText(/Nº de pacotes/) as HTMLInputElement).value).toBe('3');
    expect((screen.getByLabelText(/observa/i) as HTMLTextAreaElement).value).toBe('caixa amassada');
    // O total aprovado e do job aberto, nunca do rascunho de outra OS.
    expect((screen.getByLabelText(/Peças aprovadas/) as HTMLInputElement).value).toBe('40');
  });
});
