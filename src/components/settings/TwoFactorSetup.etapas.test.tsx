import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const enroll = vi.fn();
const listFactors = vi.fn();
const unenroll = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      mfa: {
        enroll: (...a: unknown[]) => enroll(...a),
        listFactors: (...a: unknown[]) => listFactors(...a),
        unenroll: (...a: unknown[]) => unenroll(...a),
      },
    },
    from: () => ({ update: () => ({ eq: () => Promise.resolve({ error: null }) }) }),
  },
}));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'dono@empresa.com' } }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('qrcode.react', () => ({
  QRCodeSVG: ({ value }: { value: string }) => <svg data-testid="totp-qr" data-value={value} />,
}));

import { TwoFactorSetup } from './TwoFactorSetup';

const TOTP_URI = 'otpauth://totp/FastGrava:dono@empresa.com?secret=JBSWY3DPEHPK3PXP&issuer=FastGrava';

describe('TwoFactorSetup — etapas do enroll (A.15.7)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listFactors.mockResolvedValue({ data: { all: [], totp: [] }, error: null });
    unenroll.mockResolvedValue({ data: null, error: null });
    enroll.mockResolvedValue({
      data: { id: 'factor-1', totp: { secret: 'JBSWY3DPEHPK3PXP', uri: TOTP_URI } },
      error: null,
    });
  });

  it('abre na etapa do QR code, sem pedir o codigo ainda', async () => {
    render(<TwoFactorSetup />);
    await userEvent.click(await screen.findByRole('button', { name: /configurar/i }));

    await waitFor(() => expect(screen.getByTestId('totp-qr')).toBeTruthy());
    expect(screen.getByRole('region', { name: /etapa 1 de 2/i })).toBeTruthy();
    expect(screen.queryByLabelText(/digite o código do app/i)).toBeNull();
  });

  it('voltar da etapa do codigo mantem o QR e nao refaz o enroll', async () => {
    render(<TwoFactorSetup />);
    await userEvent.click(await screen.findByRole('button', { name: /configurar/i }));
    await waitFor(() => expect(screen.getByTestId('totp-qr')).toBeTruthy());

    await userEvent.click(screen.getByRole('button', { name: /já escaneei/i }));
    await userEvent.type(screen.getByLabelText(/digite o código do app/i), '1234');
    await userEvent.click(screen.getByRole('button', { name: /voltar/i }));

    expect(screen.getByTestId('totp-qr')).toBeTruthy();
    expect(screen.getByRole('region', { name: /etapa 1 de 2/i })).toBeTruthy();
    expect(enroll).toHaveBeenCalledTimes(1);

    // O codigo ja digitado continua la ao voltar para a etapa 2.
    await userEvent.click(screen.getByRole('button', { name: /já escaneei/i }));
    expect((screen.getByLabelText(/digite o código do app/i) as HTMLInputElement).value).toBe('1234');
  });
});
