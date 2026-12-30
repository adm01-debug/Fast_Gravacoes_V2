import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const TOTP_URI = 'otpauth://totp/FastGrava:dono@empresa.com?secret=JBSWY3DPEHPK3PXP&issuer=FastGrava';

const mocks = vi.hoisted(() => ({
  listFactors: vi.fn(),
  enroll: vi.fn(),
  challenge: vi.fn(),
  verify: vi.fn(),
  unenroll: vi.fn(),
  upsert: vi.fn(),
  select: vi.fn(),
  toastSuccess: vi.fn(),
  toastWarning: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      mfa: {
        listFactors: (...a: unknown[]) => mocks.listFactors(...a),
        enroll: (...a: unknown[]) => mocks.enroll(...a),
        challenge: (...a: unknown[]) => mocks.challenge(...a),
        verify: (...a: unknown[]) => mocks.verify(...a),
        unenroll: (...a: unknown[]) => mocks.unenroll(...a),
      },
    },
    from: () => ({
      upsert: (...a: unknown[]) => {
        mocks.upsert(...a);
        return { select: (...s: unknown[]) => mocks.select(...s) };
      },
    }),
  },
}));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'dono@empresa.com' } }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('sonner', () => ({
  toast: { success: mocks.toastSuccess, warning: mocks.toastWarning, error: mocks.toastError },
}));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('qrcode.react', () => ({ QRCodeSVG: ({ value }: { value: string }) => <svg data-testid="totp-qr" data-value={value} /> }));

import { TwoFactorSetup } from './TwoFactorSetup';
import { gravarEspelhoMfa } from '@/features/auth/services/mfaMirror';

async function ativar2FA() {
  render(<TwoFactorSetup />);
  await userEvent.click(await screen.findByRole('button', { name: /configurar/i }));
  await waitFor(() => screen.getByTestId('totp-qr'));
  // A.15.7: o enroll agora tem duas etapas — o campo do codigo so aparece
  // depois de confirmar que o QR foi lido.
  await userEvent.click(screen.getByRole('button', { name: /já escaneei/i }));
  await userEvent.type(screen.getByLabelText(/digite o código do app/i), '123456');
  await userEvent.click(screen.getByRole('button', { name: /verificar e ativar/i }));
}

describe('TwoFactorSetup — espelho em user_mfa_settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listFactors.mockResolvedValue({ data: { all: [], totp: [] }, error: null });
    mocks.unenroll.mockResolvedValue({ data: null, error: null });
    mocks.enroll.mockResolvedValue({
      data: { id: 'factor-1', totp: { secret: 'JBSWY3DPEHPK3PXP', uri: TOTP_URI } },
      error: null,
    });
    mocks.challenge.mockResolvedValue({ data: { id: 'chal-1' }, error: null });
    mocks.verify.mockResolvedValue({ data: null, error: null });
    mocks.select.mockResolvedValue({ data: [{ id: 'espelho-1' }], error: null });
  });

  it('nao diz "2FA ativado com sucesso" quando a gravacao do espelho nao afeta linhas', async () => {
    // UPDATE barrado por RLS no PostgREST: 204 com 0 linhas e error null.
    mocks.select.mockResolvedValue({ data: [], error: null });

    await ativar2FA();

    await waitFor(() => expect(mocks.toastWarning).toHaveBeenCalled());
    expect(mocks.toastWarning.mock.calls[0][0]).toMatch(/não foi salvo/i);
    expect(mocks.toastSuccess).not.toHaveBeenCalledWith('2FA ativado com sucesso!');
  });

  it('avisa tambem quando o PostgREST devolve erro na gravacao do espelho', async () => {
    mocks.select.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied' } });

    await ativar2FA();

    await waitFor(() => expect(mocks.toastWarning).toHaveBeenCalled());
    expect(mocks.toastSuccess).not.toHaveBeenCalledWith('2FA ativado com sucesso!');
  });

  it('confirma sucesso quando o espelho grava de fato', async () => {
    await ativar2FA();

    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('2FA ativado com sucesso!'));
    expect(mocks.toastWarning).not.toHaveBeenCalled();
  });

  it('resolve o conflito por user_id e pede as linhas afetadas', async () => {
    await ativar2FA();

    await waitFor(() => expect(mocks.upsert).toHaveBeenCalled());
    expect(mocks.upsert.mock.calls[0][0]).toMatchObject({ user_id: 'u1', totp_enabled: true });
    // Sem onConflict o PostgREST resolve pela PK (`id`, nunca enviada) e a
    // segunda gravacao do mesmo usuario bate na unique de user_id (23505).
    expect(mocks.upsert.mock.calls[0][1]).toEqual({ onConflict: 'user_id' });
    expect(mocks.select).toHaveBeenCalledWith('id');
  });
});

describe('gravarEspelhoMfa', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('trata 0 linhas afetadas como falha', async () => {
    mocks.select.mockResolvedValue({ data: [], error: null });
    await expect(gravarEspelhoMfa('u1', true)).resolves.toMatchObject({ ok: false });
  });

  it('limpa totp_verified_at ao desativar', async () => {
    mocks.select.mockResolvedValue({ data: [{ id: 'espelho-1' }], error: null });
    const r = await gravarEspelhoMfa('u1', false);
    expect(r.ok).toBe(true);
    expect(mocks.upsert.mock.calls[0][0]).toEqual({
      user_id: 'u1',
      totp_enabled: false,
      totp_verified_at: null,
    });
  });
});
