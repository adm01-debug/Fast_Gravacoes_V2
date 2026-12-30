import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Bitrix24SyncPanel } from './Bitrix24SyncPanel';

/**
 * O painel anunciava "Sync Auto: 5min" com ícone girando e deixava
 * "Testar Conexão", "Importar do Bitrix" e "Reautorizar" habilitados num
 * ambiente sem nenhum segredo BITRIX24_*: clicar só rendia 500 traduzido como
 * "Erro no servidor. Tente novamente em alguns minutos." (falso: não é
 * transitório) e a aba em branco do `window.open('')`.
 */

const checkOAuthStatus = vi.fn();

type StatusFalso = {
  tokenStatus: 'valid' | 'expired' | 'no_tokens';
  tokenExpiry: string | null;
  needsReauthorization: boolean;
  reauthorizationReason: string;
  hasClientCredentials: boolean;
  providerConfigured?: boolean;
  authorizationUrl: string;
};

let statusAtual: StatusFalso | null = null;

vi.mock('@/features/admin', () => ({
  useBitrix24Sync: () => ({
    isLoading: false,
    lastSync: null,
    oauthStatus: statusAtual,
    testConnection: vi.fn(),
    pullFromBitrix: vi.fn(),
    pushToBitrix: vi.fn(),
    checkOAuthStatus,
    clearTokens: vi.fn(),
  }),
}));

const status = (extra: Partial<StatusFalso> = {}): StatusFalso => ({
  tokenStatus: 'no_tokens',
  tokenExpiry: null,
  needsReauthorization: false,
  reauthorizationReason: '',
  hasClientCredentials: false,
  authorizationUrl: '',
  ...extra,
});

const botao = (nome: RegExp) => screen.getByRole('button', { name: nome });

beforeEach(() => {
  statusAtual = null;
  checkOAuthStatus.mockReset();
  checkOAuthStatus.mockResolvedValue(status());
});

describe('Bitrix24SyncPanel sem configuração', () => {
  it('mostra "Não configurada" e explica que importar e testar não funcionam', () => {
    statusAtual = status({ providerConfigured: false });
    render(<Bitrix24SyncPanel />);

    expect(screen.getByText('Não configurada')).toBeInTheDocument();
    expect(screen.queryByText('Não verificado')).not.toBeInTheDocument();
    expect(screen.getByText('Integração não configurada')).toBeInTheDocument();
    expect(screen.getByText(/não tem as credenciais do Bitrix24/)).toBeInTheDocument();
  });

  it('desabilita testar, importar e reautorizar', () => {
    statusAtual = status({ providerConfigured: false, authorizationUrl: 'https://x.bitrix24.com.br/oauth/authorize/' });
    render(<Bitrix24SyncPanel />);

    expect(botao(/Testar Conexão/)).toBeDisabled();
    expect(botao(/Importar do Bitrix/)).toBeDisabled();
    expect(botao(/Reautorizar/)).toBeDisabled();
    // Limpar tokens continua disponível: é a única ação que funciona sem portal.
    expect(botao(/Limpar Tokens/)).not.toBeDisabled();
  });

  it('não anuncia sincronização automática em nenhum estado', () => {
    statusAtual = status({ providerConfigured: true });
    const { unmount } = render(<Bitrix24SyncPanel />);
    expect(screen.queryByText(/Sync Auto/)).not.toBeInTheDocument();
    unmount();

    statusAtual = status({ providerConfigured: false });
    render(<Bitrix24SyncPanel />);
    expect(screen.queryByText(/Sync Auto/)).not.toBeInTheDocument();
  });
});

describe('Bitrix24SyncPanel com configuração', () => {
  it('mantém os botões quando a integração está configurada', () => {
    statusAtual = status({ providerConfigured: true, authorizationUrl: 'https://x.bitrix24.com.br/oauth/authorize/' });
    render(<Bitrix24SyncPanel />);

    expect(screen.getByText('Não verificado')).toBeInTheDocument();
    expect(screen.queryByText('Integração não configurada')).not.toBeInTheDocument();
    expect(botao(/Testar Conexão/)).not.toBeDisabled();
    expect(botao(/Importar do Bitrix/)).not.toBeDisabled();
    expect(botao(/Reautorizar/)).not.toBeDisabled();
  });

  it('não acusa falta de configuração quando a function responde sem o campo', () => {
    // Janela entre o deploy do front e o da Edge Function: campo ausente não é
    // o mesmo que `false`.
    statusAtual = status({ authorizationUrl: 'https://x.bitrix24.com.br/oauth/authorize/' });
    render(<Bitrix24SyncPanel />);

    expect(screen.getByText('Não verificado')).toBeInTheDocument();
    expect(screen.queryByText('Integração não configurada')).not.toBeInTheDocument();
    expect(botao(/Importar do Bitrix/)).not.toBeDisabled();
  });

  it('desabilita "Reautorizar" quando a function não devolve URL de autorização', () => {
    statusAtual = status({ providerConfigured: true, authorizationUrl: '' });
    render(<Bitrix24SyncPanel />);

    expect(botao(/Reautorizar/)).toBeDisabled();
  });
});
