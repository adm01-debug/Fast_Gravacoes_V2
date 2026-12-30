import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// #189/#214/#215: as abas Geral e Backup exibiam status fixo ("Conectado",
// "Configurar", "Ativa e segura") que nunca refletia o servidor.

const health: { data?: unknown; isLoading?: boolean; isError?: boolean } = {};
const bitrix: { data?: unknown } = {};
const backup: { data?: unknown; isLoading?: boolean } = {};

vi.mock('./useSystemStatus', () => ({
  useSystemHealth: () => ({ data: undefined, isLoading: false, isError: false, ...health }),
  useBitrixStatus: () => ({ data: undefined, ...bitrix }),
  useLastBackup: () => ({ data: null, isLoading: false, ...backup }),
}));
// Radix/Slider exige ResizeObserver, que o jsdom nao tem.
class RO { observe() {} unobserve() {} disconnect() {} }
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = RO;

vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'light', setTheme: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { SettingsGeneralTab } from './SettingsGeneralTab';
import { SettingsBackupTab } from './SettingsBackupTab';

describe('SettingsGeneralTab — status real', () => {
  beforeEach(() => {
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
    bitrix.data = { state: 'unknown', detail: 'Não verificável neste perfil (token protegido)' };
  });

  it('nao mostra Bitrix como "Configurar" sem checar', () => {
    render(<SettingsBackupTab onExportData={vi.fn()} />);
    expect(screen.queryByText('Configurar')).toBeNull();
    expect(screen.getAllByText('Não verificável').length).toBeGreaterThan(0);
    expect(screen.getByText('Não verificável neste perfil (token protegido)')).toBeInTheDocument();
  });

  it('mostra backup como conectado so quando ha registro', () => {
    backup.data = { backup_id: 'b-1', created_at: '2026-12-04T10:00:00Z', tables_backed_up: [] };
    render(<SettingsBackupTab onExportData={vi.fn()} />);
    expect(screen.getByText(/Último backup em/)).toBeInTheDocument();
  });

  it('sem registro diz que nao houve backup', () => {
    render(<SettingsBackupTab onExportData={vi.fn()} />);
    expect(screen.getByText('Nenhum backup registrado')).toBeInTheDocument();
  });
});
