import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

vi.mock('@/features/auth', () => ({ useAuth: () => ({ isCoordinator: true }) }));

// Select do Radix nao abre no jsdom: vira <select> nativo com o aria-label do gatilho.
vi.mock('@/components/ui/select', async () => {
  const R = await import('react');
  type Kids = { children?: React.ReactNode };
  const Select = ({ value, onValueChange, children }: Kids & { value?: string; onValueChange?: (v: string) => void }) => {
    let label: string | undefined;
    let id: string | undefined;
    R.Children.forEach(children, (c) => {
      if (R.isValidElement(c)) {
        const props = c.props as { 'aria-label'?: string; id?: string };
        if (props['aria-label']) label = props['aria-label'];
        if (props.id) id = props.id;
      }
    });
    return (
      <select id={id} aria-label={label} value={value} onChange={(e) => onValueChange?.(e.target.value)}>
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

// ScrollArea envolve as <option> em <div>: dentro do <select> nativo do mock
// elas deixariam de ser opcoes do campo.
vi.mock('@/components/ui/scroll-area', () => ({
  ScrollArea: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: toastError, success: vi.fn() } }));

const mutateAsync = vi.fn(() => Promise.resolve());
const addMutateAsync = vi.fn(() => Promise.resolve());
const toggleMutate = vi.fn();

vi.mock('@/features/admin/hooks/useGeoBlocking', async () => {
  const real = await vi.importActual<typeof import('@/features/admin/hooks/useGeoBlocking')>(
    '@/features/admin/hooks/useGeoBlocking',
  );
  return {
    ...real,
    useGeoBlockingSettings: vi.fn(),
    useGeoBlockingRules: vi.fn(),
    useGeoBlockingLogs: () => ({ data: [] }),
    useUpdateGeoSettings: () => ({ mutateAsync, isPending: false }),
    useAddCountryRule: () => ({ mutateAsync: addMutateAsync, isPending: false }),
    useRemoveCountryRule: () => ({ mutateAsync: vi.fn() }),
    useToggleCountryRule: () => ({ mutate: toggleMutate, isPending: false }),
  };
});

import { GeoBlockingSettings } from './GeoBlockingSettings';
import {
  useGeoBlockingRules,
  useGeoBlockingSettings,
  type GeoBlockingMode,
  type GeoBlockingRule,
  type GeoBlockingSettings as Config,
} from '@/features/admin/hooks/useGeoBlocking';

const configBase: Config = {
  id: 'cfg-1',
  is_enabled: true,
  mode: 'blocklist',
  block_unknown_countries: false,
  log_blocked_attempts: false,
  updated_at: '2026-12-01T10:00:00Z',
  updated_by: null,
};

const regraPermitida: GeoBlockingRule = {
  id: 'rule-1',
  country_code: 'BR',
  country_name: 'Brasil',
  is_blocked: false,
  block_type: 'allow',
  reason: null,
  created_at: '2026-12-01T10:00:00Z',
  created_by: null,
};

function montar(config: Partial<Config>, regras: GeoBlockingRule[] = []) {
  vi.mocked(useGeoBlockingSettings).mockReturnValue({
    data: { ...configBase, ...config },
    isLoading: false,
  } as unknown as ReturnType<typeof useGeoBlockingSettings>);
  vi.mocked(useGeoBlockingRules).mockReturnValue({
    data: regras,
    isLoading: false,
  } as unknown as ReturnType<typeof useGeoBlockingRules>);
  render(<GeoBlockingSettings />);
}

describe('GeoBlockingSettings - modo da lista', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('mostra o modo gravado no banco e o efeito da lista negra', () => {
    montar({ mode: 'blocklist' }, [{ ...regraPermitida, is_blocked: true, block_type: 'block' }]);

    const seletor = screen.getByLabelText('Modo da lista') as HTMLSelectElement;
    expect(seletor.value).toBe('blocklist');
    expect(screen.getByText(/bloqueia apenas os países marcados como bloqueados/i)).toBeTruthy();
    expect(screen.queryByText(/Lista branca ativa/i)).toBeNull();
  });

  it('mostra o modo lista branca quando é o gravado, com o efeito dito em português', () => {
    montar({ mode: 'allowlist' }, [regraPermitida]);

    const seletor = screen.getByLabelText('Modo da lista') as HTMLSelectElement;
    expect(seletor.value).toBe('allowlist');
    expect(screen.getByText(/somente os países da lista abaixo entram no sistema/i)).toBeTruthy();
    expect(screen.getByText(/Lista branca ativa/i)).toBeTruthy();
  });

  it('grava o modo escolhido pelo dono', async () => {
    montar({ mode: 'blocklist' }, [regraPermitida]);

    await userEvent.selectOptions(screen.getByLabelText('Modo da lista'), 'allowlist');

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect(mutateAsync).toHaveBeenCalledWith({ mode: 'allowlist' satisfies GeoBlockingMode });
  });

  it('avisa que a lista branca ligada sem país cadastrado tranca todo mundo', () => {
    montar({ mode: 'allowlist', is_enabled: true }, []);

    expect(screen.getByText(/ninguém consegue entrar no sistema/i)).toBeTruthy();
  });

  it('nao avisa de trancar todo mundo quando o bloqueio esta desligado', () => {
    montar({ mode: 'allowlist', is_enabled: false }, []);

    expect(screen.queryByText(/ninguém consegue entrar no sistema/i)).toBeNull();
  });

  it('avisa que a lista negra ligada sem país bloqueado nao barra ninguem', () => {
    montar({ mode: 'blocklist', is_enabled: true }, [regraPermitida]);

    expect(screen.getByText(/nenhum país está sendo barrado/i)).toBeTruthy();
  });

  it('nao diz que nenhum pais esta sendo barrado quando bloqueia pais desconhecido', () => {
    // A edge function barra IP sem pais resolvido nos DOIS modos quando essa
    // opcao esta ligada (check-login-lockout/index.ts:122-127).
    montar({ mode: 'blocklist', is_enabled: true, block_unknown_countries: true }, [regraPermitida]);

    expect(screen.queryByText(/nenhum país está sendo barrado/i)).toBeNull();
  });

  it('lista o pais bloqueado na tabela, com o switch desmarcado para desfazer', () => {
    montar({ mode: 'blocklist', is_enabled: true }, [
      { ...regraPermitida, is_blocked: true, block_type: 'block' },
    ]);

    const chave = screen.getByLabelText('Permitir acesso de Brasil') as HTMLInputElement;
    expect(chave).toBeTruthy();
    expect(chave.getAttribute('data-state')).toBe('unchecked');
  });

  it('desfaz o bloqueio pelo switch da linha bloqueada', async () => {
    montar({ mode: 'blocklist', is_enabled: true }, [
      { ...regraPermitida, is_blocked: true, block_type: 'block' },
    ]);

    await userEvent.click(screen.getByLabelText('Permitir acesso de Brasil'));

    expect(toggleMutate).toHaveBeenCalledWith({ ruleId: 'rule-1', isAllowed: true });
  });

  it('na lista negra o cadastro de pais nasce bloqueado', async () => {
    montar({ mode: 'blocklist', is_enabled: true }, [regraPermitida]);

    await userEvent.click(screen.getByRole('button', { name: /Adicionar País/i }));
    expect(screen.getByText('Adicionar País à Lista de Bloqueados')).toBeTruthy();

    await userEvent.selectOptions(screen.getByLabelText('País'), 'US');
    await userEvent.click(screen.getByRole('button', { name: /^Adicionar$/ }));

    await waitFor(() => expect(addMutateAsync).toHaveBeenCalledTimes(1));
    expect(addMutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ countryCode: 'US', isAllowed: false }),
    );
  });

  it('recusa ligar a lista branca sem nenhum pais permitido', async () => {
    montar({ mode: 'blocklist', is_enabled: true }, [
      { ...regraPermitida, is_blocked: true, block_type: 'block' },
    ]);

    await userEvent.selectOptions(screen.getByLabelText('Modo da lista'), 'allowlist');

    expect(mutateAsync).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledTimes(1);
  });
});
