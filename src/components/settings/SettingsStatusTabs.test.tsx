import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// #189/#214/#215: as abas Geral e Backup exibiam status fixo ("Conectado",
// "Configurar", "Ativa e segura") que nunca refletia o servidor.

const health: { data?: unknown; isLoading?: boolean; isError?: boolean } = {};
const backup: { data?: unknown; isLoading?: boolean } = {};

vi.mock('./useSystemStatus', () => ({
  useSystemHealth: () => ({ data: undefined, isLoading: false, isError: false, ...health }),
  useLastBackup: () => ({ data: null, isLoading: false, ...backup }),
}));
// Radix/Slider exige ResizeObserver, que o jsdom nao tem.
class RO { observe() {} unobserve() {} disconnect() {} }
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = RO;

// A.9.44/A.9.61: os limites de gargalo agora vem de business_config.
const businessConfig: { data?: Record<string, unknown> } = {};
const updateConfig = vi.fn().mockResolvedValue(undefined);
vi.mock('@/features/admin/hooks/useBusinessConfig', () => ({
  useBusinessConfig: () => ({
    configs: businessConfig.data ?? {},
    isLoading: false,
    getConfig: (key: string, fallback: unknown) =>
      businessConfig.data && key in businessConfig.data ? businessConfig.data[key] : fallback,
    updateConfig,
    isUpdating: false,
  }),
}));

vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'light', setTheme: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
// A.18.111: a aba Geral mostra o interruptor de vibração.
vi.mock('@/contexts/UserPreferencesContext', () => ({
  useUserPreferences: () => ({
    preferences: { hapticEnabled: true },
    updatePreference: vi.fn(),
    resetPreferences: vi.fn(),
  }),
}));

import { SettingsGeneralTab } from './SettingsGeneralTab';
import { SettingsBackupTab } from './SettingsBackupTab';

describe('SettingsGeneralTab — status real', () => {
  beforeEach(() => {
    delete businessConfig.data;
    updateConfig.mockClear();
    delete health.data;
    health.isLoading = false;
    health.isError = false;
  });

  it('mostra verificacao quando desatualizado', () => {
    health.isLoading = true;
    render(<SettingsGeneralTab settings={{ autoRefresh: true }} onSettingChange={vi.fn()} />);
    expect(screen.getAllByText('Verificando…').length).toBe(2);
  });

  it('mostra o resultado real do health-check', () => {
    health.data = {
      status: 'healthy',
      timestamp: '2026-12-05T12:00:00Z',
      checks: {
        'database:read': { status: 'pass', observedValue: 42, observedUnit: 'ms' },
        'auth:session': { status: 'pass', observedValue: 5, observedUnit: 'ms' },
      },
    };
    render(<SettingsGeneralTab settings={{ autoRefresh: true }} onSettingChange={vi.fn()} />);
    expect(screen.getByText('Conectado · 42 ms')).toBeInTheDocument();
    expect(screen.getByText('Ativa e respondendo')).toBeInTheDocument();
  });

  it('nunca afirma conexao quando o health-check falha', () => {
    health.isError = true;
    render(<SettingsGeneralTab settings={{ autoRefresh: true }} onSettingChange={vi.fn()} />);
    expect(screen.queryByText(/Conectado/)).toBeNull();
    expect(screen.getAllByText('Não foi possível verificar').length).toBe(2);
  });
});

describe('SettingsBackupTab — status real', () => {
  beforeEach(() => {
    health.data = { status: 'healthy', timestamp: '', checks: { 'database:read': { status: 'pass', observedValue: 12 } } };
    health.isLoading = false;
    health.isError = false;
    backup.data = null;
    backup.isLoading = false;
  });

  it('nao mostra status fixo de integracao sem checar', () => {
    render(<SettingsBackupTab onAbrirBackupServidor={vi.fn()} />);
    expect(screen.queryByText('Configurar')).toBeNull();
  });

  it('mostra backup como conectado so quando ha registro', () => {
    backup.data = { backup_id: 'b-1', created_at: '2026-12-04T10:00:00Z', tables_backed_up: [] };
    render(<SettingsBackupTab onAbrirBackupServidor={vi.fn()} />);
    expect(screen.getByText(/Último backup em/)).toBeInTheDocument();
  });

  it('sem registro diz que nao houve backup', () => {
    render(<SettingsBackupTab onAbrirBackupServidor={vi.fn()} />);
    expect(screen.getByText('Nenhum backup registrado')).toBeInTheDocument();
  });

  // E153: a base nao pode voltar a ser baixada pelo navegador.
  it('nao oferece download da base para o computador', () => {
    render(<SettingsBackupTab onAbrirBackupServidor={vi.fn()} />);
    expect(screen.queryByText(/Exportar Dados/i)).toBeNull();
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('leva ao backup do servidor pelo botao', () => {
    const abrir = vi.fn();
    const janela = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<SettingsBackupTab onAbrirBackupServidor={abrir} />);
    fireEvent.click(screen.getByRole('button', { name: /histórico de backups no servidor/i }));
    expect(abrir).toHaveBeenCalledTimes(1);
    janela.mockRestore();
  });
});

describe('SettingsGeneralTab — limites de gargalo persistidos (A.9.44/A.9.61)', () => {
  it('carrega os limites salvos em business_config', () => {
    businessConfig.data = { bottleneck_thresholds: { warning: 60, critical: 80 } };
    render(<SettingsGeneralTab settings={{ autoRefresh: true }} onSettingChange={vi.fn()} />);
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
  });

  it('grava o novo limite em business_config ao salvar', async () => {
    businessConfig.data = { bottleneck_thresholds: { warning: 60, critical: 80 } };
    render(<SettingsGeneralTab settings={{ autoRefresh: true }} onSettingChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Salvar Thresholds/i }));
    await waitFor(() =>
      expect(updateConfig).toHaveBeenCalledWith({
        key: 'bottleneck_thresholds',
        value: { warning: 60, critical: 80 },
      }),
    );
  });
});
